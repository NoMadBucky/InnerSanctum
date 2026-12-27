// swift-tools-version: 6.2
import PackageDescription

// The Xcode target compiles these files directly. The package runs the same rules
// and on-device services on a Mac without a simulator or signing credentials.
let package = Package(
    name: "OthersRules",
    platforms: [.iOS(.v26), .macOS(.v26)],
    targets: [
        .target(name: "OthersRules", path: "TheOthers/Rules"),
        .target(name: "OthersSpeech", path: "TheOthers/Speech"),
        .testTarget(name: "OthersRulesTests", dependencies: ["OthersRules", "OthersSpeech"], path: "RulesTests")
    ]
)
