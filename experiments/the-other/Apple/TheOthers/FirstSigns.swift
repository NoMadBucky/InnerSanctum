import SwiftUI

/// The same marks recur on the receiver, in the journal and during replay.
/// Derive them entirely from the event the player has already seen.
enum FirstSign: Int, CaseIterable {
    case reach, retreat, ripple, falling, flicker, cross, gap, offer, request, alternate, level, distress

    var name: String { Entry.signs[rawValue].0 }
    var reading: String { Entry.signs[rawValue].1 }
}

extension Record {
    var light: FirstSign? {
        if speaker == .instrument {
            switch cue {
            case .crack: return .distress
            case .parcel: return .offer
            default: return nil
            }
        }
        guard speaker == .other else { return nil }
        switch cue {
        case .first: return text.contains("gap") ? .gap : text.contains("arc is open") ? .offer : .reach
        case .mark: return .reach
        case .trace, .duet: return .alternate
        case .caution: return .retreat
        case .offence: return text.contains("Amber") ? .falling : .cross
        case .repaired: return text.contains("hold the mark still") ? .level : .ripple
        case .protected: return .flicker
        case .bargain: return text.contains("declines") ? .level : .offer
        case .sample:
            if text.contains("barrier") { return .retreat }
            if text.contains("open arc") { return .offer }
            return .request
        case .silent, .testimony: return .level
        case .tide: return .alternate
        default: return nil
        }
    }
}

struct LightStroke: Shape {
    let mark: FirstSign
    func path(in rect: CGRect) -> Path {
        var p = Path()
        func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: rect.minX + rect.width * x / 100, y: rect.minY + rect.height * y / 40)
        }
        func line(_ points: [(CGFloat, CGFloat)]) {
            guard let first = points.first else { return }
            p.move(to: point(first.0, first.1))
            for (x, y) in points.dropFirst() { p.addLine(to: point(x, y)) }
        }
        switch mark {
        case .reach:
            p.move(to: point(6, 31))
            p.addCurve(to: point(94, 9), control1: point(42, 35), control2: point(57, 5))
            line([(79, 5), (94, 9), (83, 18)])
        case .retreat:
            line([(92, 9), (63, 9), (43, 30), (7, 30)])
            line([(20, 21), (7, 30), (20, 37)])
        case .ripple:
            for r in [6, 17, 31] {
                let radius = CGFloat(r) * rect.width / 100
                p.addEllipse(in: CGRect(x: rect.midX - radius, y: rect.midY - radius * 0.48,
                                        width: radius * 2, height: radius * 0.96))
            }
        case .falling:
            for k in 0..<5 {
                let at = point(CGFloat(15 + k * 17), CGFloat(6 + k * 7))
                p.addEllipse(in: CGRect(x: at.x - 2, y: at.y - 2, width: 4, height: 4))
            }
        case .flicker:
            line([(12, 22), (32, 22), (37, 10), (43, 33), (49, 5), (54, 35), (61, 10), (65, 22), (88, 22)])
        case .cross:
            line([(20, 5), (79, 35)])
            line([(77, 5), (24, 35)])
        case .gap:
            line([(7, 26), (20, 11), (33, 26)])
            line([(67, 26), (80, 11), (93, 26)])
        case .offer, .request:
            p.move(to: point(14, 8))
            p.addCurve(to: point(86, 8), control1: point(18, 42), control2: point(81, 42))
            if mark == .request {
                p.addQuadCurve(to: point(50, 19), control: point(59, 2))
            } else {
                line([(47, 13), (53, 13)])
            }
        case .alternate:
            line([(4, 10), (31, 10)])
            line([(37, 30), (63, 30)])
            line([(69, 10), (96, 10)])
        case .level:
            line([(8, 20), (92, 20)])
        case .distress:
            line([(4, 24), (15, 24), (21, 6), (25, 34), (33, 12), (42, 24),
                  (59, 24), (65, 6), (69, 34), (77, 12), (86, 24), (96, 24)])
        }
        return p
    }
}

struct LightMark: View {
    let sign: FirstSign
    var replay = 0
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var traced = false
    var body: some View {
        LightStroke(mark: sign)
            .trim(from: 0, to: still || traced ? 1 : 0.01)
            .stroke(Sea.tide, style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
            .shadow(color: Sea.tide.opacity(0.55), radius: 4)
            .frame(width: 90, height: 36)
            .accessibilityHidden(true)
            .task(id: replay) {
                guard !still else { return }
                traced = false
                await Task.yield()
                guard !Task.isCancelled else { return }
                withAnimation(.easeInOut(duration: 0.86)) { traced = true }
            }
    }
}

struct Receiver: View {
    let sign: FirstSign
    let guided: Bool
    @State private var replay = 0
    @Environment(\.dynamicTypeSize) private var size
    var body: some View {
        Button {
            replay += 1
        } label: {
            let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(spacing: 12))
            layout {
                LightMark(sign: sign, replay: replay)
                Text(sign.name).font(.subheadline).multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                if !size.isAccessibilitySize { Spacer(minLength: 0) }
                Image(systemName: "arrow.counterclockwise").font(.subheadline)
            }.foregroundStyle(Sea.tide).padding(.horizontal, 10)
                .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                .background(Sea.panel, in: RoundedRectangle(cornerRadius: 13))
        }.buttonStyle(.plain).accessibilityLabel("Replay sign: \(sign.name)")
            .accessibilityIdentifier("replaySign\(sign.rawValue)")
        if guided { Aside("First Signs · \(sign.reading)") }
    }
}
