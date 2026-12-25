import AuthenticationServices
import SwiftUI
#if NEST_PREVIEW
import Network
#endif

struct FamilySignIn: View {
    @Environment(\.scenePhase) private var phase
    @State private var profile: FamilyIdentity.Profile?
    @State private var busy = false
    @State private var notice: String?
    @State private var retry = false
    @State private var locked = true
    #if NEST_PREVIEW
    @State private var example = false
    @State private var offline: SavedTrip?
    @State private var locations = TripLocations()
    @State private var store: TripStore?
    @State private var generation = UUID()
    #endif

    private var deadline: TimeInterval? {
        #if NEST_PREVIEW
        profile?.expires ?? offline?.expires
        #else
        profile?.expires
        #endif
    }

    // A resume can start before the scene becomes active. A suspended view
    // method's environment still holds that earlier phase when it returns.
    // Always use the current rendered phase for the privacy cover.
    private var covered: Bool { (locked || phase != .active) && deadline != nil }

    private let identity: FamilyIdentity? = {
        #if NEST_PREVIEW && DEBUG && targetEnvironment(simulator)
        if TripRehearsal.enabled { return TripRehearsal.identity }
        #endif
        func setting(_ key: String) -> String {
            #if DEBUG
            if let value = ProcessInfo.processInfo.environment[key] { return value }
            #endif
            return Bundle.main.object(forInfoDictionaryKey: key) as? String ?? ""
        }
        return FamilyIdentity(clientID: setting("FAMILY_GOOGLE_CLIENT_ID"),
                              origin: setting("FAMILY_IDENTITY_ORIGIN"))
    }()

    var body: some View {
        Group {
            if let profile, let identity {
                #if NEST_PREVIEW
                if let store {
                    SignedInNest(profile: profile, identity: identity, signOut: signOut,
                                 locations: locations, store: store)
                        .id(profile.account)
                }
                #else
                SignedInNest(profile: profile, identity: identity, signOut: signOut).id(profile.account)
                #endif
            } else {
                #if NEST_PREVIEW
                if let offline {
                    OfflineTripScreen(trip: offline, retry: { Task { await resume() } }, signOut: signOut)
                } else {
                    welcome
                }
                #else
                welcome
                #endif
            }
        }
        #if NEST_PREVIEW
        .task(id: !locked && !busy && phase == .active && profile != nil) {
            guard !locked, !busy, phase == .active, let profile, let identity else { return }
            var counter = 0
            while !Task.isCancelled {
                locations.tick()
                if counter % 4 == 0 { await locations.refresh(identity, profile) }
                counter += 1
                do { try await Task.sleep(for: .seconds(5)) } catch { return }
            }
        }
        .task(id: !locked && !busy && phase == .active && store != nil) {
            guard !locked, !busy, phase == .active, let store else { return }
            await store.monitor()
        }
        .onChange(of: locations.rejected) {
            if locations.rejected, !locked, phase == .active { expire() }
        }
        .onChange(of: store?.rejected) { if store?.rejected == true { expire() } }
        #endif
        .disabled(covered)
        .accessibilityHidden(covered)
        .overlay {
            if covered {
                Color(uiColor: .systemBackground).ignoresSafeArea()
                ProgressView("Checking your account…")
            }
        }
        .task { await resume() }
        .onChange(of: phase) { _, newPhase in
            if newPhase != .active { locked = true }
            if newPhase == .active, !busy { Task { await resume() } }
        }
        .task(id: deadline) {
            guard let expires = deadline else { return }
            let remaining = Date(timeIntervalSince1970: expires).timeIntervalSinceNow
            do { try await Task.sleep(for: .seconds(max(0, remaining))) } catch { return }
            if deadline == expires {
                #if NEST_PREVIEW
                expire()
                #else
                await resume()
                #endif
            }
        }
    }

    private var welcome: some View {
        GeometryReader { bounds in
            welcomeContent(height: bounds.size.height)
            .scrollBounceBehavior(.basedOnSize)
            .background(LinearGradient(colors: [.nest.opacity(0.09), .clear], startPoint: .top, endPoint: .bottom))
        }
    }

