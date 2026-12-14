import CoreGraphics
import Foundation

private let tickets = type("TICKETS", font: "AvenirNext-Bold", tracking: 18,
                           in: CGRect(x: 374, y: 387, width: 52, height: 8))
private let theatre = type("THEATRE", font: "AvenirNext-DemiBold", tracking: 67,
                           in: CGRect(x: 317, y: 291, width: 166, height: 13))

// Separate dies let the five letters strike in time with the piano.
private let dies = zip("BIJOU", [(208,74), (300,37), (349,63), (424,83), (519,78)]).map { letter, span in
    type(String(letter), font: "BodoniSvtyTwoITCTT-Bold", tracking: 0,
         in: CGRect(x: span.0, y: 202, width: span.1, height: 74))
}

extension Ink {
    func theatreFront(_ t: Double) {
        gradient(panel(106, 237, 588, 239), [0x48727a,0x152940,0x061525])
        for i in 0..<4 {
            let inset = Double(i)*42
            let top = 176-Double(i)*33
            let facade = panel(161+inset, top, 478-2*inset, 475-top)
            gradient(facade, [0x193749,0x346071,0x132839,0x356374,0x152b40], horizontal: true)
            gradient(panel(157+inset, top, 486-2*inset, 8), brass)
            box(161+inset, top+12, 478-2*inset, 2, 0x68929a)
            for x in [170+inset,630-inset] { box(x-1, top+9, 2, 462-top, gold, 0.69) }
        }
        for side in [-1.0,1.0] {
            for i in 0..<5 {
                let x = 400+side*(Double(i)*10+184)
                gradient(panel(x-3, 177, 7, 298), [0x84958c,0x264054,0x061628], horizontal: true)
            }
            let x = 400+side*266
            gradient(panel(x-23, 254, 46, 219), [0x091827,0x142539,0x071320])
            for dx in [-13.0,-6.5,0,6.5,13] {
                let h = 144-abs(dx)*2
                box(x+dx-1, 359-h/2, 2, h, 0xffcb71)
            }
            glow(x, 359, 37, 0xff943d, 0.59, squash: 2.8)
        }
        lobby()
        crown(t)
        marquee(t)
    }

    private func lobby() {
        gradient(panel(224,348,352,130), [0x180e19,0x7b3b28,0x2c1820])
        for side in [-1.0,1.0] {
            for i in 0..<3 {
                let x = 400 + side*(63+43*Double(i))
                let door = panel(x-20, 370, 40, 101)
                gradient(door, [0xe38642,0xffdc85,0xffb753,0x94482e])
                stroke(door, 0x36201c, 4)
                box(x-16, 376, 32, 16, 0xffe699)
                box(x-19, 393, 38, 3, 0x5e3926)
                for d in [-13.0,13] { box(x+d, 394, 1.3, 47, 0xa16431) }
                box(x-19, 442, 38, 28, 0x743620)
                stroke(panel(x-14,446,28,19,4), gold)
                for dx in [-6.0,0,6] { box(x+dx-0.8, 421, 1.6, 13, 0x472b20) }
                glow(x, 476, 40, 0xffac44, 0.72, squash: 0.34)
            }
        }
        gradient(panel(357,382,86,94,6), [0x471820,0xab2b26,0x501217], horizontal: true)
        stroke(panel(357,382,86,94,6), gold, 2)
        gradient(panel(364,397,72,43), [0xffcf69,0xfff9bb])
        dot(400, 415, 9, 0x61291e)
        fill(panel(389,401,22,11,3), 0x232031)
        box(387,409,26,3, 0x301921)
        box(390,407,20,1, gold)
        fill(polygon([(381,440),(387,426),(400,421),(413,426),(419,440)]), 0x4b2021)
        fill(polygon([(395,424),(405,424),(400,431)]), ivory)
        dot(400, 434, 1.2, gold)
        for dx in [-23.0,23] { box(400+dx, 397, 2, 42, 0x7c3a1d) }
        gradient(panel(353,438,94,6), brass)
        stroke(panel(363,448,74,22,6), gold)
        fill(tickets, ivory)
        glow(400, 380, 190, 0xff962f, 0.48, squash: 0.33)
    }

