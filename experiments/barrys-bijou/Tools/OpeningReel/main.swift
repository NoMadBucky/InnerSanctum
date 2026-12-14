import CoreGraphics
import Foundation

// One continuous move: descend through the skyline, cross the tracks,
// then push in until the lit sign almost fills the gate.
private func expose(_ g: Ink, at t: Double) {
    let tilt = ease((t-ReelCue.tilt)/(ReelCue.street-ReelCue.tilt))
    let push = ease((t-ReelCue.chase)/(ReelCue.lastChord-ReelCue.chase))
    g.skyline(t, tilt, push)
    g.credit(t, tilt)
    g.layer {
        let scale = 0.93 + 0.07*tilt + 0.32*push
        g.c.translateBy(x: 400+118*(1-tilt), y: 244+594*(1-tilt)+70*push)
        g.c.scaleBy(x: scale, y: scale)
        g.c.translateBy(x: -400, y: -244)
        g.boulevard(t)
        g.theatreFront(t)
        g.streetcar(t)
        for side in [-1.0,1.0] { g.lampPost(400 + side*(337+push*105)) }
    }
    let vignette = CGGradient(colorsSpace: space, colors: [rgb(night,0),rgb(night,0.62)] as CFArray, locations: nil)!
    g.c.drawRadialGradient(vignette, startCenter: CGPoint(x: 400,y: 268), startRadius: 227,
                           endCenter: CGPoint(x: 400,y: 268), endRadius: 534, options: [.drawsAfterEndLocation])
    // Close the iris on the J; leave six dark frames for the change to the lobby.
    let radius = 515*(1-ease((t-ReelCue.lastChord-0.32)/0.56))
    if radius < 515 {
        g.c.addRect(gate)
        g.c.addEllipse(in: CGRect(x: 387-radius, y: 307-radius, width: radius*2, height: radius*2))
        g.c.setFillColor(rgb(night)); g.c.fillPath(using: .evenOdd)
    }
    if t < 0.32 { g.box(0,0,800,600,night,1-ease(t/0.32)) }
}

@main enum MakePrint {
    static let width = 1440, height = 1080, fps = 48

    static func main() throws {
        if CommandLine.arguments.count == 2 {
            try renderPiano(to: URL(fileURLWithPath: CommandLine.arguments[1]))
            return
        }
        var pixels = Data(count: width*height*4)
        for frame in 0..<Int(ReelCue.end*Double(fps)) {
            autoreleasepool {
                pixels.withUnsafeMutableBytes { bytes in
                    let ctx = CGContext(data: bytes.baseAddress, width: width, height: height, bitsPerComponent: 8,
                                        bytesPerRow: width*4, space: space,
                                        bitmapInfo: CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.noneSkipFirst.rawValue)!
                    ctx.translateBy(x: 0, y: CGFloat(height))
                    ctx.scaleBy(x: CGFloat(width)/gate.width, y: -CGFloat(height)/gate.height)
                    ctx.setLineJoin(.round)
                    expose(Ink(c: ctx), at: Double(frame)/Double(fps))
                }
            }
            try FileHandle.standardOutput.write(contentsOf: pixels)
        }
    }
}