    private func welcomeContent(height: CGFloat) -> some View {
        ScrollView {
            VStack(spacing: 18) {
                Image("ParentBirds")
                    .resizable().aspectRatio(contentMode: .fit).frame(width: 142)
                    .clipShape(RoundedRectangle(cornerRadius: 34, style: .continuous))
                    .shadow(color: .black.opacity(0.09), radius: 12, y: 6)
                    .accessibilityHidden(true)
                Text("Family Nest").font(.system(.largeTitle, design: .rounded, weight: .bold))
                    .padding(.top, 6)
                #if NEST_PREVIEW
                Text("Your itinerary, family chat and photos in one place. Use the Google account your family invited.")
                    .foregroundStyle(.secondary)
                #else
                Text("Use the Google account your family invited.")
                    .foregroundStyle(.secondary)
                #endif
                if busy {
                    ProgressView("Checking your account…").frame(minHeight: 52)
                } else {
                    Button {
                        Task { await signIn() }
                    } label: {
                        HStack(spacing: 12) {
                            Image("GoogleG").resizable().scaledToFit().frame(width: 20, height: 20)
                            Text("Sign in with Google").font(.body.weight(.medium))
                        }
                        .foregroundStyle(Color(white: 0.12))
                        .padding(.horizontal, 22).frame(minHeight: 50)
                        .background(.white, in: Capsule())
                        .overlay(Capsule().stroke(Color.gray, lineWidth: 1))
                    }
                    .disabled(identity == nil)
                    .padding(.vertical, 8)
                    if identity == nil {
                        Text("Google sign-in hasn’t been configured for this build.")
                            .font(.callout).foregroundStyle(.secondary)
                    } else if let notice {
                        Text(notice).font(.callout).foregroundStyle(.secondary)
                        if retry { Button("Retry saved session") { Task { await resume() } } }
                    }
                }
                #if NEST_PREVIEW
                Button("View a sample calendar") { example = true }
                    .sheet(isPresented: $example) {
                        NavigationStack {
                            SharedCalendar(store: nil)
                                .toolbar { Button("Done") { example = false } }
                        }
                    }
                Text("Signing in replaces your previous app session on another device.")
                    .font(.footnote).foregroundStyle(.secondary).padding(.top, 12)
                Text(notice == nil
                     ? "This \(nestDeviceName) keeps a protected copy for offline use. Reopen the app when you reconnect to sync changes."
                     : "Traveling offline? Look in Files → On My \(nestDeviceName) for any itinerary and QR passes you saved earlier.")
                    .font(.footnote).foregroundStyle(.secondary)
                #else
                Text("New phone? Sign in with the same Google account to restore your profile. Your message history stays encrypted.")
                    .font(.footnote).foregroundStyle(.secondary).padding(.top, 12)
                #endif
            }
            .multilineTextAlignment(.center)
            .frame(maxWidth: 320)
            .padding(28)
            .frame(maxWidth: .infinity, minHeight: height)
        }
    }

