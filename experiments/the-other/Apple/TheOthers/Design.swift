import SwiftUI

enum Sea {
    static let night = Color(red: 0.022, green: 0.064, blue: 0.113)
    static let panel = Color(red: 0.057, green: 0.119, blue: 0.173)
    static let edge = Color(red: 0.18, green: 0.29, blue: 0.34)
    static let foam = Color(red: 0.90, green: 0.96, blue: 0.95)
    static let mist = Color(red: 0.66, green: 0.765, blue: 0.80)
    static let tide = Color(red: 0.48, green: 0.92, blue: 0.86)
    static let gold = Color(red: 1, green: 0.815, blue: 0.53)
    static let coral = Color(red: 1, green: 0.62, blue: 0.57)
    static let heading = Font.system(.title, design: .serif, weight: .medium)
    static let subheading = Font.system(.title2, design: .serif, weight: .medium)
}

struct UnderIce: View {
    var leg: Int
    var faded = true
    @Environment(\.accessibilityReduceMotion) var still
    @Environment(\.scenePhase) var phase
    var body: some View {
        GeometryReader { proxy in
            let width = proxy.size.width
            let height = proxy.size.height
            ZStack {
                Image(["Orchard","Crossing","Thaw"][leg])
                    .resizable().scaledToFill()
                    .frame(width: width, height: height)
                    .clipped()
                TimelineView(.animation(minimumInterval: 1 / 18, paused: still || phase != .active)) { time in
                    Canvas { context, size in
                        let t = time.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1000)
                        for k in 0..<32 {
                            let s = Double(k)
                            let x = ((s * 0.618).truncatingRemainder(dividingBy: 1) * size.width) + sin(t * 0.38 + s) * 5
                            let fraction = (s * 0.371 + t * (0.012 + (s.truncatingRemainder(dividingBy: 3)) * 0.003))
                                .truncatingRemainder(dividingBy: 1)
                            let y = size.height * (1 - fraction)
                            let r = k % 4 == 0 ? 2.5 : 1.3
                            let alpha = 0.3 + 0.26 * sin(t * 0.8 + s)
                            let path = Path(ellipseIn: CGRect(x: x, y: y, width: r, height: r))
                            context.fill(path, with: .color((k % 7 == 0 ? Sea.gold : Sea.foam).opacity(alpha)))
                        }
                    }
                }
                if faded {
                    LinearGradient(stops: [.init(color: .clear, location: 0.58),
                                           .init(color: Sea.night, location: 1)], startPoint: .top, endPoint: .bottom)
                }
            }
        }
        .accessibilityHidden(true)
    }
}

struct ActionStyle: ButtonStyle {
    var primary = false
    var danger = false
    @Environment(\.isEnabled) var enabled
    func makeBody(configuration: Configuration) -> some View {
        let mark = danger ? Sea.coral : Sea.tide
        configuration.label
            .font(.headline)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 15).padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: 50)
            .foregroundStyle(primary ? Sea.night : danger ? Sea.coral : Sea.foam)
            .background(primary ? mark : mark.opacity(0.059), in: RoundedRectangle(cornerRadius: 15))
            .overlay(RoundedRectangle(cornerRadius: 15).stroke(primary ? .clear : mark.opacity(0.32), lineWidth: 1))
            .opacity(enabled ? (configuration.isPressed ? 0.68 : 1) : 0.42)
            .contentShape(Rectangle())
    }
}

struct Action: View {
    let title: String
    let icon: String
    let key: String
    let primary: Bool
    let danger: Bool
    let run: () -> Void
    init(_ title: String, _ icon: String, key: String = "", primary: Bool = false,
         danger: Bool = false, run: @escaping () -> Void) {
        self.title = title
        self.icon = icon
        self.key = key.isEmpty ? title : key
        self.primary = primary
        self.danger = danger
        self.run = run
    }
    var body: some View {
        Button(action: run) { Label(title, systemImage: icon) }
            .buttonStyle(ActionStyle(primary: primary, danger: danger))
            .accessibilityIdentifier(key)
    }
}

struct SectionTag: View {
    var title: String
    var tint = Sea.gold
    init(_ title: String, _ tint: Color = Sea.gold) { self.title = title; self.tint = tint }
    var body: some View {
        Text(title.uppercased()).font(.caption.weight(.bold)).tracking(1.5).foregroundStyle(tint)
            .fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
    }
}

struct Block<Content: View>: View {
    var title: String?
    var tint: Color
    @ViewBuilder var content: () -> Content
    init(_ title: String? = nil, tint: Color = Sea.gold, @ViewBuilder content: @escaping () -> Content) {
        self.title = title; self.tint = tint; self.content = content
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let title { SectionTag(title, tint) }
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(Sea.panel, in: RoundedRectangle(cornerRadius: 19))
        .overlay(RoundedRectangle(cornerRadius: 19).stroke(Sea.edge.opacity(0.58), lineWidth: 1))
    }
}

