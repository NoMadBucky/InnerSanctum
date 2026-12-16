import SwiftUI

struct RulesView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var teaching = false
    private let sand = Color(red: 0.97, green: 0.81, blue: 0.52)

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    Label("MILESTONES  /  FIELD GUIDE", systemImage: "hourglass")
                        .font(.caption.bold()).tracking(1).foregroundStyle(sand)
                    Text("Where does your card belong?")
                        .font(.system(.largeTitle, design: .serif).bold())
                    Button("Watch How to Play", systemImage: "play.rectangle") { teaching = true }
                        .buttonStyle(Edition.Action())
                    step("01", "Choose a pack", "Swipe the illustrated pack, use the arrows, or tap View All Packs to open Collections. Tap a pack there to select it. To mix packs, choose Combine, select at least two and tap Use Packs. Each year appears once. Personal cards take priority when years overlap.")
                    step("02", "Choose a mode", "Standard gives you ten guesses. Long Play continues without repeats until your third miss or the last card. Tap New Game, or double-tap a pack at home or in Collections to play it in the selected mode.")
                    step("03", "Start your timeline", "Your first card is free. Drag it to the “?” or tap the “?” to move it there. Double-tap the card to continue. You can also tap Draw First Card to go straight to your first guess.")
                    step("04", "Place a guess", "Did it happen before or after the date on the timeline? Only the year counts. Tap a “?” or drag the card to it. You can move it again until you double-tap the card or tap Place Here. Double-tap an empty “?” to place and confirm in one move. Slide the timeline, use the arrows or hold the card near either edge to scroll.")
                    step("05", "See the date", "A checkmark earns one point and adds the card to your timeline. A miss returns in gold to show the correct slot, then leaves the table. Tap a dated card to learn more. Tap Draw Next Card to continue.")
                    step("06", "See Results", "The top five scores are saved on this device for each pack or combination and mode. If you qualify, type three initials or tap the letter keys on iPad, then save. You can reopen Add Initials before leaving the results.")
                    Divider()
                    Text("**Your own collection** · Use a pack’s menu to download a CSV example. Import your own CSV with at least 11 distinct years and choose its style from the menu.")
                }.padding(24).frame(maxWidth: .infinity, alignment: .leading)
            }
            .background(Color(red: 0.035, green: 0.105, blue: 0.11))
            .navigationTitle("Rules").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() } }
        }.preferredColorScheme(.dark)
            .fullScreenCover(isPresented: $teaching) { HowToPlay { teaching = false } }
    }

    private func step(_ number: String, _ heading: String, _ text: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 14) {
            Text(number).font(.headline.monospacedDigit()).foregroundStyle(sand)
            VStack(alignment: .leading, spacing: 5) {
                Text(heading).font(.system(.title3, design: .serif).bold())
                Text(text)
            }
        }.accessibilityElement(children: .combine)
    }
}