    private func resume() async {
        guard let identity, !busy else { return }
        locked = true
        busy = true
        retry = false
        defer { busy = false; locked = false }
        #if NEST_PREVIEW
        let attempt = generation
        #endif
        do {
            guard let data = try PhoneSecrets.load(identity.keychainName) else {
                profile = nil
                #if NEST_PREVIEW
                offline = nil
                try? store?.close(discardWork: false)
                store = nil
                locations.reset()
                try? TripVault.device(identity).clear()
                #endif
                return
            }
            #if NEST_PREVIEW
            if locations.rejected || store?.rejected == true || (deadline ?? .infinity) <= Date.now.timeIntervalSince1970 {
                throw FamilyIdentity.Failure.expired
            }
            // Open only a cache authenticated by this exact Keychain login.
            // A slow connection must not strand the family on a spinner.
            if let store {
                guard store.matches(data) else { throw FamilyIdentity.Failure.denied }
            } else {
                let saved: SavedTrip?
                do { saved = try await TripVault.openDeviceCopy(identity, token: data) }
                catch SavedTrip.Failure.expired { throw FamilyIdentity.Failure.expired }
                catch { saved = nil } // Rebuild a damaged snapshot from the authenticated service.
                guard generation == attempt, try PhoneSecrets.load(identity.keychainName) == data else { return }
                if let saved, let person = saved.person {
                    let local = FamilyIdentity.Profile(account: saved.account, person: person, did: nil, expires: saved.expires)
                    open(identity, local, token: data, saved: saved)
                }
            }
            if store?.trip != nil { locked = false }
            let verified = try await identity.resume(String(decoding: data, as: UTF8.self))
            guard generation == attempt else { return }
            guard try PhoneSecrets.load(identity.keychainName) == data else { throw FamilyIdentity.Failure.denied }
            if let profile {
                guard profile.account == verified.account, profile.person == verified.person,
                      profile.expires == verified.expires else { throw FamilyIdentity.Failure.denied }
            }
            open(identity, verified, token: data)
            #else
            profile = try await identity.resume(String(decoding: data, as: UTF8.self))
            #endif
            notice = nil
        } catch FamilyIdentity.Failure.expired, FamilyIdentity.Failure.denied {
            #if NEST_PREVIEW
            if generation == attempt { expire() }
            #else
            profile = nil
            try? PhoneSecrets.remove(identity.keychainName)
            notice = "Your session ended. Please sign in again."
            #endif
        } catch {
            #if NEST_PREVIEW
            guard generation == attempt else { return }
            // A failed refresh can leave the latest verified trip in memory
            // while an older snapshot is still on disk. Keep the current
            // editor and outbox available for the rest of this login.
            if let store, let data = try? PhoneSecrets.load(identity.keychainName),
               store.matches(data), store.profile.expires > Date.now.timeIntervalSince1970 {
                store.disconnected()
                return
            }
            store?.pause()
            store = nil
            locations.reset()
            #endif
            profile = nil
            #if NEST_PREVIEW
            // Only older, read-only snapshots lack a verified member name.
            offline = nil
            do {
                if let token = try PhoneSecrets.load(identity.keychainName),
                   let saved = try await TripVault.openDeviceCopy(identity, token: token) {
                    guard generation == attempt, try PhoneSecrets.load(identity.keychainName) == token else { return }
                    if let person = saved.person {
                        let local = FamilyIdentity.Profile(account: saved.account, person: person, did: nil, expires: saved.expires)
                        open(identity, local, token: token, saved: saved)
                        store?.disconnected()
                        return
                    }
                    offline = saved
                }
            } catch SavedTrip.Failure.expired {
                if generation == attempt { expire() }
                return
            } catch { /* Stay signed out if the protected copy is inaccessible. */ }
            guard generation == attempt else { return }
            #endif
            retry = true
            notice = "Couldn’t check your account. Unlock this device and check your connection."
        }
    }

    #if NEST_PREVIEW
    private func open(_ identity: FamilyIdentity, _ member: FamilyIdentity.Profile, token: Data, saved: SavedTrip? = nil) {
        offline = nil
        if store == nil {
            store = TripStore(identity: identity, profile: member, token: token, cache: .device(identity),
                              currentToken: { try PhoneSecrets.load(identity.keychainName) },
                              vaultForWork: { .device(identity, work: $0) }, saved: saved)
        }
        profile = member
    }

    private func expire() {
        guard let identity else { return }
        generation = UUID()
        locations.reset()
        try? store?.close(discardWork: false)
        store = nil
        try? TripVault.device(identity).clear()
        try? PhoneSecrets.remove(identity.keychainName)
        profile = nil
        offline = nil
        notice = "Your session ended. Sign in with the same account to resume saved changes."
    }
    #endif

