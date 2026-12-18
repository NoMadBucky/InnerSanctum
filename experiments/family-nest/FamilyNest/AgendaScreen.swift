import AuthenticationServices
import SwiftUI

struct AgendaScreen: View {
    @Binding var seat: LabSeat
    @State private var calendarID = ""
    @State private var token: String?
    @State private var events: [AgendaEvent] = []
    @State private var problem: String?
    @State private var loading = false
    @State private var showingLab = false
    @State private var preview = false

    private let clientID = ProcessInfo.processInfo.environment["FAMILY_GOOGLE_CLIENT_ID"] ?? ""
    private var selection: String { calendarID.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Label("Google Calendar · Read-only", systemImage: "calendar")
                        .font(.headline)
                    if preview || token != nil {
                        Text(preview ? "Sample events · No account connected" : selection)
                            .foregroundStyle(.secondary)
                        Button(preview ? "Close preview" : "Disconnect") {
                            events.removeAll()
                            token = nil
                            preview = false
                            problem = nil
                        }
                    } else {
                        TextField("Shared calendar ID", text: $calendarID)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        Button("Connect Google Calendar") { Task { await refresh() } }
                            .disabled(selection.isEmpty || GoogleCalendar.Authorization(clientID: clientID) == nil)
                        #if DEBUG
                        Button("Preview sample events") { Task { await refresh(sample: true) } }
                        #endif
                    }
                } footer: {
                    if preview {
                        Text("These fictional events use the Google Calendar response format.")
                    } else if token == nil && GoogleCalendar.Authorization(clientID: clientID) == nil {
                        Text("Set the Google iOS client ID in the Xcode scheme to connect an account.")
                    } else {
                        Text("Only this phone reads the selected calendar. Share it in Google Calendar so each person can connect it here.")
                    }
                }
                .disabled(loading)

                if loading {
                    ProgressView("Opening calendar…")
                } else if let problem {
                    Label(problem, systemImage: "exclamationmark.circle")
                } else if token != nil || preview {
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
            .refreshable {
                if token != nil || preview { await refresh(sample: preview) }
            }
            .sheet(isPresented: $showingLab) { CalendarScreen(seat: $seat) }
        }
    }

    private func refresh(sample: Bool = false) async {
        guard !loading else { return }
        loading = true
        defer { loading = false }
        problem = nil
        do {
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
                guard let auth = GoogleCalendar.Authorization(clientID: clientID),
                      let browser = SignInBrowser(application: .shared) else { throw GoogleCalendar.Problem.authorization }
                let callback = try await browser.open(auth)
                token = try await GoogleCalendar.accessToken(auth.exchange(callback))
            }
            guard let token else { return }
            events = try await GoogleCalendar.events(calendarID: selection, token: token)
        } catch GoogleCalendar.Problem.authorization {
            token = nil
            events = []
            problem = "Please reconnect Google Calendar with read-only access."
        } catch is CancellationError {
        } catch {
            events = []
            problem = "Can’t open this calendar. Check the ID and your Google sharing permissions."
        }
    }
}

@MainActor
private final class SignInBrowser: NSObject, ASWebAuthenticationPresentationContextProviding {
    private let window: UIWindow

    init?(application: UIApplication) {
        guard let scene = application.connectedScenes.first(where: { $0.activationState == .foregroundActive })
            as? UIWindowScene, let window = scene.keyWindow else { return nil }
        self.window = window
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window }

    func open(_ flow: GoogleCalendar.Authorization) async throws -> URL {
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
            session.start()
        }
    }
}
