import SwiftUI

@main
struct FamilyNestApp: App {
    @State private var seat = LabSeat.natalie
    #if DEBUG && targetEnvironment(simulator)
    @State private var chat = Conversation()
    #endif

    var body: some Scene {
        WindowGroup {
            TabView {
                Tab("Calendar", systemImage: "calendar") {
                    AgendaScreen(seat: $seat)
                }
                Tab("Messages", systemImage: "bubble.left.and.bubble.right") {
                    #if DEBUG && targetEnvironment(simulator)
                    MessagesScreen(seat: $seat, chat: chat).id(seat)
                    #else
                    plannedScreen("Messages", icon: "lock.bubble", detail: "Family chat is available in the simulator lab.")
                    #endif
                }
                Tab("Photos & Files", systemImage: "photo.on.rectangle.angled") {
                    #if DEBUG && targetEnvironment(simulator)
                    FilesScreen(seat: $seat, chat: chat).id(seat)
                    #else
                    plannedScreen("Photos & Files", icon: "photo.on.rectangle", detail: "Sharing is available in the simulator lab.")
                    #endif
                }
                Tab("Location", systemImage: "location") {
                    #if DEBUG && targetEnvironment(simulator)
                    LocationScreen(seat: $seat)
                    #else
                    plannedScreen("Location", icon: "location.circle",
                                  detail: "One-time check-ins are available in the simulator lab.")
                    #endif
                }
            }
            .tint(Color.nest)
        }
    }

    private func plannedScreen(_ title: String, icon: String, detail: String) -> some View {
        NavigationStack {
            ContentUnavailableView("Planned", systemImage: icon, description: Text(detail))
                .navigationTitle(title)
        }
    }
}

extension Color {
    static let nest = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? .systemTeal : UIColor(red: 0, green: 0.42, blue: 0.41, alpha: 1)
    })
}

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
            Label(seat.name, systemImage: "person.crop.circle")
                .labelStyle(.titleAndIcon)
        }
        .accessibilityLabel("Demo seat: \(seat.name)")
    }
}
