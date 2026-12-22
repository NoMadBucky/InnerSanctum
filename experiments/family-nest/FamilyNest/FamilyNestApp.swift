import SwiftUI

@main
struct FamilyNestApp: App {
    #if NEST_PREVIEW
    init() { AlbumPlayback.clean() }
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
    var body: some View {
        TabView {
            Tab("Calendar", systemImage: "calendar") {
                NavigationStack {
                    SharedCalendar(identity: identity, expired: signOut).toolbar { account }
                }
            }
            Tab("Trip", systemImage: "suitcase") {
                NavigationStack {
                    TripScreen(identity: identity, profile: profile, signOut: signOut).toolbar { account }
                }
            }
            Tab("Family", systemImage: "person.3") {
                NavigationStack {
                    FamilyMapScreen(identity: identity, profile: profile, locations: locations).toolbar { account }
                }
            }
            .badge(locations.pending ? 1 : 0)
            Tab("Album", systemImage: "photo.stack") {
                NavigationStack {
                    AlbumScreen(identity: identity, profile: profile, signOut: signOut).toolbar { account }
                }
            }
        }
    }

    private var account: some View {
        NavigationLink {
            FamilyRoster(profile: profile, signOut: signOut)
        } label: {
            Label("My account · \(profile.person.capitalized)", systemImage: "person.crop.circle")
        }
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
    static let nest = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? .systemTeal : UIColor(red: 0, green: 0.42, blue: 0.41, alpha: 1)
    })
}

struct FamilyRoster: View {
    let profile: FamilyIdentity.Profile
    let signOut: () -> Void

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
                Button("Sign out", role: .destructive, action: signOut)
            } header: {
                Text("Signed in with Google")
            } footer: {
                #if NEST_PREVIEW
                Text("Calendar and plans are read-only. Signing out stops location sharing and removes the saved trip from this device.")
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
