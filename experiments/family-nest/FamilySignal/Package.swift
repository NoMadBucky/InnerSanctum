// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "FamilySignal",
    platforms: [.iOS(.v18)],
    products: [.library(name: "FamilySignal", targets: ["FamilySignal"])],
    dependencies: [
        .package(url: "https://github.com/signalapp/libsignal", exact: "0.109.3"),
    ],
    targets: [
        .binaryTarget(
            name: "LibSignalFfi",
            url: "https://build-artifacts.signal.org/libraries/libsignal-client-ios-build-v0.109.3.xcframework.zip",
            checksum: "f2648331214dc57c44770f330f0f9065ccdb634a570059fc14ce514c6b668e19"
        ),
        .target(name: "FamilySignal", dependencies: [
            .product(name: "LibSignalClient", package: "libsignal"), "LibSignalFfi",
        ]),
    ]
)
