// swift-tools-version: 6.2
import PackageDescription

// The Xcode target compiles these files directly. The package runs the same rules
// and model boundary on a Mac without a simulator or signing credentials.
let package = Package(
    name: "OthersRules",
    platforms: [.iOS(.v26), .macOS(.v26)],
    targets: [
        .target(name: "OthersRules", path: "TheOthers/Rules"),
        .testTarget(name: "OthersRulesTests", dependencies: ["OthersRules"], path: "RulesTests")
    ]
)