struct Choice: View {
    let title: String
    let bodyText: String?
    let icon: String
    let chosen: Bool
    var key: String
    let select: () -> Void
    init(_ title: String, _ text: String? = nil, icon: String, chosen: Bool, key: String = "", select: @escaping () -> Void) {
        self.title = title; bodyText = text; self.icon = icon; self.chosen = chosen
        self.key = key.isEmpty ? title : key; self.select = select
    }
    var body: some View {
        Button(action: select) {
            HStack(spacing: 12) {
                Image(systemName: icon).foregroundStyle(chosen ? Sea.tide : Sea.mist)
                    .font(.title3).frame(width: 25)
                VStack(alignment: .leading, spacing: 5) {
                    Text(title).font(.headline).foregroundStyle(Sea.foam)
                    if let bodyText { Text(bodyText).font(.subheadline).foregroundStyle(Sea.mist) }
                }
                .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 1)
                Image(systemName: chosen ? "checkmark.circle.fill" : "circle").foregroundStyle(chosen ? Sea.tide : Sea.edge)
            }
            .multilineTextAlignment(.leading).padding(.horizontal, 14).padding(.vertical, 12)
            .frame(minHeight: 48).background(chosen ? Sea.tide.opacity(0.10) : Sea.panel, in: RoundedRectangle(cornerRadius: 15))
            .overlay(RoundedRectangle(cornerRadius: 15).stroke(chosen ? Sea.tide : Sea.edge.opacity(0.6)))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier(key)
        .accessibilityAddTraits(chosen ? .isSelected : [])
    }
}

struct Aside: View {
    var text: String
    var tint: Color
    init(_ text: String, _ tint: Color = Sea.mist) { self.text = text; self.tint = tint }
    var body: some View {
        Text(text).font(.subheadline).foregroundStyle(tint).fixedSize(horizontal: false, vertical: true)
            .lineSpacing(2)
    }
}

struct CaptionValue: View {
    var title: String
    var value: String
    var tint: Color
    init(_ title: String, _ value: String, _ tint: Color = Sea.foam) {
        self.title = title; self.value = value; self.tint = tint
    }
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack {
                Text(title).foregroundStyle(Sea.mist).fixedSize()
                Spacer()
                Text(value).foregroundStyle(tint).fixedSize()
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(title).foregroundStyle(Sea.mist)
                Text(value).foregroundStyle(tint)
            }
        }
        .font(.subheadline.weight(.medium)).monospacedDigit().accessibilityElement(children: .combine)
    }
}

struct AdaptivePair<Content: View>: View {
    @ViewBuilder var content: Content
    @Environment(\.dynamicTypeSize) var size
    var body: some View {
        let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) :
            AnyLayout(HStackLayout(alignment: .top, spacing: 10))
        layout { content }
    }
}

struct IconButton: View {
    let title: String
    let icon: String
    var key: String
    let perform: () -> Void
    init(_ title: String, _ icon: String, key: String = "", perform: @escaping () -> Void) {
        self.title = title; self.icon = icon; self.key = key.isEmpty ? title : key; self.perform = perform
    }
    var body: some View {
        Button(action: perform) {
            Image(systemName: icon).font(.system(size: 19, weight: .medium))
                .frame(width: 44, height: 44).contentShape(Rectangle())
        }.accessibilityLabel(title).accessibilityIdentifier(key).help(title)
    }
}

struct PageTitle: View {
    var tag: String
    var title: String
    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            SectionTag(tag)
            Text(title).font(Sea.heading).accessibilityAddTraits(.isHeader)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct RouteLine: View {
    var leg: Int
    private let sites = ["Orchard", "Crossing", "Thaw"]
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) {
                ForEach(Array(sites.enumerated()), id: \.offset) { i, name in
                    if i > 0 { Rectangle().fill(Sea.edge).frame(minWidth: 10, maxHeight: 1).accessibilityHidden(true) }
                    Label(name, systemImage: i < leg ? "checkmark.circle.fill" : i == leg ? "scope" : "circle")
                        .fixedSize().foregroundStyle(i == leg ? Sea.gold : i < leg ? Sea.tide : Sea.mist)
                }
            }
            Label("\(sites[leg]) · \(leg + 1) / 3", systemImage: "scope").foregroundStyle(Sea.gold)
        }.font(.caption.weight(.medium)).accessibilityElement(children: .combine)
            .accessibilityLabel("Meeting \(leg + 1) of three: \(sites[leg])")
    }
}

struct DraftField: View {
    let prompt: String
    @Binding var text: String
    let key: String
    var lines: ClosedRange<Int> = 1...1
    @FocusState private var editing: Bool
    var body: some View {
        HStack(alignment: .top, spacing: 2) {
            TextField(prompt, text: $text, axis: lines.upperBound == 1 ? .horizontal : .vertical)
                .lineLimit(lines).focused($editing).accessibilityIdentifier(key)
                .onSubmit { editing = false }
            if editing {
                IconButton("Hide keyboard", "keyboard.chevron.compact.down", key: "\(key)Dismiss") {
                    editing = false
                }
            }
        }.inkField()
    }
}

extension View {
    func inkField() -> some View {
        self.padding(13).background(Sea.night.opacity(0.88), in: RoundedRectangle(cornerRadius: 13))
            .overlay(RoundedRectangle(cornerRadius: 13).stroke(Sea.edge, lineWidth: 1))
    }
    func tideTheme() -> some View {
        self.preferredColorScheme(.dark).foregroundStyle(Sea.foam).tint(Sea.tide)
    }
}