    private func crown(_ t: Double) {
        for side in [-1.0,1.0] {
            layer {
                c.translateBy(x: 400, y: 0)
                c.scaleBy(x: side, y: 1)
                for i in 0..<3 {
                    let y = 101+Double(i)*21, end = 78+Double(i)*44
                    let wing = polygon([(24,y),(end,y),(end-12,y+14),(18,y+14)])
                    gradient(wing, brass); stroke(wing, ivory, 1)
                }
                for i in 0..<6 {
                    let y = 80+Double(i)*13
                    let dx = Double(i)*8
                    line([(16,159),(27+dx,y)], night, 4)
                    line([(16,159),(27+dx,y)], gold, 1)
                }
            }
        }
        let gem = polygon([(400,43),(435,70),(413,156),(387,156),(365,70)])
        gradient(gem, [0xfff5c5,0xffbf50,0x945825])
        fill(polygon([(365,70),(400,86),(387,156)]), 0xae672c)
        fill(polygon([(435,70),(400,86),(413,156)]), 0xffdf8d)
        fill(polygon([(400,43),(400,86),(365,70)]), ivory)
        stroke(gem, 0x553b25, 5); stroke(gem, ivory, 1.7)
        line([(400,43),(400,154)], 0xffffda, 1.2)
        glow(400, 78, 73, 0xffb32c, 0.52)
        star(400, 43, 9+23*exp(-34*pow(t-ReelCue.lastChord,2)))
    }

    private func marquee(_ t: Double) {
        // The projecting canopy, with the three large downlights of the app icon.
        gradient(polygon([(135,322),(665,322),(604,364),(196,364)]), [0x090e1a,0x764020,0x140f19])
        for side in [-1.0,1.0] {
            for i in 0..<5 {
                let d = 25+Double(i)*43
                line([(400+d*side,358),(400+d*1.28*side,327)], gold, 1.5)
            }
        }
        gradient(panel(191,360,418,5), brass)
        for i in -12...12 { lamp(400+Double(i)*16, 355, 1.8) }
        for x in [258.0,400,542] { lamp(x, 341, 7.6) }

        let outline = panel(130,154,540,174,26)
        gradient(outline, brass); stroke(outline, 0x331c18, 4); stroke(outline, ivory, 1)
        fill(panel(135,159,530,164,24), 0x321c1a)
        let face = panel(149,173,502,136,19)
        gradient(face, [0x0d2032,0x174053,0x07182c])
        stroke(face, gold, 2)
        stroke(panel(154,178,492,126,17), 0xb9884b, 0.7)
        let charge = ease((t-ReelCue.chase)/0.9)
        for side in [-1.0,1.0] {
            for i in 0...20 {
                let x = 400+side*11.7*Double(i)
                let chase = ease((t-ReelCue.chase-Double(i)*0.037)/0.12)
                let pulse = (Double(i)+t*10).truncatingRemainder(dividingBy: 4)
                let energy = 0.18 + chase*(pulse < 1 ? 0.8 : 0.49)
                if side == 1 || i > 0 {
                    lamp(x, 166, 3.1, energy); lamp(x, 316, 3.1, energy)
                }
            }
            for i in 0..<10 { lamp(400+side*258, 187+Double(i)*12, 3, 0.22+0.75*charge) }
            for y in [174.0,308] { lamp(400+side*248, y, 3, 0.22+0.75*charge) }
            let edge = 400 + side*224
            star(edge, 240, 10+6*charge)
            for y in [215.0,265] { dot(edge, y, 2, gold) }
        }
        fill(panel(301,285,198,27,9), 0x0b1f31)
        stroke(panel(301,285,198,27,9), 0xb9884b, 0.9)
        fill(theatre, gold, 0.6+0.4*charge)
        for (i, die) in dies.enumerated() {
            let age = t-ReelCue.title-Double(i)*ReelCue.beat
            let b = die.boundingBoxOfPath
            gradient(die, [0x827353,0x4c4d44,0x81735e])
            stroke(die, 0xcca165, 0.8)
            if age > 0 {
                let light = ease(age/0.1)
                glow(b.midX, b.midY, 82, 0xf99f35, light*(0.27+0.48*exp(-age*6)))
                layer {
                    c.setAlpha(light)
                    gild(die)
                }
                star(b.midX, 201, 16*sin(.pi*min(1,age/0.35)))
            }
        }
        // Send a single specular reflection over the enamel and letters.
        let sheen = (t-ReelCue.title-1.64)/0.96
        if sheen > 0 && sheen < 1 {
            layer {
                c.addPath(face); c.clip()
                let x = 40 + 690*sheen
                for i in 0..<9 {
                    let w = 52-Double(i)*5
                    fill(polygon([(x-w,309),(x+w,309),(x+w+100,173),(x-w+100,173)]), ivory, 0.019)
                }
            }
        }
    }
}
