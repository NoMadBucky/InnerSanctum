import SwiftUI

// The first gap is at the viewport center at offset zero. Use the same
// coordinates for snapping, hit testing and scrolling a gap under the finger.
struct TimelineRail {
    let pitch: CGFloat
    var frame = CGRect.zero
    var position = ScrollPosition(x: 0)
    var phase = ScrollPhase.idle
    var offset: CGFloat = 0
    var gap = 0

    var centered: Bool { abs(offset - CGFloat(gap) * pitch) < 1 }
    var slotY: CGFloat { frame.midY + 11 } // Half the gauge's 22-point inset.

    func slotCenter(_ index: Int) -> CGPoint {
        CGPoint(x: frame.midX + CGFloat(index) * pitch - offset, y: slotY)
    }

    mutating func center(_ index: Int) {
        gap = index
        // A zero-distance animated scroll can enter .animating without
        // ever reporting .idle. A drop on the marker is ready immediately.
        guard !centered || phase != .idle else { return }
        position.scrollTo(x: CGFloat(index) * pitch)
    }

    private func nearest(_ distance: CGFloat, last: Int) -> Int {
        let index = (distance / pitch).rounded()
        return min(last, max(0, Int(index)))
    }

    mutating func track(_ x: CGFloat, last: Int, draggingCard: Bool) {
        // Only a card in flight needs per-frame coordinates. During a swipe,
        // update the board and its haptics just when crossing a boundary.
        if draggingCard || phase == .idle {
            offset = x
        } else if phase == .interacting || phase == .decelerating {
            let next = nearest(x, last: last)
            if next != gap { gap = next }
        }
    }

    mutating func settle(at x: CGFloat, last: Int, from previous: ScrollPhase) {
        offset = x
        if previous != .animating { gap = nearest(x, last: last) }
    }

    func dropGap(at point: CGPoint, last: Int) -> Int? {
        guard !frame.isEmpty, frame.insetBy(dx: 0, dy: -12).contains(point) else { return nil }
        return nearest(offset + point.x - frame.midX, last: last)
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
