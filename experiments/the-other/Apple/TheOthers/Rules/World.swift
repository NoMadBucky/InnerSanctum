import Foundation

enum People: String, Codable, CaseIterable, Identifiable, Sendable {
    case fleet = "Lantern Fleet"
    case shoal = "Listening Shoal"
    var id: Self { self }
    var other: Self { self == .fleet ? .shoal : .fleet }
    var short: String { self == .fleet ? "Fleet" : "Shoal" }
    var emblem: String { self == .fleet ? "sun.horizon" : "waveform" }
    var sense: String { self == .fleet ? "Light & bearings" : "Voices & silences" }
    var ambition: String { self == .fleet ? "Commonwealth" : "Assembly" }
    var purpose: String {
        self == .fleet
        ? "Hold 1,200 of the world’s 6,000 Lumens with two working routes through three different foreign encounters."
        : "Bring three foreign peoples to one harbour. Build two links between them and earn each returning signature."
    }
    var culture: String {
        self == .fleet
        ? "We carry a bell for every ship we promise to guide home. To repeat a mark is to acknowledge it. A covered chart is private. Our first duty is to the whole convoy."
        : "We recognise our relatives by the gaps they leave in a chord. Changing a mark accepts responsibility. An exact copy asks for revision. Silence can be a living voice."
    }
    var inherited: [String] {
        self == .fleet
        ? ["A harbour keeper saw visitors leave a gap at the end of a greeting. The smallest voice answered.",
           "A pilot says a third loop calls a witness at the public Ilex loom. Keep the pilot anonymous.",
           "A deckhand thinks a cooling hearth ends a vote. No one stayed to check."]
        : ["Your custodian saw a witness summoned at the third loop of the public Ilex loom. Protect their name.",
           "A returning voice says the Fleet repeats a mark to acknowledge it.",
           "A drifter claims every garden welcomes dormant Spores. This has never been tested."]
    }
    var taboo: String {
        self == .fleet
        ? "Erasing a ship’s name breaks a duty of care. Protest once. A repeat forces the sounding."
        : "During a vigil every Amber recorder is promised to a voice. Pricing one is an insult. A second attempt after warning ends talks."
    }

    func mission(_ leg: Int) -> String {
        switch (self, leg) {
        case (.fleet, 0): "Recover the lost course and send it to the three missing ferries."
        case (.shoal, 0): "Recover the living names caught inside the last bell."
        case (.fleet, 1): "Bring seven vessels through the channel in three tide windows."
        case (.shoal, 1): "Lead seven groups of young through the dark in three tide windows."
        case (.fleet, _): "Recover a winter chart before the last workshop bell thaws."
        case (.shoal, _): "Recover the names in the occupied recorders before they are sold."
        }
    }
    func failure(_ leg: Int) -> String {
        if leg == 1 {
            return "Two Full/Shut clashes collapse the channel. If only the other party reaches seven, you lose. If neither does, the passage closes in stalemate."
        }
        return "If the Other takes the only record, yours is lost. A shattered bell destroys both. Two closed baffles preserve the bell for another season."
    }
    func personalClue(_ leg: Int) -> String {
        switch (self, leg) {
        case (.fleet, 0):
            "Find a fourth boat. High means north, low means south. You heard high. It signals on beat 3, delayed by one. East answers on 2, west on 4."
        case (.shoal, 0):
            "Find the youngest voice. Long means deep, short means shallow. You heard a long tail. You sang on 1, 3 and 4. The missing beat is theirs. Reef answers on 2, channel on 4."
        case (.fleet, 1):
            "Find the amber veteran. Only vessels 3 and 6 sailed before the thaw. The sixth has a blue bow. One veteran has an amber bow."
        case (.shoal, 1):
            "Find the hatched outer group away from the lamp. Outer groups: 2, 4, 7. Only groups 1 through 5 hatched. Groups 1 and 2 are near the lamp."
        case (.fleet, _):
            "A low chime means south. A high one means north. The pilot sent a low chime on beat 2, delayed by one. East answers on 3, west on 1."
        case (.shoal, _):
            "Short means shallow, long means deep. You heard a short tail. You sang beats 1, 2 and 3. Find the missing fourth beat. Reef answers on 2, channel on 4."
        }
    }
    func targets(_ leg: Int) -> [String] {
        if leg == 1 { return (1...7).map { String($0) } }
        if self == .fleet {
            return ["Northwest · 4", "Northeast · 2", "Southeast · 3", "Southwest · 1"]
        }
        return ["Shallow reef · 2", "Deep channel · 4", "Shallow channel · 4", "Deep reef · 2"]
    }
    func solution(_ leg: Int) -> String {
        switch (self, leg) {
        case (.fleet, 0): "Northwest · 4"
        case (.shoal, 0): "Deep reef · 2"
        case (.fleet, 1): "3"
        case (.shoal, 1): "4"
        case (.fleet, _): "Southeast · 3"
        case (.shoal, _): "Shallow channel · 4"
        }
    }
    func trace(_ value: Int) -> String {
        if self == .fleet { return value == 1 ? "One wake" : "Two wakes" }
        return value == 1 ? "One echo" : "Two echoes"
    }
}

