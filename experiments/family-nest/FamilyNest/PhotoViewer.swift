#if NEST_PREVIEW && os(iOS)
import SwiftUI

// Reuse the open photo. Zooming works offline and never requires another
// download, the Photos library or a second copy of a RAW original.
struct PhotoViewer: View {
    let image: UIImage
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @State private var command = PhotoCanvas.Command(fit: true)

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                Button("Done") { dismiss() }
                    .fontWeight(.semibold).keyboardShortcut(.cancelAction)
                    .frame(minWidth: 44, minHeight: 44)
                Spacer()
                Button { command = .init(fit: true) } label: {
                    Image(systemName: "arrow.down.right.and.arrow.up.left").frame(width: 44, height: 44)
                }
                .accessibilityLabel("Fit photo")
                .keyboardShortcut("0")
                Button { command = .init(fit: false) } label: {
                    Image(systemName: "plus.magnifyingglass").frame(width: 44, height: 44)
                }
                .accessibilityLabel("Zoom in")
                .keyboardShortcut("+")
            }
            .padding(.horizontal)
            PhotoCanvas(image: image, command: command)
        }
        .tint(.white)
        .background(Color.black.ignoresSafeArea())
        .preferredColorScheme(.dark)
        .accessibilityHidden(phase != .active)
        .overlay { if phase != .active { Color.black.ignoresSafeArea() } }
        .privacySensitive()
    }
}

private struct PhotoCanvas: UIViewRepresentable {
    struct Command {
        let id = UUID()
        let fit: Bool
    }
    let image: UIImage
    let command: Command

    func makeUIView(context: Context) -> Canvas { Canvas(image: image) }
    func updateUIView(_ view: Canvas, context: Context) { view.apply(command) }

    final class Canvas: UIScrollView, UIScrollViewDelegate {
        private let photo: UIImageView
        private var lastSize = CGSize.zero
        private var lastCommand: UUID?

        init(image: UIImage) {
            photo = UIImageView(image: image)
            super.init(frame: .zero)
            delegate = self
            maximumZoomScale = 6
            contentInsetAdjustmentBehavior = .never
            showsVerticalScrollIndicator = false
            showsHorizontalScrollIndicator = false
            photo.isAccessibilityElement = true
            photo.accessibilityLabel = "Full screen photo"
            photo.accessibilityHint = "Pinch or double tap to zoom. Drag to move around."
            addSubview(photo)
            let doubleTap = UITapGestureRecognizer(target: self, action: #selector(toggle(_:)))
            doubleTap.numberOfTapsRequired = 2
            addGestureRecognizer(doubleTap)
        }

        required init?(coder: NSCoder) { nil }

        override func layoutSubviews() {
            super.layoutSubviews()
            guard bounds.width > 0, bounds.height > 0, let size = photo.image?.size else { return }
            // Rotation and iPad window resizing change the fit scale. Reset
            // the crop only on a size change, never during an ordinary pan.
            if bounds.size != lastSize {
                lastSize = bounds.size
                zoomScale = 1
                let scale = min(bounds.width / size.width, bounds.height / size.height)
                photo.frame = CGRect(x: 0, y: 0, width: size.width * scale, height: size.height * scale)
                contentSize = photo.frame.size
                contentOffset = .zero
            }
            photo.center = CGPoint(x: max(bounds.width, contentSize.width) / 2,
                                   y: max(bounds.height, contentSize.height) / 2)
            photo.accessibilityValue = Double(zoomScale).formatted(.percent.precision(.fractionLength(0)))
        }

        func viewForZooming(in scrollView: UIScrollView) -> UIView? { photo }

        func apply(_ command: Command) {
            guard lastCommand != command.id else { return }
            lastCommand = command.id
            setZoomScale(command.fit ? 1 : min(maximumZoomScale, zoomScale * 2),
                         animated: !UIAccessibility.isReduceMotionEnabled)
        }

        @objc private func toggle(_ sender: UITapGestureRecognizer) {
            let animated = !UIAccessibility.isReduceMotionEnabled
            guard zoomScale <= 1 else { setZoomScale(1, animated: animated); return }
            let point = sender.location(in: photo)
            let size = CGSize(width: bounds.width / 2.5, height: bounds.height / 2.5)
            zoom(to: CGRect(x: point.x - size.width / 2, y: point.y - size.height / 2,
                            width: size.width, height: size.height), animated: animated)
        }
    }
}
#endif
