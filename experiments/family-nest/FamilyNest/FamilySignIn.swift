import SwiftUI

struct FamilySignIn: View {
    @Environment(\.scenePhase) private var phase
    @State private var profile: FamilyIdentity.Profile?
    @State private var busy = false
    @State private var notice: String?
    @State private var retry = false
    @State private var locked = true

    private let identity: FamilyIdentity? = {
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
                SignedInNest(profile: profile, clientID: identity.clientID, signOut: signOut)
                    .id(profile.account)
                    .disabled(locked)
                    .overlay {
                        if locked {
                            Color(uiColor: .systemBackground).ignoresSafeArea()
                            ProgressView("Checking your account…")
                        }
                    }
            } else {
                welcome
            }
        }
        .task { await resume() }
        .onChange(of: phase) { _, newPhase in
            if newPhase == .background { locked = true }
            if newPhase == .active, locked, !busy { Task { await resume() } }
        }
        .task(id: profile?.expires) {
            guard let expires = profile?.expires else { return }
            let remaining = Date(timeIntervalSince1970: expires).timeIntervalSinceNow
            do { try await Task.sleep(for: .seconds(max(0, remaining))) } catch { return }
            if profile?.expires == expires { await resume() }
        }
    }

    private var welcome: some View {
        ScrollView {
            VStack(spacing: 18) {
                Image("ParentBirds")
                    .resizable().aspectRatio(contentMode: .fit).frame(width: 142)
                    .clipShape(RoundedRectangle(cornerRadius: 34, style: .continuous))
                    .shadow(color: .black.opacity(0.09), radius: 12, y: 6)
                    .accessibilityHidden(true)
                Text("Family Nest").font(.system(.largeTitle, design: .rounded, weight: .bold))
                    .padding(.top, 6)
                Text("Use the Google account your family invited.")
                    .foregroundStyle(.secondary)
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
                Text("New phone? Sign in with the same Google account to restore your profile. Your message history stays encrypted.")
                    .font(.footnote).foregroundStyle(.secondary).padding(.top, 12)
            }
            .multilineTextAlignment(.center)
            .frame(maxWidth: 320)
            .padding(28)
            .frame(maxWidth: .infinity)
            .containerRelativeFrame(.vertical) { height, _ in max(560, height) }
        }
        .scrollBounceBehavior(.basedOnSize)
        .background(LinearGradient(colors: [.nest.opacity(0.09), .clear], startPoint: .top, endPoint: .bottom))
    }

    private func resume() async {
        guard let identity, !busy else { return }
        locked = true
        busy = true
        retry = false
        defer { busy = false; locked = phase == .background }
        do {
            guard let data = try PhoneSecrets.load(identity.keychainName) else {
                profile = nil
                return
            }
            profile = try await identity.resume(String(decoding: data, as: UTF8.self))
            notice = nil
        } catch FamilyIdentity.Failure.expired {
            profile = nil
            try? PhoneSecrets.remove(identity.keychainName)
            notice = "Your session ended. Please sign in again."
        } catch {
            profile = nil
            retry = true
            notice = "Couldn’t check your account. Unlock this phone and check your connection."
        }
    }

    private func signIn() async {
        guard let identity, !busy, let browser = SignInBrowser(application: .shared) else { return }
        busy = true
        notice = nil
        retry = false
        defer { busy = false; locked = phase == .background }
        do {
            let attempt = try await identity.begin()
            let callback = try await browser.open(attempt.flow)
            let (person, token) = try await identity.finish(attempt, callback: callback)
            do {
                try PhoneSecrets.save(Data(token.utf8), as: identity.keychainName)
            } catch {
                try? await identity.signOut(token)
                throw error
            }
            profile = person
        } catch is CancellationError {
        } catch FamilyIdentity.Failure.denied {
            notice = "That account couldn’t be verified for this family. Choose the Google account originally invited."
        } catch {
            notice = "Couldn’t complete Google sign-in. Please try again."
        }
    }

    private func signOut() {
        guard let identity, !busy else { return }
        profile = nil
        retry = false
        notice = nil
        do {
            let data = try PhoneSecrets.load(identity.keychainName)
            try PhoneSecrets.remove(identity.keychainName)
            if let data {
                Task { try? await identity.signOut(String(decoding: data, as: UTF8.self)) }
            }
        } catch {
            notice = "Couldn’t clear the saved session. Unlock this iPhone and try again."
        }
    }
}