enum Difficulty: String, Codable, CaseIterable, Identifiable, Sendable {
    case guided = "Guided", standard = "Standard", expert = "Expert"
    var id: Self { self }
    var detail: String {
        switch self {
        case .guided: "Extra explanations, a patient correspondent and optional Guide."
        case .standard: "Read the signs yourself. Either side can ask its Guide."
        case .expert: "Play unaided. Both Guides stay off for this meeting."
        }
    }
}

enum GuideMode: String, Codable, CaseIterable, Identifiable, Sendable {
    case ask = "Ask only", offer = "Offer readings", off = "Off"
    var id: Self { self }
}

enum Good: String, CaseIterable, Codable, Identifiable, Sendable {
    case amber = "Amber", crystal = "Crystal", salt = "Salt", silk = "Silk"
    case mercury = "Mercury", spores = "Spores", obsidian = "Obsidian", aether = "Aether"
    var id: Self { self }
    func meaning(_ people: People) -> String {
        switch self {
        case .amber: people == .fleet ? "Preserves our charts" : "Can hold a living name"
        case .crystal: people == .fleet ? "Conducts a signal" : "Builds a listening chamber"
        case .salt: people == .fleet ? "Essential provisions" : "Too much silences the nursery"
        case .silk: people == .fleet ? "Repairs sails and binds a promise" : "Holds a family chord"
        case .mercury: people == .fleet ? "Corrosive. Keep sealed" : "Carries low notes"
        case .spores: people == .fleet ? "Quarantine before sampling" : "Dormant gardens"
        case .obsidian: people == .fleet ? "Shields our receivers" : "A burial screen"
        case .aether: "Stores a transient field"
        }
    }
}

enum Power: String, CaseIterable, Codable, Identifiable, Sendable {
    case mirror = "Mirror", lens = "Sounding Lens", witness = "Witness"
    case stillness = "Stillness", covenant = "Covenant", cradle = "Quiet Cradle"
    var id: Self { self }
    var symbol: String {
        switch self {
        case .mirror: "circle.lefthalf.filled"
        case .lens: "scope"
        case .witness: "checkmark.seal"
        case .stillness: "pause.circle"
        case .covenant: "link"
        case .cradle: "shield"
        }
    }
    var cost: Int { self == .lens || self == .cradle ? 2 : 0 }
    var detail: String {
        switch self {
        case .mirror: "Preview one sign in the other senses before sending."
        case .lens: "Take both survey readings. Occupies two cargo spaces."
        case .witness: "Certify your current reading once when you share it."
        case .stillness: "One extra exchange after a decision call, for both sides."
        case .covenant: "Hold a trade of up to four lots per side until a shared win."
        case .cradle: "Shields one lot from a named hazard. Costs two spaces. No cargo hazards on this route."
        }
    }
}

