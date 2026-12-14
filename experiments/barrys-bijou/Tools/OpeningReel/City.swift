import CoreGraphics
import Foundation

private let studio = type("BLONIEN", font: "Didot-Bold", tracking: 10, in: CGRect(x: 166, y: 184, width: 468, height: 75))
private let productions = type("PRODUCTIONS", font: "AvenirNext-Medium", tracking: 42,
                               in: CGRect(x: 247, y: 288, width: 306, height: 18))
private let presents = type("presents", font: "BodoniSvtyTwoITCTT-BookIta", tracking: 3,
                            in: CGRect(x: 339, y: 334, width: 122, height: 34))

extension Ink {
    func credit(_ t: Double, _ tilt: Double) {
        guard t < ReelCue.tilt + 0.62 else { return }
        layer {
            c.translateBy(x: 400, y: 246 - 188*tilt)
            let zoom = 0.92 + 0.044*t
            c.scaleBy(x: zoom, y: zoom)
            c.translateBy(x: -400, y: -246)
            c.setAlpha(1-ease((t-ReelCue.tilt)/0.56))
            let reach = 202*ease(t/0.8)
            for side in [-1.0,1.0] {
                let x = 400+side*reach
                line([(400,140),(x,140)], gold, 1.2)
                line([(400,145),(400+0.78*side*reach,145)], gold, 0.6)
                star(x, 140, 10*ease(t/0.4))
                if t > 0.53 {
                    let length = side*105*ease((t-0.53)/0.55)
                    let edge = 400+side*173
                    line([(edge,297),(edge+length,297)], gold, 1.4)
                    line([(edge,302),(edge+length*0.7,302)], gold, 0.8)
                }
            }
            star(400, 140, 33 + 16*sin(min(1, t/0.72) * .pi))
            layer {
                c.setAlpha(ease((t-0.09)/0.5)*(1-ease((t-ReelCue.tilt)/0.56)))
                c.translateBy(x: 0, y: 12*(1-ease(t/0.64)))
                gild(studio)
            }
            fill(productions, ivory, ease((t-0.46)/0.4))
            fill(presents, gold, ease((t-0.83)/0.34))
        }
    }

    func skyline(_ t: Double, _ tilt: Double, _ push: Double) {
        gradient(CGPath(rect: gate, transform: nil), [0x030b1c, 0x102d47, 0x24707b, 0xdf8963])
        glow(390, 504 - 185*tilt, 540, 0x48c7ce, 0.29, squash: 0.72)
        for i in 0..<154 {
            let x = Double((i*383 + i*i*3) % 801) - 12*tilt
            let y = Double((i*229 + i*i*17) % 472) - 93*tilt
            let flicker = 0.57 + 0.26*sin(3*t + Double(i))
            if i % 17 == 2 { star(x, y, 5.5*flicker) }
            else { dot(x, y, 0.53+Double(i%4)*0.16, 0xc7f5ff, flicker) }
        }
        // Broad, feathered carbon-arc beams are behind the architecture.
        for side in [-1.0,1.0] {
            let x = 400+side*(255-88*tilt)
            let y = 558-244*tilt
            let aim = 400 + side*(155 + 416*cos(t*1.08 + side*0.24))
            for i in 0..<11 {
                let w = 86-Double(i)*5.4
                fill(polygon([(x-2,y),(aim-w,-50),(aim+w,-50),(x+2,y)]), 0xa8edec, 0.022)
            }
        }
        for row in 0..<2 {
            let w = row == 0 ? 41.0 : 62.0
            for i in 0..<24 {
                let x = Double(i-1)*w - (row == 0 ? 18 : 52)*tilt
                let top = 373 + Double((i*71+row*21)%96) + Double(row)*52 - (202+Double(row)*42)*tilt
                tower(x, top, w-1, far: row == 0, seed: i+row)
            }
        }
        for side in [-1.0,1.0] {
            let x = 400 + side*(309+push*48) + (1-tilt)*23
            let top = 246 - 174*tilt + 34*side
            tower(x-47, top+97, 94, far: false, seed: 12)
            for tier in 0..<3 {
                let inset = Double(tier)*10
                let y = top + 73 - Double(tier)*23
                let face = panel(x-36+inset, y, 72-2*inset, 104)
                gradient(face, [0x07192c, 0x174357, 0x0a2033], horizontal: true)
                line([(x-36+inset,y),(x+36-inset,y)], 0x97c0b1, 1)
                for col in -1...1 {
                    let dx = Double(col)*(24-inset)
                    box(x+dx-1, y+5, 2, 84, 0xf8bf66, 0.64)
                }
            }
            fill(polygon([(x-14,top+27),(x,top-4),(x+14,top+27)]), 0x437989)
            line([(x,top-28),(x,top+22)], gold, 1)
            star(x, top-28, 4+2*sin(t*2+side))
        }
    }

    private func tower(_ x: Double, _ y: Double, _ width: Double, far: Bool, seed: Int) {
        guard x < 800 && x+width > 0 else { return }
        let color = far ? 0x1b4356 : 0x0a2035
        box(x+width*0.16, y-8, width*0.62, 10, color)
        box(x, y, width, 610-y, color)
        box(x, y, width*0.27, 610-y, 0x091628, 0.4)
        box(x, y, width, 1.7, 0x72a39d, 0.53)
        for row in 0..<22 {
            let wy = y+10+Double(row)*15
            if wy > 600 { break }
            for col in 0..<5 where (row*row + seed*row + col*7 + seed*col) % 13 < 4 {
                box(x+width*(0.08+Double(col)*0.18), wy, width*0.08, 6,
                    col.isMultiple(of: 3) ? 0x9fdae1 : 0xffc977, far ? 0.36 : 0.77)
            }
        }
    }

    func boulevard(_ t: Double) {
        gradient(panel(-100, 475, 1000, 76), [0x244457, 0x112431])
        for i in -6...6 {
            let dx = Double(i)*88
            line([(400+dx*0.82,475),(400+dx,519)], 0x0a1d28, 1.4)
        }
        gradient(panel(-100, 518, 1000, 126), [0x899484, 0x182935, 0x071323])
        box(-100, 520, 1000, 4, night)
        // Broken vertical trails of lobby light on wet paving stones.
        for i in 0..<220 {
            let x = 100 + Double((i*163)%603)
            let y = 478 + Double((i*41)%126)
            let d = 0.5 + 0.5*sin(x*0.082+0.18*t)
            box(x, y, 3+Double(i%19), 0.7+Double(i%3)*0.4, gold, d*0.42)
        }
        for y in [550.0,577] {
            box(-100, y, 1000, 5, night); box(-100, y, 1000, 1.8, 0xa19e84)
        }
    }

    func lampPost(_ x: Double) {
        gradient(panel(x-6, 275, 12, 239), [0x071323,0xb18348,0x192736,0x040c18], horizontal: true)
        for (w,y,h) in [(13.0,473.0,44.0),(18,504,14),(21,511,9),(13,276,24)] {
            gradient(panel(x-w, y, 2*w, h, 3), [0x101f29,0x916534,0x13263a,0x030e19], horizontal: true)
            box(x-w, y, 2*w, 2, gold)
        }
        for dx in [-24.0,24,0] {
            let y = dx == 0 ? 217.0 : 252.0
            line([(x,284),(x+dx,268),(x+dx,y)], 0x111925, 5)
            lamp(x+dx, y, dx == 0 ? 17 : 12)
            box(x+dx-9, y+12, 18, 4, 0x483224)
        }
        glow(x, 520, 67, gold, 0.48, squash: 0.15)
    }
}
