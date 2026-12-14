import SwiftUI

struct RulesView: View {
    @Environment(\.dismiss) private var dismiss
    private let sand = Color(red: 0.97, green: 0.81, blue: 0.52)

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    Label("MILESTONES  /  FIELD GUIDE", systemImage: "hourglass")
                        .font(.caption.bold()).tracking(1).foregroundStyle(sand)
                    Text("Where does your card belong?")
                        .font(.system(.largeTitle, design: .serif).bold())
                    step("01", "Draw", "Your first card is dated. Draw another event with its date hidden.")
                    step("02", "Find the slot", "Slide the cards beneath the gold marker or use the arrows. An empty slot can come before, between, or after the dated cards. Only the year counts. Tap Place Here to commit.")
                    step("03", "See the date", "A checkmark earns one point and adds the card to your timeline. On a miss, the card returns in gold to show its correct slot. Tap a dated card to learn more. When you’re ready, tap Draw Next Card.")
                    Divider()
                    Text("Two ways to play").font(.system(.title2, design: .serif).bold())
                    Text("**Standard** · Ten guesses. How many can you place?")
                    Text("**Long Play** · Keep drawing without repeats until your third miss or the deck runs out.")
                    Text("**Collections** · Tap the pack on the home screen to switch topics. Use a pack’s menu to download a CSV example. Import your own CSV and choose its style from the same menu. Scores are kept separately for each pack and mode.")
                    Text("**Combine** · Pick two or more collections to play together. Only one event per year makes the mix. The artwork shuffles independently of the clues.")
                }.padding(24).frame(maxWidth: .infinity, alignment: .leading)
            }
            .background(Color(red: 0.035, green: 0.105, blue: 0.11))
            .navigationTitle("Rules").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Done") { dismiss() } }
        }.preferredColorScheme(.dark)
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