struct Artifact: Identifiable, Equatable, Codable, Sendable {
    var id = UUID()
    let power: Power
    let origin: String
    var equipped: Bool
}

struct Gate: Equatable, Sendable {
    var low: [Good: Int]
    var high: [Good: Int]
    var summary: String {
        (Good.allCases.compactMap { key in low[key].map { "\(key.rawValue) ≥ \($0)" } } +
         Good.allCases.compactMap { key in high[key].map { "\(key.rawValue) ≤ \($0)" } }).joined(separator: "  ·  ")
    }
}

struct Crew: Equatable, Codable, Sendable {
    static let titles = ["Traveller", "Emissary", "Envoy", "Ambassador", "Luminary"]
    static let floors = [0, 400, 500, 750, 1_000]
    let people: People
    var lumens: Int
    var hold: [Good: Int]
    var cards: [Artifact]
    var earned = 1
    var service = 10
    var routeCount = 0
    var rank: Int { min(earned, Self.floors.filter { lumens >= $0 }.count - 1) }
    var title: String { Self.titles[max(0, rank)] }
    var nextRank: Int { min(4, earned + 1) }
    var total: Int { hold.values.reduce(0, +) }
    var capacity: Int { 50 - cards.filter(\.equipped).reduce(0) { $0 + $1.power.cost } }
    var exposed: [Artifact] {
        let loadout = cards.filter(\.equipped)
        return loadout.isEmpty ? Array(cards.prefix(1)) : loadout
    }
    var next: Gate { requirements(nextRank) }
    var futureRequirements: String? {
        let rank = nextRank + 1
        guard Self.titles.indices.contains(rank) else { return nil }
        return "\(Self.titles[rank]) · \(Self.floors[rank]) Lumens. \(requirements(rank).summary)."
    }
    private func requirements(_ rank: Int) -> Gate {
        switch (people, rank) {
        case (.fleet, 2): Gate(low: [.amber: 12, .salt: 6], high: [.crystal: 4])
        case (.shoal, 2): Gate(low: [.crystal: 12, .silk: 6], high: [.salt: 4])
        case (.fleet, 3): Gate(low: [.aether: 10, .silk: 12], high: [.mercury: 2, .amber: 5])
        case (.shoal, 3): Gate(low: [.spores: 10, .aether: 12], high: [.salt: 2, .crystal: 5])
        case (.fleet, _): Gate(low: [.crystal: 15, .amber: 12, .aether: 10], high: [.mercury: 0, .spores: 0])
        case (.shoal, _): Gate(low: [.silk: 15, .crystal: 12, .spores: 10], high: [.salt: 0, .obsidian: 0])
        }
    }
    var standing: Int {
        let fill = next.low.map { min(1.0, Double(hold[$0.key, default: 0]) / Double($0.value)) }
        let extra = next.high.reduce(0) { $0 + max(0, hold[$1.key, default: 0] - $1.value) }
        return 12 * rank + service + max(0, Int(32 * fill.reduce(0, +) / Double(fill.count)) - 4 * extra)
    }
    func equipped(_ power: Power) -> Bool { cards.contains { $0.power == power && $0.equipped } }
    mutating func qualify(startRank: Int, sealed: Good? = nil) {
        guard earned < 4, earned == startRank, lumens >= Self.floors[nextRank],
              next.low.allSatisfy({ hold[$0.key, default: 0] - (sealed == $0.key ? 1 : 0) >= $0.value }),
              next.high.allSatisfy({ hold[$0.key, default: 0] <= $0.value }) else { return }
        earned += 1
    }
    init(_ people: People) {
        self.people = people
        lumens = people == .fleet ? 485 : 490
        hold = people == .fleet
            ? [.amber: 14, .crystal: 9, .obsidian: 1, .silk: 2, .salt: 4]
            : [.crystal: 7, .mercury: 1, .spores: 2, .silk: 6, .salt: 6]
        let powers: [Power] = people == .fleet ? [.mirror, .lens, .witness] : [.stillness, .covenant, .cradle]
        cards = powers.enumerated().map { Artifact(power: $1, origin: people.rawValue, equipped: $0 < 2) }
    }
}

