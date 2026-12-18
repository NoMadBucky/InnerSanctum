import AuthenticationServices
import SwiftUI

struct AgendaScreen: View {
    @Binding var seat: LabSeat
    let profile: FamilyIdentity.Profile
    let clientID: String
    let signOut: () -> Void
    @Environment(\.scenePhase) private var phase
    @State private var address = ""
    @State private var feed: CalendarFeed?
    @State private var checked = false
    @State private var lastUpdate: Date?
    @State private var incomplete = false
    @State private var calendarID = ""
    @State private var token: String?
    @State private var events: [AgendaEvent] = []
    @State private var problem: String?
    @State private var loading = false
    @State private var showingLab = false
    @State private var preview = false

    private var selection: String { calendarID.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Label("Google Calendar · Read-only", systemImage: "calendar")
                        .font(.headline)
                    if preview || token != nil || feed != nil {
                        Text(preview ? "Sample events · No account connected" :
                                (feed != nil ? "Family calendar" : selection))
                            .foregroundStyle(.secondary)
                        if let lastUpdate, !preview {
                            Text("Updated \(lastUpdate, style: .relative) ago").font(.footnote).foregroundStyle(.secondary)
                        }
                        Button(preview ? "Close preview" : "Disconnect") { disconnect() }
                    } else {
                        SecureField("Private iCal address", text: $address)
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                            .keyboardType(.URL).privacySensitive()
                        Button("Connect family calendar") {
                            guard let link = CalendarFeed(address) else {
                                problem = "Paste the complete secret iCal address from Google Calendar."
                                return
                            }
                            address = ""
                            Task { await refresh(connect: link) }
                        }
                        .disabled(address.isEmpty)
                        TextField("Shared calendar ID", text: $calendarID)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        Button("Connect Google Calendar") { Task { await refresh() } }
                            .disabled(selection.isEmpty)
                        #if DEBUG
                        Button("Preview sample events") { Task { await refresh(sample: true) } }
                        #endif
                    }
                } footer: {
                    if preview {
                        Text("These fictional events use the Google Calendar response format.")
                    } else if feed != nil {
                        Text("Pull to refresh. Disconnect removes the private address from this iPhone.")
                    } else if token == nil {
                        Text("Use the secret address in iCal format from Google Calendar settings. Anyone with the link can read this calendar. It’s saved in Keychain on this device only.")
                    } else {
                        Text("Only this phone reads the selected calendar. Share it in Google Calendar so each person can connect it here.")
                    }
                }
                .disabled(loading || !checked)

