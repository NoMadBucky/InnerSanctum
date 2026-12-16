import SwiftUI

// Use the same coordinates for snapping, hit testing and scrolling a gap
// under the finger.
struct TimelineRail {
    let pitch: CGFloat
    var frame = CGRect.zero
    var position = ScrollPosition(x: 0)
    var phase = ScrollPhase.idle
    var offset: CGFloat = 0
    var gap = 0

    // With just the free card on the table, keep both choices in view.
    // Keep the row's travel shorter than half a ticket so the drop point
    // still hits that ticket if the player double-taps without moving.
    var paired = false
    var step: CGFloat { paired ? 24 : pitch }
    private var inset: CGFloat { (pitch - step) / 2 }
    var markerOffset: CGFloat { gap == 0 ? -inset : inset }
    var centered: Bool { abs(offset - CGFloat(gap) * step) < 1 }
    var slotY: CGFloat { frame.midY + 11 } // Half the gauge's 22-point inset.

    func slotCenter(_ index: Int) -> CGPoint {
        CGPoint(x: frame.midX - inset + CGFloat(index) * pitch - offset, y: slotY)
    }

    mutating func center(_ index: Int) {
        gap = index
        // A zero-distance animated scroll can enter .animating without
        // ever reporting .idle. A drop on the marker is ready immediately.
        guard !centered || phase != .idle else { return }
        position.scrollTo(x: CGFloat(index) * step)
    }

    private func nearest(_ distance: CGFloat, spacing: CGFloat, last: Int) -> Int {
        let index = (distance / spacing).rounded()
        return min(last, max(0, Int(index)))
    }

    mutating func track(_ x: CGFloat, last: Int, draggingCard: Bool) {
        // Only a card in flight needs per-frame coordinates. During a swipe,
        // update the board and its haptics just when crossing a boundary.
        if draggingCard || phase == .idle {
            offset = x
        } else if phase == .interacting || phase == .decelerating {
            let next = nearest(x, spacing: step, last: last)
            if next != gap { gap = next }
        }
    }

    mutating func settle(at x: CGFloat, last: Int, from previous: ScrollPhase) {
        offset = x
        if previous != .animating { gap = nearest(x, spacing: step, last: last) }
    }

    func dropGap(at point: CGPoint, last: Int) -> Int? {
        guard !frame.isEmpty, frame.insetBy(dx: 0, dy: -12).contains(point) else { return nil }
        return nearest(offset + inset + point.x - frame.midX, spacing: pitch, last: last)
    }

    func edge(at point: CGPoint) -> Int? {
        let width = max(44, min(110, (frame.width - pitch) / 2))
        if point.x < frame.minX + width { return -1 }
        if point.x > frame.maxX - width { return 1 }
        return nil
    }

    // Keep the whole pocket visible just inside the edge, even on a phone
    // where the next gap would normally lie beyond the viewport.
    func edgeOffset(for index: Int, direction: Int, last: Int) -> CGFloat {
        let inset = frame.width / 2 - 56
        let x = CGFloat(index) * pitch - CGFloat(direction) * inset
        return min(CGFloat(last) * pitch, max(0, x))
    }
}

struct TimelineSnap: ScrollTargetBehavior {
    let pitch: CGFloat
    let draggingCard: Bool

    @available(iOS 18.4, *)
    func properties(context: PropertiesContext) -> Properties {
        // Favor a short glide between adjacent pockets over a long coast.
        var properties = Properties()
        properties.limitsScrolls = true
        return properties
    }

    func updateTarget(_ target: inout ScrollTarget, context: TargetContext) {
        // Edge scrolling temporarily aligns pockets with the finger instead
        // of the center marker. The drop (or cancellation) recenters the rail.
        guard !draggingCard else { return }
        let projected = (target.rect.minX / pitch).rounded() * pitch
        let end = max(0, context.contentSize.width - context.containerSize.width)
        target.rect.origin.x = min(max(0, projected), end)
    }
}
