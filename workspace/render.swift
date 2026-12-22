// Render a single document page or an image that a browser can't decode.
// The original is supplied on stdin. Return a page count followed by PNG.
import Foundation
import CoreGraphics
import ImageIO
import PDFKit

let input = FileHandle.standardInput.readDataToEndOfFile() as CFData
if CommandLine.arguments[1] == "pdf-text" {
    guard let doc = PDFDocument(data: input as Data), !doc.isLocked, doc.allowsCopying,
          let index = Int(CommandLine.arguments[2]), index > 0, index <= doc.pageCount,
          let text = doc.page(at: index - 1)?.string else { exit(1) }
    FileHandle.standardOutput.write(Data(text.utf8.prefix(2_000_000)))
    exit(0)
}
let edge = 2048
var pages = 1
let image: CGImage
if CommandLine.arguments[1] == "pdf" {
    guard let provider = CGDataProvider(data: input), let document = CGPDFDocument(provider),
          document.isUnlocked, let index = Int(CommandLine.arguments[2]),
          index > 0, index <= document.numberOfPages, let page = document.page(at: index) else { exit(1) }
    pages = document.numberOfPages
    let box = page.getBoxRect(.cropBox)
    guard box.width.isFinite, box.height.isFinite, box.width > 0, box.height > 0 else { exit(1) }
    let scale = CGFloat(edge) / max(box.width, box.height)
    let rotated = page.rotationAngle % 180 != 0
    let width = Int((rotated ? box.height : box.width) * scale)
    let height = Int((rotated ? box.width : box.height) * scale)
    guard let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                                  bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                                  bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { exit(1) }
    let rect = CGRect(x: 0, y: 0, width: width, height: height)
    context.setFillColor(gray: 1, alpha: 1)
    context.fill(rect)
    context.concatenate(page.getDrawingTransform(.cropBox, rect: rect, rotate: 0, preserveAspectRatio: true))
    context.drawPDFPage(page)
    guard let snapshot = context.makeImage() else { exit(1) }
    image = snapshot
} else {
    let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: edge,
    ]
    guard let source = CGImageSourceCreateWithData(input, nil),
          let snapshot = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { exit(1) }
    image = snapshot
}
let output = NSMutableData()
guard let destination = CGImageDestinationCreateWithData(output, "public.png" as CFString, 1, nil) else { exit(1) }
CGImageDestinationAddImage(destination, image, nil)
guard CGImageDestinationFinalize(destination) else { exit(1) }
FileHandle.standardOutput.write(Data("\(pages)\n".utf8))
FileHandle.standardOutput.write(output as Data)
