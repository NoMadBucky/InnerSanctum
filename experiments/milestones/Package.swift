// swift-tools-version: 5.10
import PackageDescription
import Foundation

// The phone and server compile the same rules and wire types. Only the
// server needs SwiftNIO; the Xcode app uses URLSession.
let shared = ["Round.swift", "Match.swift", "CollectionDeck.swift", "events.json", "Collections"]
let app = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Milestones")
let appOnly = try FileManager.default.contentsOfDirectory(atPath: app.path)
    .filter { !shared.contains($0) }.map { "Milestones/\($0)" }
let package = Package(
    name: "MilestonesServer",
    platforms: [.macOS(.v14)],
    dependencies: [
        .package(url: "https://github.com/apple/swift-nio.git", from: "2.100.0")
    ],
    targets: [
        .executableTarget(
            name: "MilestonesServer",
            dependencies: [
                .product(name: "NIOCore", package: "swift-nio"),
                .product(name: "NIOPosix", package: "swift-nio"),
                .product(name: "NIOHTTP1", package: "swift-nio"),
                .product(name: "NIOWebSocket", package: "swift-nio")
            ],
            path: ".",
            exclude: appOnly + ["Design", "Milestones.xcodeproj", "README.md", "Support", "Tests", "Tools", "UITests"],
            sources: ["Server", "Milestones/Round.swift", "Milestones/Match.swift", "Milestones/CollectionDeck.swift"],
            resources: [.copy("Milestones/events.json"), .process("Milestones/Collections")]
        )
    ]
)