    private func signIn() async {
        guard let identity, !busy, let browser = SignInBrowser(application: .shared) else { return }
        busy = true
        notice = nil
        retry = false
        defer { busy = false; locked = false }
        do {
            let attempt = try await identity.begin()
            let callback = try await browser.open(attempt.flow)
            let (person, token) = try await identity.finish(attempt, callback: callback)
            do {
                #if NEST_PREVIEW
                locations.reset()
                try TripVault.device(identity).clear()
                #endif
                try PhoneSecrets.save(Data(token.utf8), as: identity.keychainName)
            } catch {
                try? await identity.signOut(token)
                throw error
            }
            #if NEST_PREVIEW
            open(identity, person, token: Data(token.utf8))
            #else
            profile = person
            #endif
        } catch is CancellationError {
        } catch FamilyIdentity.Failure.denied {
            notice = "That account couldn’t be verified for this family. Choose the Google account originally invited."
        } catch {
            #if NEST_PREVIEW
            notice = "Couldn’t sign in. Check your internet connection or try again later."
            #else
            notice = "Couldn’t complete Google sign-in. Please try again."
            #endif
        }
    }

    private func signOut() {
        guard let identity else { return }
        retry = false
        notice = nil
        profile = nil
        #if NEST_PREVIEW
        generation = UUID()
        offline = nil
        locations.reset()
        do {
            if let store { try store.close(discardWork: true) }
            else { try TripVault.device(identity).clear() }
        } catch { notice = "Couldn’t clear local trip files. Unlock this device and try again." }
        store = nil
        #endif
        do {
            let data = try PhoneSecrets.load(identity.keychainName)
            try PhoneSecrets.remove(identity.keychainName)
            if let data {
                Task { try? await identity.signOut(String(decoding: data, as: UTF8.self)) }
            }
        } catch {
            notice = "Couldn’t clear the saved session. Unlock this device and try again."
        }
    }
}

#if NEST_PREVIEW
extension TripStore {
    func monitor() async {
        guard !Task.isCancelled, let id = resume() else { return }
        // Permission prompts and rapid foreground changes can overlap the
        // previous monitor's cancellation with the next one's first path.
        defer { if monitorID == id { pause() } }
        #if DEBUG && targetEnvironment(simulator)
        if TripRehearsal.enabled {
            let online = await !TripRehearsal.service.offline
            guard monitorID == id else { return }
            connection(online)
            await poll(id)
            return
        }
        #endif
        let path = NWPathMonitor()
        path.pathUpdateHandler = { [weak self] path in
            let connected = path.status == .satisfied
            Task { @MainActor in
                guard let self, self.monitorID == id else { return }
                self.connection(connected)
            }
        }
        path.start(queue: DispatchQueue(label: "fyi.lounge.nest.reachability"))
        defer { path.cancel() }
        await poll(id)
    }

    private func poll(_ id: UUID) async {
        while !Task.isCancelled, monitorID == id {
            do { try await Task.sleep(for: .seconds(chatVisible && !offline ? 6 : 15)) }
            catch { return }
            guard monitorID == id else { return }
            requestSync()
        }
    }
}
#endif

@MainActor
final class SignInBrowser: NSObject, ASWebAuthenticationPresentationContextProviding {
    private let window: UIWindow

    init?(application: UIApplication) {
        guard let scene = application.connectedScenes.first(where: { $0.activationState == .foregroundActive })
            as? UIWindowScene, let window = scene.keyWindow else { return nil }
        self.window = window
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window }

    func open(_ flow: GoogleOAuth.Authorization) async throws -> URL {
        try await withCheckedThrowingContinuation { continuation in
            let session = ASWebAuthenticationSession(url: flow.signIn, callback: .customScheme(flow.scheme)) { url, _ in
                if let url { continuation.resume(returning: url) }
                else { continuation.resume(throwing: CancellationError()) }
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = true
            guard session.canStart else {
                continuation.resume(throwing: GoogleCalendar.Problem.authorization)
                return
            }
            if !session.start() { continuation.resume(throwing: GoogleCalendar.Problem.authorization) }
        }
    }
}