                if loading {
                    ProgressView("Opening calendar…")
                }
                if let problem {
                    Label(problem, systemImage: "exclamationmark.circle")
                    if feed != nil { Button("Try again") { Task { await refresh() } } }
                }
                if incomplete {
                    Label("Some calendar entries couldn’t be displayed.", systemImage: "exclamationmark.triangle")
                }
                if lastUpdate != nil || preview {
                    Section("Next 30 days") {
                        if events.isEmpty { Text("No scheduled events").foregroundStyle(.secondary) }
                        ForEach(events) { event in
                            HStack(spacing: 16) {
                                VStack {
                                    Text(event.start, format: .dateTime.month(.abbreviated))
                                        .font(.caption.weight(.semibold)).textCase(.uppercase)
                                    Text(event.start, format: .dateTime.day()).font(.title2.weight(.medium))
                                }
                                .foregroundStyle(Color.nest)
                                .frame(minWidth: 44)
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(event.title).font(.headline)
                                    Text(event.timing).font(.subheadline).foregroundStyle(.secondary)
                                }
                            }
                            .padding(.vertical, 4)
                            .privacySensitive()
                        }
                    }
                }
                #if DEBUG && targetEnvironment(simulator)
                Section {
                    Button("Open revision lab", systemImage: "testtube.2") { showingLab = true }
                } header: {
                    Text("Simulator only")
                } footer: {
                    Text("A separate editable test calendar on the three Docker PDSes.")
                }
                #endif
            }
            .navigationTitle("Family Nest")
            .toolbar {
                NavigationLink {
                    FamilyRoster(profile: profile, signOut: signOut)
                } label: {
                    Label("My account · \(profile.person.capitalized)", systemImage: "person.crop.circle")
                }
            }
            .task {
                do {
                    if !checked {
                        #if DEBUG
                        try CalendarFeed.provision(for: profile.account)
                        #endif
                        feed = try CalendarFeed.saved(for: profile.account)
                        checked = true
                    }
                    if feed != nil, lastUpdate == nil { await refresh() }
                } catch {
                    problem = "Couldn’t open the stored calendar. Unlock this phone and try again."
                    checked = true
                }
            }
            .onChange(of: phase) { _, current in
                if current == .active, feed != nil, (lastUpdate ?? .distantPast).timeIntervalSinceNow < -300 {
                    Task { await refresh() }
                }
            }
            .refreshable {
                if feed != nil || token != nil || preview { await refresh(sample: preview) }
            }
            .sheet(isPresented: $showingLab) { CalendarScreen(seat: $seat) }
        }
    }

    private func disconnect() {
        do {
            if feed != nil { try CalendarFeed.forget(for: profile.account) }
            feed = nil
            token = nil
            lastUpdate = nil
            preview = false
            incomplete = false
            events = []
            problem = nil
        } catch { problem = "Couldn’t remove the calendar address. Try again while the phone is unlocked." }
    }

    private func refresh(sample: Bool = false, connect: CalendarFeed? = nil) async {
        guard !loading else { return }
        loading = true
        defer { loading = false }
        problem = nil
        do {
            if let source = connect ?? feed {
                let agenda = try await source.read()
                if connect != nil { try source.remember(for: profile.account) }
                feed = source
                events = agenda.events
                incomplete = agenda.incomplete
                lastUpdate = .now
                #if DEBUG
                CalendarFeed.confirmProvisioning()
                #endif
                return
            }
            if sample {
                let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: Date.now)!
                let day = Date.ISO8601FormatStyle(timeZone: .current).year().month().day()
                let start = Calendar.current.date(bySettingHour: 17, minute: 30, second: 0, of: tomorrow)!
                let end = start.addingTimeInterval(3600)
                let fixture = """
                {"items":[{"id":"1","summary":"School break","start":{"date":"\(day.format(tomorrow))"},
                "end":{"date":"\(day.format(Calendar.current.date(byAdding: .day, value: 1, to: tomorrow)!))"}},
                {"id":"2","summary":"Dinner together","start":{"dateTime":"\(start.ISO8601Format())"},
                "end":{"dateTime":"\(end.ISO8601Format())"}}]}
                """
                events = try await GoogleCalendar.events(calendarID: "sample", token: "sample") { _ in Data(fixture.utf8) }
                preview = true
                return
            }
            if token == nil {
                guard let auth = GoogleOAuth.Authorization(clientID: clientID, purpose: .calendar),
                      let browser = SignInBrowser(application: .shared) else { throw GoogleCalendar.Problem.authorization }
                let callback = try await browser.open(auth)
                token = try await GoogleCalendar.accessToken(auth.exchange(callback))
            }
            guard let token else { return }
            events = try await GoogleCalendar.events(calendarID: selection, token: token)
            lastUpdate = .now
        } catch GoogleCalendar.Problem.authorization {
            token = nil
            events = []
            lastUpdate = nil
            problem = "Please reconnect Google Calendar with read-only access."
        } catch is CancellationError {
        } catch let error as URLError where error.code == .cancelled {
        } catch is PhoneSecrets.Failure {
            problem = "Couldn’t save the calendar in Keychain. Unlock this phone and try again."
        } catch {
            if connect != nil || feed != nil {
                problem = "Couldn’t refresh. Check your connection and the private calendar address."
            } else {
                problem = "Can’t open this calendar. Check the ID and your Google sharing permissions."
            }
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
