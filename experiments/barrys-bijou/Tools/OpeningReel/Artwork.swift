import CoreGraphics
import CoreText
import Foundation

// Set coordinates are in points, measured down from the top left of an 800 × 600 gate.
typealias XY = (Double, Double)
let gate = CGRect(x: 0, y: 0, width: 800, height: 600)
let night = 0x061321, gold = 0xf5c77a, ivory = 0xfff2c4
let brass = [0xffefa8, 0xb97432, 0xffe59d, 0xfff9d2, 0xd79745, 0x824420]
let space = CGColorSpace(name: CGColorSpace.sRGB)!

func rgb(_ hex: Int, _ alpha: Double = 1) -> CGColor {
    CGColor(srgbRed: Double(hex >> 16) / 255, green: Double((hex >> 8) & 255) / 255,
            blue: Double(hex & 255) / 255, alpha: alpha)
}
func ease(_ t: Double) -> Double {
    let x = max(0, min(1, t))
    return x*x*(3 - 2*x)
}
func point(_ p: XY) -> CGPoint { CGPoint(x: p.0, y: p.1) }
func polygon(_ vertices: [XY]) -> CGPath {
    let path = CGMutablePath()
    path.addLines(between: vertices.map(point))
    path.closeSubpath()
    return path
}
func panel(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ cut: Double = 0) -> CGPath {
    if cut == 0 { return CGPath(rect: CGRect(x: x, y: y, width: w, height: h), transform: nil) }
    let r = x+w, b = y+h
    return polygon([(x+cut,y),(r-cut,y),(r,y+cut),(r,b-cut),(r-cut,b),(x+cut,b),(x,b-cut),(x,y+cut)])
}

/// Cut a reusable stencil from a system typeface. Tight bounds make the visible
/// capitals (rather than the line box) land on the same architectural baseline.
func type(_ text: String, font: String, tracking: Double, in rect: CGRect) -> CGPath {
    let face = CTFontCreateWithName(font as CFString, 100, nil)
    let letters = Array(text.utf16)
    var glyphs = [CGGlyph](repeating: 0, count: letters.count)
    precondition(CTFontGetGlyphsForCharacters(face, letters, &glyphs, letters.count))
    var advances = [CGSize](repeating: .zero, count: glyphs.count)
    CTFontGetAdvancesForGlyphs(face, .horizontal, glyphs, &advances, glyphs.count)
    let path = CGMutablePath()
    var offset = 0.0
    for (glyph, advance) in zip(glyphs, advances) {
        if let outline = CTFontCreatePathForGlyph(face, glyph, nil) {
            path.addPath(outline, transform: CGAffineTransform(translationX: offset, y: 0))
        }
        offset += advance.width + tracking
    }
    let bounds = path.boundingBoxOfPath
    var transform = CGAffineTransform(translationX: rect.minX, y: rect.maxY)
        .scaledBy(x: rect.width/bounds.width, y: -rect.height/bounds.height)
        .translatedBy(x: -bounds.minX, y: -bounds.minY)
    return path.copy(using: &transform)!
}

struct Ink {
    let c: CGContext

    func layer(_ body: () -> Void) {
        c.saveGState()
        body()
        c.restoreGState()
    }
    func fill(_ shape: CGPath, _ color: Int, _ alpha: Double = 1) {
        c.setFillColor(rgb(color, alpha)); c.addPath(shape); c.fillPath()
    }
    func box(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ color: Int, _ alpha: Double = 1) {
        c.setFillColor(rgb(color, alpha)); c.fill(CGRect(x: x, y: y, width: w, height: h))
    }
    func dot(_ x: Double, _ y: Double, _ r: Double, _ color: Int, _ alpha: Double = 1) {
        c.setFillColor(rgb(color, alpha))
        c.fillEllipse(in: CGRect(x: x-r, y: y-r, width: 2*r, height: 2*r))
    }
    func stroke(_ shape: CGPath, _ color: Int, _ width: Double = 1, _ alpha: Double = 1) {
        c.setStrokeColor(rgb(color, alpha)); c.setLineWidth(width); c.addPath(shape); c.strokePath()
    }
    func line(_ pts: [XY], _ color: Int, _ width: Double = 1, _ alpha: Double = 1) {
        c.setStrokeColor(rgb(color, alpha)); c.setLineWidth(width)
        c.addLines(between: pts.map(point)); c.strokePath()
    }
    func gradient(_ shape: CGPath, _ colors: [Int], horizontal: Bool = false) {
        let b = shape.boundingBoxOfPath
        let stops = colors.map { rgb($0) }
        let ramp = CGGradient(colorsSpace: space, colors: stops as CFArray, locations: nil)!
        layer {
            c.addPath(shape); c.clip()
            c.drawLinearGradient(ramp, start: b.origin,
                                 end: CGPoint(x: horizontal ? b.maxX : b.minX, y: horizontal ? b.minY : b.maxY),
                                 options: [])
        }
    }
    func glow(_ x: Double, _ y: Double, _ radius: Double, _ color: Int, _ alpha: Double, squash: Double = 1) {
        guard radius > 0, alpha > 0 else { return }
        let ramp = CGGradient(colorsSpace: space,
                              colors: [rgb(color, alpha), rgb(color, alpha*0.23), rgb(color, 0)] as CFArray,
                              locations: [0, 0.43, 1])!
        layer {
            c.translateBy(x: x, y: y); c.scaleBy(x: 1, y: squash)
            c.setBlendMode(.screen)
            c.drawRadialGradient(ramp, startCenter: .zero, startRadius: 0, endCenter: .zero, endRadius: radius, options: [])
        }
    }
    func star(_ x: Double, _ y: Double, _ r: Double) {
        guard r > 0.1 else { return }
        glow(x, y, r*1.7, 0xffbd61, 0.56)
        let d = r*0.08
        fill(polygon([(x,y-r),(x+d,y-d),(x+r*0.72,y),(x+d,y+d),(x,y+r),
                      (x-d,y+d),(x-r*0.72,y),(x-d,y-d)]), 0xffffee)
    }
    func lamp(_ x: Double, _ y: Double, _ r: Double, _ power: Double = 1) {
        dot(x, y, r*1.4, 0x452517)
        dot(x, y, r, 0x976130)
        glow(x, y, r*6, 0xff961f, 0.84*power)
        dot(x, y, r, ivory, power)
        dot(x, y, r*0.56, 0xfffff3, power)
    }
    func gild(_ path: CGPath) {
        layer {
            c.translateBy(x: 0, y: 3)
            stroke(path, night, 3)
            fill(path, 0x7b4022)
        }
        gradient(path, brass)
        stroke(path, ivory, 0.7)
    }
}
