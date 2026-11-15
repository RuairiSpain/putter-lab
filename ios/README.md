# Putter Lab for iPhone and iPad

A native SwiftUI port of the Putter Lab web prototype. It reads a WitMotion BLE putter sensor and the phone's own motion sensors.

**Status: the code has not been compiled.** It was written without a Swift compiler. Expect a handful of small compile errors on the first build. Fix them in order. They are usually a missing label or a type mismatch.

## What you need

- A Mac with Xcode 16 or later (Xcode 26 gives the Liquid Glass look on iOS 26).
- An iPhone or iPad on iOS 17 or later. Bluetooth and motion do not work in the Simulator, so use a real device.
- A free Apple ID. **No paid Apple Developer Program membership is needed to run on your own devices.**

## Apple Developer licence

| Goal | Needed |
| --- | --- |
| Run on your own iPhone or iPad from Xcode | Free Apple ID ("Personal Team") |
| Share by TestFlight or the App Store | Paid membership, about £79 or $99 a year |

Limits of the free account: the app stops opening after 7 days and must be installed again from Xcode. You can have about 3 free apps installed at once. There is no TestFlight and no App Store.

## Build and run

1. Install Xcode from the App Store. Open it once and accept the licence.
2. Install XcodeGen: `brew install xcodegen`.
3. In this folder run: `xcodegen generate`. It creates `PutterLab.xcodeproj`.
4. Open `PutterLab.xcodeproj`.
5. Select the **PutterLab** target, then **Signing & Capabilities**. Tick *Automatically manage signing*. Choose your Apple ID under **Team** (add it in Xcode > Settings > Accounts first). Change the bundle identifier `com.example.PutterLab` to something unique, such as `com.yourname.PutterLab`.
6. On the device: Settings > Privacy & Security > **Developer Mode** > on. The device restarts.
7. Connect the device by cable and trust the computer. Choose it as the run destination. Press Run (Cmd+R).
8. First launch only: on the device, Settings > General > VPN & Device Management > your Apple ID > **Trust**.

Without XcodeGen: in Xcode choose File > New > Project > iOS App (SwiftUI). Delete the template files. Drag in the `PutterLab` folder. Add the local package `Packages/PutterLabKit` with File > Add Package Dependencies > Add Local. Add the Info.plist keys from `project.yml` (at least `NSBluetoothAlwaysUsageDescription`), and add `PutterLab/Resources/PrivacyInfo.xcprivacy` to the target.

## Tests

- Package tests: `cd Packages/PutterLabKit && swift test`, or Cmd+U in Xcode.
- `Golden/golden.json` holds numbers produced by the web code. The Swift tracker, ladder, putt plan, slope and arc code must match them. If a golden test fails, the port differs from the web app.

## Layout

```
project.yml                     XcodeGen project definition
Packages/PutterLabKit/          Logic. No UI. Builds and tests without a device.
  Sources/PutterLabKit/
    Settings/  Support/  Math/  Sensors/  Swing/  Practice/  Align/
  Tests/PutterLabKitTests/      Unit tests and golden tests
PutterLab/                      The app
  App/        Entry point, shared objects, tab bar and iPad sidebar
  Design/     Theme, glass surfaces, shared components
  Services/   CoreBluetooth, CoreMotion, sound and speech
  Visuals/    Stroke views, scorecard tiles, glyphs
  Features/   Practice, Align, History, Settings, Log
  Resources/  Asset catalogue
PutterLabTests/                 App smoke tests
```

iPhone uses a tab bar. iPad uses a sidebar. Settings and History link to the Log.

## Ported and not ported

Ported: Practice (free practice, ladder drill, metronome, my arc, sounds and speech, session, roll calibration, simulated swings, lock screen), Align (1 point and multi point slope, putt plan, tap reference, back in position), History, Settings (all groups except grip and Bluetooth timing) and Log.

Not ported: instructor roster, video capture, grip sensor, the Python engine, session analysis, the Bluetooth timing report and the Gallery.

## Look and layout (v2)

**Colour schemes.** Settings > Appearance offers three schemes: Fairway (dark, green), Studio (dark, violet and blue) and
Daylight (light, pastel tiles). The choice is saved. `Design/AppScheme.swift` holds the palettes and `Design/Theme.swift`
exposes them as tokens. Every view reads colours through `Theme`, so a change redraws the whole app, including the stroke,
arc and impact diagrams. Daylight colours are slightly darker than the mock-ups so text passes 4.5:1 on the pastel tiles.
`AppSmokeTests.testSchemeContrast` checks this for every scheme.

