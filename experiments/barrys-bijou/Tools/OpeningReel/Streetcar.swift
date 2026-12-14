import CoreGraphics
import Foundation

private let route = type("CITY LINE", font: "Copperplate-Bold", tracking: 12,
                         in: CGRect(x: 277, y: 481, width: 146, height: 17))
private let fleet = type("27", font: "Didot-Bold", tracking: 5, in: CGRect(x: 584, y: 481, width: 24, height: 15))

extension Ink {
    func streetcar(_ t: Double) {
        let x = 50 + (t-ReelCue.street)*464
        guard x < 900 && x > -800 else { return }
        layer {
            c.translateBy(x: x, y: 0.72*sin(x/34))
            glow(340, 555, 346, 0xdb3930, 0.58, squash: 0.19)
            box(48, 510, 604, 24, 0x080e17)
            for axle in [85.0,149,551,615] {
                dot(axle, 528, 23, 0x081323)
                dot(axle, 528, 16, 0x36414a)
                for i in 0..<4 {
                    let a = x/23 + Double(i)*Double.pi/4
                    let dx = 15*cos(a), dy = 15*sin(a)
                    line([(axle-dx,528-dy),(axle+dx,528+dy)], night, 4.2)
                }
                dot(axle, 528, 6, 0xb0703c)
            }
            line([(310,340),(174,282),(306,239)], 0x06131d, 5)
            line([(273,238),(337,238)], 0x12252e, 5)
            gradient(panel(80,304,540,48,17), [0x162636,0x703d25,0x081524])
            for i in 0..<24 { box(94+Double(i)*21.6, 311, 15, 11, gold, 0.73) }
            let body = panel(8,329,684,192,20)
            gradient(body, [0x541824,0xb73726,0x80201e,0xc43a20,0x641626])
            stroke(body, night, 5)
            gradient(panel(0,322,700,28,13), [0x5a6265,0x122635,0x040f1b])
            gradient(panel(10,346,680,7), brass)
            gradient(panel(14,354,672,111), [0x964528,0x361b20])
            for i in 0..<12 {
                let wx = 20.0 + Double(i)*55.5
                let window = panel(wx,360,49,90,7)
                gradient(window, [0xc9612b,0xffe698,0xe8943e])
                stroke(window, 0x39171b, 2.5)
                layer {
                    c.addPath(window); c.clip()
                    let bob = sin(Double(i)+t*4)*1.5
                    if i != 2 && i != 8 {
                        let head = 411.0 + Double(i%3)*4 + bob
                        dot(wx+25, head, 11.7, 0x422324)
                        dot(wx+35, head+2, 3.2, 0x422324)
                        dot(wx+22, head+35, 25, 0x241e2a)
                        if i.isMultiple(of: 2) {
                            box(wx+6, head-8, 36, 4, 0x211925)
                            box(wx+14, head-17, 21, 11, 0x211925)
                        } else {
                            dot(wx+17, head-4, 11, 0x291a24)
                        }
                    }
                    box(wx, 382, 49, 4, 0x773824)
                    let dx = wx+14+10*sin(t*4+Double(i))
                    fill(polygon([(dx,360),(dx+13,360),(dx-15,450),(dx-28,450)]), ivory, 0.15)
                }
            }
            for y in [456.0,514] { gradient(panel(12,y,676,6), brass) }
            for side in [-1.0,1.0] {
                for i in 0..<3 {
                    let d = Double(i)*9
                    line([(350+side*114,479+d),(350+side*(294-d*3),479+d)], gold, 1.6)
                }
            }
            fill(panel(244,471,212,37,10), night)
            stroke(panel(244,471,212,37,10), gold, 2)
            fill(panel(573,474,46,29,9), 0x641626)
            stroke(panel(573,474,46,29,9), gold)
            fill(route, ivory); fill(fleet, ivory)
            lamp(677,487,10); glow(704,487,112, 0xffba43, 0.58, squash: 0.32)
            dot(23,487,6, 0xff5223)
        }
    }
}
