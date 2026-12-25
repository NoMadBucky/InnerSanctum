import SwiftUI

#if NEST_PREVIEW
// The device name stays the same in a narrow iPad window. Choose the
// layout independently, using the actual space available to the view.
@MainActor var nestDeviceName: String { UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone" }

struct TripLayout {
    let width: CGFloat
    let text: DynamicTypeSize
    var wide: Bool { width >= 720 && !text.isAccessibilitySize }
    var column: CGFloat { min(424, max(312, width * 0.4)) }
}
#endif

@main
struct FamilyNestApp: App {
    #if NEST_PREVIEW
    init() {
        AlbumPlayback.clean()
        #if DEBUG && targetEnvironment(simulator)
        TripRehearsal.prepare()
        #endif
    }
    #endif

    var body: some Scene {
        WindowGroup {
            FamilySignIn().tint(Color.nest)
        }
    }
}

struct SignedInNest: View {
    let profile: FamilyIdentity.Profile
    let identity: FamilyIdentity
    let signOut: () -> Void
    #if NEST_PREVIEW
    let locations: TripLocations
    @Bindable var store: TripStore
    var body: some View {
        // Reserve actual space above every navigation stack, including when
        // iOS renders floating bars over the tab's safe area.
        VStack(spacing: 0) {
            #if DEBUG && targetEnvironment(simulator)
            if TripRehearsal.enabled { RehearsalControls(store: store) }
            #endif
            if locations.locating {
                HStack {
                    Image(systemName: "location.fill")
                    if locations.oneTime { Text("Finding your pin…") }
                    else if let until = locations.until { Text("Sharing until \(until, style: .time)") }
                    Spacer()
                    Button("Stop", role: .destructive) { locations.stop() }
                        .accessibilityLabel("Stop sharing my location").buttonStyle(.bordered)
                }
                .padding(.horizontal).padding(.vertical, 4).background(.regularMaterial)
            }
            tabs
        }
    }

    private var tabs: some View {
        TabView {
            Tab("Trip", systemImage: "suitcase") {
                NavigationStack {
                    TripScreen(store: store).toolbar { account }
                }
                // The alert must reach someone already viewing a pass.
                // The root itinerary view is offscreen in that case.
                .alert(store.trip?.passes == nil ? "QR passes removed" : "QR passes updated",
                       isPresented: $store.passesChanged) {
                    Button("OK", role: .cancel) {}
                } message: {
                    Text(store.trip?.passes == nil
                         ? "The updated itinerary no longer includes QR passes. Check your booking before going offline."
                         : "Open the current passes and replace any older PDF in Files before going offline.")
                }
            }
            .badge(store.work.edits.filter(\.review).count)
            Tab("Chat", systemImage: "bubble.left.and.bubble.right") {
                NavigationStack {
                    TripChat(store: store).toolbar { account }
                }
            }
            .badge(store.work.sends.contains(where: \.review) ? Text("!") :
                    store.chat.unread > 0 ? Text(store.chat.unread.formatted()) : nil)
            Tab("Album", systemImage: "photo.stack") {
                NavigationStack {
                    AlbumScreen(store: store).toolbar { account }
                }
            }
            .badge(store.work.media.filter { $0.state == .failed }.count)
            Tab("Family", systemImage: "person.3") {
                NavigationStack {
                    FamilyMapScreen(identity: identity, profile: profile, locations: locations).toolbar { account }
                }
            }
            .badge(locations.pending ? 1 : 0)
            Tab("Calendar", systemImage: "calendar") {
                NavigationStack {
                    SharedCalendar(store: store).toolbar { account }
                }
            }
        }
    }

    private var account: some View {
        NavigationLink {
            FamilyRoster(profile: profile, signOut: signOut, store: store)
        } label: {
            Label("My account · \(profile.person.capitalized)", systemImage: "person.crop.circle")
        }
        .accessibilityIdentifier("my-account")
    }
    #else
    // The simulator/practice character is never an account selector.
    @State private var seat = LabSeat.natalie
    #if DEBUG
    @State private var chat = Conversation()
    #endif

    var body: some View {
        TabView {
            Tab("Calendar", systemImage: "calendar") {
                AgendaScreen(seat: $seat, profile: profile, clientID: identity.clientID, signOut: signOut)
            }
            Tab("Messages", systemImage: "bubble.left.and.bubble.right") {
                #if DEBUG
                MessagesScreen(seat: $seat, chat: chat).id(seat)
                #else
                plannedScreen("Messages", icon: "lock.bubble", detail: "Family chat is available in the simulator lab.")
                #endif
            }
            Tab("Photos & Files", systemImage: "photo.on.rectangle.angled") {
                #if DEBUG
                FilesScreen(seat: $seat, chat: chat).id(seat)
                #else
                plannedScreen("Photos & Files", icon: "photo.on.rectangle", detail: "Sharing is available in the simulator lab.")
                #endif
            }
            Tab("Location", systemImage: "location") {
                #if DEBUG
                LocationScreen(seat: $seat)
                #else
                plannedScreen("Location", icon: "location.circle",
                              detail: "One-time check-ins are available in the simulator lab.")
                #endif
            }
        }
    }

    private func plannedScreen(_ title: String, icon: String, detail: String) -> some View {
        NavigationStack {
            ContentUnavailableView("Planned", systemImage: icon, description: Text(detail))
                .navigationTitle(title)
        }
    }
    #endif
}

extension Color {
    // White lettering on the bright dark-mode system teal is hard to read.
    static let nestFill = Color(red: 0, green: 0.42, blue: 0.41)
    static let nest = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? .systemTeal : UIColor(red: 0, green: 0.42, blue: 0.41, alpha: 1)
    })
}

