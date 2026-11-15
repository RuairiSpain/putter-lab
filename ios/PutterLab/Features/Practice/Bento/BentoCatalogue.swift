import PutterLabKit

/// Every tile the person can put on the grid, with its out-of-the-box size, and which sizes it can take.
enum BentoCatalogue {
    static let all: [BentoDefault] = [
        BentoDefault("stroke", .feature, favourite: true),
        BentoDefault("roll", .large, favourite: true),
        BentoDefault("tempo", .large, favourite: true),
        BentoDefault("face", .large, favourite: true),
        BentoDefault("inrange", .large),
        BentoDefault("last12", .wide),
        BentoDefault("path", .small),
        BentoDefault("ftp", .small),
        BentoDefault("attack", .small),
        BentoDefault("height", .small),
        BentoDefault("arc", .wide),
        BentoDefault("closure", .wide),
        BentoDefault("tempoband", .wide),
        BentoDefault("faceturn", .hero),
        BentoDefault("facecurve", .hero),
        BentoDefault("total", .wide, hidden: true),
        BentoDefault("smooth", .wide, hidden: true),
        BentoDefault("peak", .small, hidden: true),
        BentoDefault("backswing", .wide, hidden: true),
        BentoDefault("follow", .wide, hidden: true),
        BentoDefault("headchange", .wide, hidden: true),
    ]

    static let titles: [String: String] = [
        "stroke": "Stroke views", "roll": "Roll on flat", "tempo": "Tempo", "face": "Face to target", "inrange": "In range and consistency",
        "last12": "Last 12 swings", "path": "Path", "ftp": "Face to path", "attack": "Attack angle", "height": "Head height",
        "arc": "Arc", "closure": "Face rotation", "tempoband": "Tempo band", "faceturn": "Face at start, impact and end",
        "facecurve": "Face angle through the swing", "total": "Total rotation", "smooth": "Face turn", "peak": "Follow-through height",
        "backswing": "Backswing", "follow": "Follow-through", "headchange": "Head height change",
    ]

    /// The sizes a tile can take. A tile that needs room for a picture is not offered the small sizes.
    static func sizes(for id: String) -> [TileSize] {
        switch id {
        case "stroke": [.hero, .feature]
        case "faceturn": [.wide, .large, .hero]
        case "facecurve": [.large, .hero]
        case "last12", "tempoband": [.wide, .large, .hero]
        case "inrange": [.small, .wide, .large]
        default: [.small, .wide, .large, .hero]
        }
    }

    static func title(_ id: String) -> String { titles[id] ?? id }
}