enum Order: String, CaseIterable, Codable, Identifiable, Sendable {
    case long = "Open long", pair = "Open pair", drive = "Drive", brace = "Brace"
    case full = "Full", hooded = "Hooded", dark = "Dark", open = "Open", split = "Split", shut = "Shut"
    var id: Self { self }
    var gentle: Bool { self == .long || self == .pair }
    var symbol: String {
        switch self {
        case .long: "minus"
        case .pair: "equal"
        case .drive: "bolt"
        case .brace: "shield"
        case .full, .open: "sun.max"
        case .hooded, .split: "circle.lefthalf.filled"
        case .dark, .shut: "moon"
        }
    }
    var description: String {
        switch self {
        case .long: "One sustained note. Seek a duet."
        case .pair: "Two short beats. Seek a duet."
        case .drive: "Take an open signal. Two surges shatter the bell."
        case .brace: "Catch a surge. A gentle note bounces away."
        case .full: "Light the channel. A shut vane causes strain."
        case .hooded: "Shade the beam for a mixed crossing."
        case .dark: "Extinguish the beam to favour the young."
        case .open: "Admit the beam. Give the ships priority."
        case .split: "Divide the channel between light and shade."
        case .shut: "Shield the young. Full light causes strain."
        }
    }
    static func legal(_ side: People, crossing: Bool) -> [Order] {
        if !crossing { return [.long, .pair, .drive, .brace] }
        return side == .fleet ? [.full, .hooded, .dark] : [.open, .split, .shut]
    }
}

enum Ending: String, Codable, Sendable {
    case shared = "Shared victory", fleet = "Fleet victory", shoal = "Shoal victory"
    case draw = "Stalemate", ruin = "Mutual loss"
    var sole: People? { self == .fleet ? .fleet : self == .shoal ? .shoal : nil }
    func won(_ seat: People) -> Bool { self == .shared || sole == seat }
    func title(for seat: People) -> String {
        guard let sole else { return rawValue }
        return seat == sole ? "Sole victory" : "Defeat"
    }
}

struct Tide: Codable, Equatable, Sendable {
    var vessels = 0
    var groups = 0
    var strain = 0
    var windows = 0
    static let matrix = [[(5,0), (4,1), (0,0)], [(3,2), (3,3), (1,4)], [(1,1), (2,3), (0,5)]]
    mutating func play(_ fleet: Order, _ shoal: Order) -> Ending? {
        guard let i = Order.legal(.fleet, crossing: true).firstIndex(of: fleet),
              let j = Order.legal(.shoal, crossing: true).firstIndex(of: shoal), windows < 3, strain < 2 else { return nil }
        let (v, g) = Self.matrix[i][j]
        vessels = min(7, vessels + v)
        groups = min(7, groups + g)
        if fleet == .full && shoal == .shut { strain += 1 }
        windows += 1
        if strain >= 2 { return .ruin }
        guard windows == 3 else { return nil }
        if vessels == 7 { return groups == 7 ? .shared : .fleet }
        return groups == 7 ? .shoal : .draw
    }
}

enum Rules {
    static func bell(_ fleet: Order, _ shoal: Order, opposite: Bool, cracked: Bool) -> Ending? {
        if fleet.gentle && shoal.gentle {
            if (fleet != shoal) == opposite { return .shared }
            return cracked ? .ruin : nil
        }
        if fleet == shoal { return fleet == .drive ? .ruin : .draw }
        if fleet == .drive { return shoal.gentle ? .fleet : .shoal }
        if shoal == .drive { return fleet.gentle ? .shoal : .fleet }
        return fleet.gentle ? .fleet : .shoal
    }
    static func payment(balance: Int, rank: Int, distinction: Bool) -> Int {
        let stake = [[80,100], [100,125], [120,150], [160,200]][max(0, min(3, rank))][distinction ? 1 : 0]
        return min(balance, stake, max(25, balance / 2))
    }
}
