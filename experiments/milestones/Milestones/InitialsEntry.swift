import SwiftUI

struct InitialsEntry: View {
    let mode: GameMode
    let score: Int
    let save: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var initials = ""
    @FocusState private var typing: Bool

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    Image(systemName: "trophy.fill").font(.largeTitle).foregroundStyle(Edition.gold)
                    Text("You made the board!").font(.system(.title, design: .serif).bold())
                    Text("\(mode.rawValue) · \(score) correct\nEnter three initials")
                        .multilineTextAlignment(.center)
                    TextField("ABC", text: Binding(get: { initials }, set: { initials = ScoreHistory.letters($0) }))
                        .focused($typing).accessibilityLabel("Three initials")
                        .font(.system(.largeTitle, design: .monospaced).bold()).tracking(8)
                        .multilineTextAlignment(.center)
                        .keyboardType(.asciiCapable).textInputAutocapitalization(.characters)
                        .autocorrectionDisabled().submitLabel(.done)
                        .onSubmit { if initials.count == 3 { sign() } }
                        .frame(width: 200, height: 64)
                        .background(.white.opacity(0.1), in: .rect(cornerRadius: 14))
                        .overlay { RoundedRectangle(cornerRadius: 14).stroke(Edition.gold).allowsHitTesting(false) }
                    // An iPad form sheet reports compact width even in landscape.
                    if UIDevice.current.userInterfaceIdiom == .pad {
                        LetterKeys(text: $initials, limit: 3) { typing = false }
                    }
                    Button("Save Initials", action: sign)
                        .buttonStyle(Edition.Action()).frame(maxWidth: 340).disabled(initials.count != 3)
                }
                .frame(maxWidth: .infinity).padding(20)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Edition.ink)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Skip") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", action: sign).disabled(initials.count != 3)
                }
            }
        }
        .presentationSizing(.form)
        .preferredColorScheme(.dark)
        .tint(Edition.gold)
    }

    private func sign() {
        guard initials.count == 3 else { return }
        save(initials)
        dismiss()
    }
}

// A touch alternative when iPadOS sends keystrokes to a hardware keyboard.
struct LetterKeys: View {
    @Binding var text: String
    let limit: Int
    var uppercase = true
    let onTap: () -> Void

    var body: some View {
        VStack(spacing: 8) {
            ForEach(["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"], id: \.self) { row in
                HStack(spacing: 4) {
                    ForEach(Array(row), id: \.self) { letter in
                        let key = uppercase ? String(letter) : letter.lowercased()
                        Button(key) {
                            text += key
                            onTap()
                        }.disabled(text.count >= limit)
                    }
                    if row.last == "M" {
                        Button {
                            if !text.isEmpty { text.removeLast() }
                            onTap()
                        } label: {
                            Image(systemName: "delete.left")
                        }.accessibilityLabel("Delete letter").disabled(text.isEmpty)
                    }
                }
            }
        }.buttonStyle(LetterKey()).frame(maxWidth: 504)
    }

    private struct LetterKey: ButtonStyle {
        @Environment(\.isEnabled) var enabled
        func makeBody(configuration: Configuration) -> some View {
            configuration.label.font(.headline)
                .frame(maxWidth: 48, minHeight: 46)
                .foregroundStyle(Edition.ink)
                .background(configuration.isPressed ? Edition.gold : Edition.cream, in: .rect(cornerRadius: 8))
                .opacity(enabled ? 1 : 0.45)
        }
    }
}
