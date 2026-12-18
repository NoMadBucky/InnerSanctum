import AuthenticationServices
import SwiftUI

struct FamilySignIn: View {
    @Environment(\.scenePhase) private var phase
    @State private var profile: FamilyIdentity.Profile?
    @State private var busy = false
    @State private var notice: String?
    @State private var retry = false
    @State private var locked = true
    #if NEST_PREVIEW
    @State private var example = false
    #endif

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
                SignedInNest(profile: profile, identity: identity, signOut: signOut)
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
                Text("Sign in with your invited Google account. Your family calendar opens automatically.")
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
                            SharedCalendar(identity: nil)
                                .toolbar { Button("Done") { example = false } }
                        }
                    }
                Text("Only invited accounts can see family events. The sample uses fictional events.")
                    .font(.footnote).foregroundStyle(.secondary).padding(.top, 12)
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
            #if NEST_PREVIEW
            notice = "Couldn’t sign in. Check your internet connection or try again later."
            #else
            notice = "Couldn’t complete Google sign-in. Please try again."
            #endif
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