**Fonts.** The mock-ups used Inter, Manrope and DM Sans. The app uses the system font with a matching design:
default for Fairway and Daylight, rounded for Studio. Bundle the fonts later if you want an exact match.

**Bento grid.** The results of each swing sit on a grid of square cells, 4 columns on a phone and 6 on a wide screen.
Tile sizes: small (1 x 1), wide (2 x 1), large (2 x 2), full width (4 x 2) and full width, tall (4 x 4).
Tap Edit tiles above the results to:

- drag a tile by its handle to a new place,
- choose its size, make it a favourite (favourites become large and move to the top) or hide it from its menu,
- add hidden tiles back, or reset to the default layout.

The layout is saved as JSON under `putterlab.ui.bento.v1`. The grid logic is in `PutterLabKit/Layout/Bento.swift` and is
unit tested. Tiles are listed in `Features/Practice/Bento/BentoCatalogue.swift`.

**New tiles.** In range with a consistency score, last 12 swings, tempo band with a target zone, face at start, impact
and end, and face angle through the swing. Existing tiles (roll, tempo, face, path, arc, attack, head height and the
stroke diagrams) keep their pictures, now scaled to the tile size and drawn in the scheme's colours.
A tile's border and dot show in range, out of range, or no target.

## Known limits

- Everything has been checked only on simulated data. Real sensors are untested.
- Tempo reads low on very smooth strokes.
- Path and attack angle are estimates from one sensor.
- The roll estimate uses a typical ratio until you calibrate it.
- The lock screen covers the Practice screen only. The tab bar stays reachable.
- The Bluetooth and CoreMotion code has not run on hardware. If the sensor does not connect, open Settings > Log and share the log.

## Bluetooth behaviour

- Scanning stops by itself after 30 seconds.
- Connecting times out after 10 seconds. Service discovery times out after 8 seconds. Each timer is cancelled when its step ends.
- If the sensor drops out, the app retries three times (0.3, 1 and 2.5 seconds). Practice shows "Reconnecting" and restarts from a settled state when the sensor returns. After three failures the session stops and says so.
- Turning Bluetooth off, a refused permission and an unsupported device each show their own message.
- The sensor's output rate is set once, with a gap between commands, and is not sent again on reconnect.
- The packet parser resynchronises after lost or split packets. Counts of skipped bytes and false headers go to the log every 5 seconds.

## Performance notes

- The head sensor publishes its angle to the screen at about 30 Hz. The full 200 Hz stream goes only to the swing tracker.
- Sounds are rendered once and played on a fixed pool of six player nodes. A metronome tick allocates nothing.
- The audio engine restarts after a phone call, a route change or a media services reset.
- Phone motion is delivered on the main queue at 60 Hz, so samples stay in order.
- Content cards use a blurred material. Liquid Glass is used only on controls, as Apple advises.
- Every long-lived task (scan timer, connect timer, reconnect, setup commands, lock-screen hold) is stored and cancelled when its owner ends.

## App Store checklist

Done in the project:
- Privacy manifest for the app and the package (`PrivacyInfo.xcprivacy`): no tracking, no data collected, UserDefaults (CA92.1) and system uptime (35F9.1) declared.
- Bluetooth usage string, export compliance key (`ITSAppUsesNonExemptEncryption` = NO), category (Sports), 1024 px app icon, launch screen, all iPad orientations.
- Works without hardware, through "Use simulated putter". This matters because the reviewer will not have a sensor.

You must supply in App Store Connect:
- A unique bundle identifier and your paid team.
- A privacy policy URL. It is required even when no data is collected. Say that all data stays on the device.
- App Privacy answers: "Data Not Collected".
- Screenshots for 6.9 inch iPhone and 13 inch iPad.
- Review notes. Suggested text: "A WitMotion Bluetooth sensor is needed for real swings. To review without it, open Practice, tap the sensor chip, choose Use simulated putter, press Start, then use Simulated swings."
- Replace the placeholder icon if you want your own artwork.

## Sensor setup

The WitMotion sensor must send at 200 Hz. The app warns when the rate is lower. Scan names start with `WT` or `BWT`. The service is `FFE5`, notifications on `FFE4`, writes on `FFE9`.
