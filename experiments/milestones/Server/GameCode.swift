extension GameCode {
    // Short, familiar words that are easy to read out over a call.
    private static let vocabulary = """
        abbey ace acorn acre actor agate air alarm album aloe alpha amber angel ankle ant
        apple apron aqua arch arena arrow art ash aspen atlas attic azure bacon badge bag bagel bake
        ball band banjo barn basil bat bay beach bead beak beam bean bear bee beet bell belt bench
        berry bike birch bird bison blade bloom blue blush board boat bolt book boot booth bowl box
        braid brass brave bread brew brick brim brook broom brown brush bud bug bulb bun bunny burst
        bush cabin cable cake calm camel camp can canal candy canoe cap cape card cargo carry cart
        case cat catch cave cedar chain chair chalk charm chat cheer chess chick chime chin chip
        choir city clam clap class clay clear cliff climb cloak clock cloud clove club coach coal
        coast coat cocoa coin colt comet cook cool coral cork corn couch court cover crab craft
        crane cream creek crisp crop crow crown cub cube cup curl daisy dance dart dawn day deck
        deer den desk dew dial diary dice dish dock doll door dot dough dove draft draw dream dress
        drift drop drum duck dune dust eagle ear earth easel east echo edge egg elbow elk elm ember
        emu face fairy fall fan farm feast fence fern ferry field fig file film fin fire fish flag
        flame flap flash fleet float floor flute fly foam fog fork fort fox frame frog frost
        fruit fur gain game gate gear gem ghost gift glass globe glow goat gold golf good goose
        grain grand grant grape graph grass green grid grove guest guide gulf gum hall ham
        happy harp hat hawk hazel heart heat hedge hero hike hill hint hive home honey hoop hop horn
        horse hotel house husky ice igloo ink iris item ivory ivy jade jam jar jazz jet jewel joke
        joy juice jump kayak key king kite kiwi knot koala koi lake lamp land lane lap lark
        laugh lava leaf lemon lens lift light lily lime line link lion list loaf lock log loop lotus
        luck lunch lynx lyric magic mail main maker mango map maple march mark mask mast match maze
        meal medal melon metal mile milk mill mini mint mist moon moose moss motor mouse move mug
        music navy nest net night north note oak oat ocean oil olive open orbit order otter oven owl
        oxen page paint palm panda paper park pasta path paw peace peach peak pear pearl peel
        pen penny pet photo piano pick pie pilot pin pine pink pipe place plane plant plate play
        plum point polar pond pony pool poppy porch port post power print prize pulse quail queen
        quiet quilt radio rail rain ranch raven ray red reef rest rice ride ring rise
        river road robin rock roof rope rose round route ruby run safe sage sail salt sand scarf
        scene score scout sea seal seed shade shape shark sheep shell shine ship shirt shoe shop
        show sign silk sing skate ski skirt sky slate sled sleep slide smile smoke snack snow soap
        sock soil solar song sound soup south space spark speed spice spin spoon spot stand star
        steam steel step stone stop storm story stove straw sugar sun surf swan sweet swim swing
        table tail tea team tent text tide tiger toast tool top tower town toy track trail
        train tree trip trout truck tulip tune turn tusk twin unit vine walk wall watch water wave
        west wheel white wind wing wish wolf wood world wren yacht yard yarn year yoga zebra zip zoo
        """.split(whereSeparator: \.isWhitespace)

    static func random() -> String {
        var words: [Substring] = []
        while words.count < 3 {
            let word = vocabulary.randomElement()!
            if !words.contains(word) { words.append(word) }
        }
        return words.joined(separator: " ")
    }
}