struct FamilyRoster: View {
    let profile: FamilyIdentity.Profile
    let signOut: () -> Void
    #if NEST_PREVIEW
    let store: TripStore
    @State private var confirm = false
    #endif

    var body: some View {
        List {
            Section {
                Label(profile.person.capitalized, systemImage: "person.crop.circle.fill")
                    .font(.headline)
                #if !NEST_PREVIEW
                if let did = profile.did {
                    LabeledContent("Atmosphere DID") {
                        Text(verbatim: did).font(.footnote.monospaced()).textSelection(.enabled)
                    }
                } else {
                    Text("Your Atmosphere identity hasn’t been linked yet.").foregroundStyle(.secondary)
                }
                #endif
                #if NEST_PREVIEW
                LabeledContent("Sign in again by", value: Date(timeIntervalSince1970: profile.expires)
                    .formatted(.dateTime.month().day().hour().minute().timeZone()))
                if !store.work.empty {
                    if store.work.draft != nil { Label("Private chat draft", systemImage: "square.and.pencil") }
                    if !store.work.sends.isEmpty { LabeledContent("Unsent messages", value: store.work.sends.count.formatted()) }
                    if !store.work.edits.isEmpty { LabeledContent("Unsynced trip edits", value: store.work.edits.count.formatted()) }
                    if !store.work.media.isEmpty { LabeledContent("Local photos and videos", value: store.work.media.count.formatted()) }
                }
                Button("Sign out", role: .destructive) { confirm = true }
                    .alert("Sign out and clear this \(nestDeviceName)?", isPresented: $confirm) {
                        Button("Sign out and clear", role: .destructive, action: signOut)
                        Button("Cancel", role: .cancel) {}
                    } message: {
                        Text("This removes the trip, recent chat, drafts, saved calendar, unsent changes and private album copies, including RAW originals. Shared items and exports in Files and Photos stay there.")
                    }
                #else
                Button("Sign out", role: .destructive, action: signOut)
                #endif
            } header: {
                Text("Signed in with Google")
            } footer: {
                #if NEST_PREVIEW
                Text("Session ended? Sign back in with this account to resume queued changes. Choosing Sign out stops sharing and deletes local copies, including unsent work.")
                #else
                Text("On a replacement phone, sign in with the same Google account to restore this profile. Encrypted messages still require phone approval. To recover saved history, you’ll need your backup and code.")
                #endif
            }
            #if DEBUG && !NEST_PREVIEW
            Section {
                ForEach(LabSeat.allCases) { member in
                    VStack(alignment: .leading, spacing: 5) {
                        Text("\(member.name) · \(member == .natalie ? "Admin" : "Member")").font(.headline)
                        Text(verbatim: "@\(member.handle)").foregroundStyle(.secondary).textSelection(.enabled)
                    }
                    .padding(.vertical, 4)
                }
            } header: {
                Text("Family test accounts")
            } footer: {
                Text("These handles belong to the private Docker lab. The calendar connection is separate.")
            }
            #endif
        }
        .navigationTitle("My account")
    }
}

#if !NEST_PREVIEW
struct SeatMenu: View {
    @Binding var seat: LabSeat

    var body: some View {
        Menu {
            ForEach(LabSeat.allCases) { choice in
                Button(choice.name, systemImage: choice == seat ? "checkmark" : "person") {
                    seat = choice
                }
            }
        } label: {
            Label("Practice: \(seat.name)", systemImage: "person.crop.circle")
                .labelStyle(.titleAndIcon)
        }
        .accessibilityLabel("Demo seat: \(seat.name)")
    }
}
#endif
