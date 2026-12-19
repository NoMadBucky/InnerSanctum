import { isValidHandle } from '@atproto/syntax'
import { digest, Problem } from './store.mjs'
import { photoScope, spaceScope } from './spaces.mjs'

// Shared by the Node preview and the Worker. The URL and typed handle start
// discovery; only a verified SDK callback can bind a person to a DID.
export function identity(store, oauth, passkeys, { spaces = false, photos = false } = {}) {
  function forget(req) {
    const hash = digest(req.token)
    if (store.personal) {
      for (const [key, entry] of store.present) if (entry.session === hash) store.present.delete(key)
    }
    store.db.prepare('DELETE FROM sessions WHERE hash=?').run(hash)
  }
  async function begin(req) {
    const { handle, mode } = req.body
    const connect = mode === 'spaces' || mode === 'photos'
    const verify = mode === 'reverify' && !!passkeys
    const attach = mode === 'attach' && !!passkeys
    const create = req.body.create === true && !!passkeys && (mode === 'signin' || attach)
    const provider = req.body.provider === true && !!passkeys && (mode === 'signin' || attach)
    const linked = store.db.prepare('SELECT did FROM identities WHERE person=?').get(req.person)
    if ((connect || verify) && (!linked || (connect && (mode === 'spaces' ? !spaces : !photos || !store.own(req.person))))) {
      throw new Problem('Link an Atmosphere profile first.', 403)
    }
    if (attach && passkeys.manager(req).did) throw new Problem('An account is already linked.', 409)
    if (mode === 'signin' && store.personal && store.account(req.person)) throw new Problem('Sign out before changing accounts.', 403)
    const modes = store.personal ? ['signin'] : ['link', 'return']
    if (!connect && !verify && (typeof handle !== 'string' || !isValidHandle(handle) ||
        (!attach && !modes.includes(mode)))) throw new Problem('Enter an Atmosphere handle.')
    try {
      let destination = ''
      if (passkeys && req.body.party === true) {
        destination = req.body.meet === true ? ':meet' : mode === 'signin' && req.body.card === true ? ':card' : ':party'
      }
      const url = await oauth.authorize(connect || verify ? linked.did : create || provider ? `https://${handle}` : handle, {
        state: `${mode}:${digest(req.token)}${destination}`, create,
        scope: mode === 'photos' ? photoScope : connect ? spaceScope : 'atproto',
      })
      return { url: url.href }
    } catch {
      throw new Problem(create ? 'Could not start sign-up. Check that your provider offers account creation.' :
        'Could not reach that account. Check your handle.')
    }
  }
  async function complete(req, params) {
    if (!req.person) throw new Problem('Missing session.')
    const { state, session } = await oauth.callback(params)
    const [mode, hash, destination] = state.split(':')
    if (hash !== digest(req.token)) throw new Problem('Session changed.')
    const verify = mode === 'reverify'
    if (verify && (!passkeys || store.account(req.person)?.did !== session.did)) throw new Problem('Account changed.')
    if (mode === 'attach') passkeys.manager(req)
    const connect = mode === 'spaces' || mode === 'photos'
    if (connect) {
      req.connecting = true
      const info = await session.getTokenInfo(false)
      const scope = mode === 'photos' ? photoScope : spaceScope
      if (!(mode === 'photos' ? photos : spaces) || info.sub !== session.did ||
          !scope.split(' ').every(permission => info.scope.split(' ').includes(permission)) ||
          !store.db.prepare('SELECT 1 FROM identities WHERE person=? AND did=?').get(req.person, session.did)) {
        throw new Problem('Space authorization did not match this profile.')
      }
    }
    if (store.who(req.token) !== req.person) throw new Problem('Session changed.')
    const person = store.transaction(() => {
      const id = connect || verify ? req.person : store.identify(req.person, session.did, mode)
      forget(req)
      return id
    })
    const profile = verify || mode === 'attach'
    let path = profile ? '/lounge#profile' : '/#signed-in'
    if (destination === 'card') path = '/party/#barry-card'
    else if (destination === 'party' || destination === 'meet') {
      path = profile ? '/party/#profile' :
        destination === 'meet' || mode === 'photos' || !store.joined(person) ? '/party/#meet' : '/party/'
    }
    return { person, grant: connect ? session : null, path }
  }
  return { begin, complete, forget }
}
