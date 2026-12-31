# <img src="public/yale-jiggawattz.png" alt="Yale Jiggawattz team logo" width="96"> JiggaGrid · 2027.1.0

**Yale Jiggawattz · FRC Team 6344 · JiggaSuite**

First and foremost, thank you to Nathan Rodriguez-Alvarado (Team 7250) and the
contributors to [PitBeacon](https://github.com/NateRodAlv/PitBeacon), the original
project that JiggaGrid builds upon. Team 6344's modifications are distributed
under [GPL-3.0-only](LICENSE), with the original [attribution notice](NOTICE.md),
[third-party notices](THIRD_PARTY_NOTICES.txt) and [audio provenance](AUDIO_PROVENANCE.md).

JiggaGrid helps your pit crew get the robot ready before every match. It is
offline-first: each Android tablet stores its records locally, and approved
tablets can synchronize over Bluetooth when close to one another. No account,
team-created Wi-Fi, hosted service, or Play Store is required. It is not an
official inspection, safety, scorekeeping or timing system.

## AI-assisted development disclaimer

JiggaSuite is directed by Yale Jiggawattz (FRC Team 6344). AI-assisted tools, including ChatGPT, have been used to help develop, review, test and document portions of the software. Team 6344 sets the requirements and approves releases. AI-assisted output and automated tests do not guarantee correctness; teams should independently review and test the software before use and follow current FIRST rules and school/team requirements. This disclosure concerns development, not runtime AI use. Refer to each project's documentation for its actual data handling and network behavior.

## Start here

| Who | Read |
| --- | --- |
| Coach setting up tablets | [Installation, setup wizard and Bluetooth](docs/SYNC.md) |
| Students | [Pit crew quick start](docs/training/README.md) |
| Mechanical | [Your checks, Robot and Parts](docs/training/MECHANICAL.md) |
| Electrical | [Battery rotation and readings](docs/training/ELECTRICAL.md) |
| Controls | [Software and drive tests](docs/training/CONTROLS.md) |
| Drive Team | [Field plan and final approval](docs/training/DRIVE-TEAM.md) |
| Admin / mentor | [Configuration, backups and checks](docs/training/ADMIN.md) |
| Scouting transfer | [JiggaScout JSON → JiggaGrid](docs/SCOUTING-TRANSFER.md) |
| Visual walkthrough | [Current tablet screenshots](docs/SCREENSHOTS.md) |
| Contributors | [Reproduce the build and check changes](docs/DEVELOPMENT.md) |

![JiggaGrid production dashboard with example practice data](docs/screenshots/role-drive-1280x800.png)

Screenshots throughout the guides are from the bundled release UI at tablet
viewport sizes using fictional practice records and a simulated native connection
state. They illustrate the workflow; they are not evidence of physical RF testing.

## How it works

- **Central Junction (CJ):** a stationary pit tablet, usually Drive Team.
  Owns deployment configuration, event/schedule and assignments.
- **Energy Conduits (EC):** up to three approved tablets, one each for
  Mechanical, Electrical and Controls. Receive event, schedule and assigned
  role from the Junction. Work locally when disconnected.
- First pair tablets in Android settings. Start the on-device Setup wizard.
  The Junction sets the event, loads a schedule, prepares a battery roster and
  explicitly approves each paired Conduit and its distinct crew assignment.
  Finish only when the wizard confirms all three Conduits are current.
- An already-configured tablet does not forcibly rerun setup. Use
  **Settings → Tablet identity & role → Setup wizard** to reopen it.

![Junction wizard showing all three Conduits ready (simulated)](docs/screenshots/hub-all-ready-1280.png)

## Match cycle

1. Check the next match, alliance, official timing and assigned battery.
2. Mechanical checks bumper color and guarding. Electrical assigns a measured
   battery and confirms electrical inspection. Controls confirms the drive test
   and reviewed changes. Each signs with initials after their checks.
3. Drive Team reviews the alliance plan, checks starting position and autonomous
   selection, then gives a **separate final signature** only when all three crew
   signatures and battery prerequisites are valid.
4. After the match, Electrical measures the ending voltage and taps **Return to
   charger**. Drive checks **Ending reading saved** and taps **Match complete → next**.
5. The next match starts with its own checks and field plan. Prior history remains.

Pending role = orange border; subordinate approvals complete at the Junction =
blue; final Drive approval = green. Local green is not remote confirmation.
**Sync** uses a separate color/status: gray local/stopped, orange connecting or
awaiting acknowledgment, blue syncing, red error, green confirmed/current.
A running CJ displays its connected count out of three.

## Unified Settings

![Settings, landscape](docs/screenshots/grid-settings-1280x800.png)
![Settings, portrait](docs/screenshots/grid-settings-600x960.png)

The blue-grey Settings surface and persistent **Close** button distinguish it
from the working dashboard. Ordinary settings save automatically on a committed
change. Connections, approvals and destructive actions need confirmation.
Fresh installs use idle dimming (60 seconds, 80% reduction), which keeps the app
awake and connected. First touch restores brightness without activating a task.
Existing explicit preferences are preserved.

Settings → Connections contains the deliberate Bluetooth role reset, requiring
exact typed `RESET`. It stops and forgets this tablet's app-level connections,
not its saved pit records. The separate full **Reset application…** action under
Advanced clears this app's private data. Export a verified backup before either
action; never use an app reset as an ordinary reconnect procedure.

## Install and upgrade

Android 9 or newer; download the signed production APK from
[GitHub Releases](https://github.com/Team6344/Jiggawattz-Pit-Command/releases).
Install the same production build on every tablet. Standard production
package: `org.team6344.pitcommand`. The launcher is **JiggaGrid** with no orange
LAB ribbon. Lab installs have a different package, data and Bluetooth service
UUID; they cannot exchange records with production. Never mix versions on the
same pit network.

**One-time migration from production 2.0.0:** 2027.1.0 uses the newly adopted
Team 6344 signing certificate. Android cannot install it over the original
production signer. Before uninstalling 2.0.0 on any tablet, export and verify
its JSON backup on a separate device/drive. Separately retain API credentials,
field image, CAD files, and device configuration; these are not included in
the backup. Stop synchronization, protect pending changes, and uninstall
the old production app only after the coach verifies the saved records. Then
install 2027.1.0, restore the authoritative event backup on the Junction only
if needed, and run setup on the production tablets. See the
[step-by-step migration](docs/SYNC.md#one-time-migration-from-production-200).
The Lab app uses a separate package and remains untouched.
A move from Lab to production is a new app installation, not an in-place
upgrade; intentionally restore only the matching verified Junction backup and
reconfigure the production tablet connections. Backups do not contain keys,
custom CAD/field files or device connection settings.

## Optional scouting and public data

Use **Match scouting** on the Grid Junction (Drive Team/Admin). Import a
confirmed observation JSON exported by JiggaScout, using the same event code.
A USB drive or local-file picker can transfer it between the two Junctions.
No automatic Grid↔Scout Bluetooth bridge exists. Re-export/import to update
the local copy. Public TBA rank/OPR, Statbotics EPA and independently requested
FRC Analytics remain visibly separate from actual scouting observations.
Missing observations are not zeros. Internet is optional; only public-data
lookups require it. API keys remain local, never in a shipped APK or backup.

## Test status and competition readiness

This release promotes the tested Lab 2.1.0 Beta 17 workflow plus the shared
Settings background contrast and the existing guarded role reset. Versioning
moves to year.release.patch (2027.1.0). The role and persistent sync design
supports one CJ and three ECs. Team 6344 has exercised the app and smaller
tablet configurations; simultaneous four-tablet operation and full event-shift
hardware endurance, actual Android permission/file picker, USB and battery
workflows remain event-specific checks. See [validation and setup](docs/SYNC.md)
and practice with fictional records before competition. Follow current FIRST
event rules and volunteer instructions. Keep a manual pit checklist ready.

## Build from source

Node.js 24, npm, JDK 17+, Android SDK platform 36, Android build-tools 36.0.0.
For exact production source, use the corresponding release archive.

```sh
npm ci
npm run lint
npm test
./android/test-sync-cadence.sh
export ANDROID_JAR=/path/to/android.jar
export BUILD_TOOLS=/path/to/build-tools/36.0.0
export PIT_KEYSTORE=/private/path/to/signing.jks
# Set PIT_KEYSTORE_PASS securely in your local environment.
./android/build.sh
```

Use the correct signing certificate for updates. Do not commit keys or
passwords. The build bundles web assets, GPL/attribution notices and local
resources. An explicit prerelease version and `PIT_LAB_BUILD=1` build the
separate Lab package. No cloud build process is required.
