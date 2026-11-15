// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "PutterLabKit",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [
        .library(name: "PutterLabKit", targets: ["PutterLabKit"]),
    ],
    targets: [
        .target(name: "PutterLabKit", path: "Sources/PutterLabKit", resources: [.process("PrivacyInfo.xcprivacy")]),
        .testTarget(
            name: "PutterLabKitTests",
            dependencies: ["PutterLabKit"],
            path: "Tests/PutterLabKitTests",
            resources: [.copy("Golden")]
        ),
    ]
)
