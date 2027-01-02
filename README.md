# <img src="public/yale-jiggawattz.png" alt="Yale Jiggawattz team logo" width="96"> JiggaGrid · 2027.1.1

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


**2027.1.1:** customizable team checklists, independent post-match battery handoff, separate Pit Inventory and Battery Health tools, and clearer TBA imports. [Release notes](docs/RELEASE-2027.1.1.md).

## Start here

| Who | Read |
| --- | --- |
| Coach setting up tablets | [Installation, setup wizard and Bluetooth](docs/SYNC.md) |
| Students | [Pit crew quick start](docs/training/README.md) · [First three-match rehearsal](docs/training/REHEARSAL.md) · [Practice schedule CSV](docs/examples/JiggaGrid-PRACTICE-6344.csv) |
| Connectivity help | [Sync rules and conflict recovery](docs/SYNC-CONFLICTS.md) |
| Mechanical | [Your checks, repairs and Pit Inventory](docs/training/MECHANICAL.md) |
| Electrical | [Battery rotation, readings and health](docs/training/ELECTRICAL.md) |
| Programming | [Programming and drive tests](docs/training/CONTROLS.md) |
| Pit Inventory | [Spreadsheet import and stock movements](docs/training/PIT-INVENTORY.md) |
| Drive Team | [Final approval](docs/training/DRIVE-TEAM.md) · [Illustrated full-screen field planner](docs/training/FIELD-PLANNING.md) |
| Admin / mentor | [Configuration, backups and checks](docs/training/ADMIN.md) |
| Scouting transfer | [JiggaScout JSON → JiggaGrid](docs/SCOUTING-TRANSFER.md) |
| Visual walkthrough | [Current tablet screenshots](docs/SCREENSHOTS.md) |
| Printable guides | [Operations & training manual](docs/release-assets/JiggaGrid-2027.1.1-Operations-and-Training-Manual.pdf) · [Setup & sync guide](docs/release-assets/JiggaGrid-2027.1.1-Setup-and-Sync-Guide.pdf) · [One-page setup checklist](docs/release-assets/JiggaGrid-2027.1.1-Setup-Checklist.pdf) · [Field planner guide](docs/release-assets/JiggaGrid-2027.1.1-Field-Planning-Guide.pdf) · [Role quick references](docs/release-assets/JiggaGrid-2027.1.1-Role-Quick-References.pdf) · [Pit workflow poster](docs/release-assets/JiggaGrid-2027.1.1-Pit-Workflow.pdf) |
| Contributors | [Reproduce the build and check changes](docs/DEVELOPMENT.md) |

![JiggaGrid production dashboard with example practice data](docs/screenshots/role-drive-1280x800.png)

Screenshots throughout the guides are from the bundled release UI at tablet
viewport sizes using fictional practice records and a simulated native connection
state. They illustrate the workflow; they are not evidence of physical RF testing.

## How it works

- **Central Junction (CJ):** a stationary pit tablet, usually Drive Team.
  Owns deployment configuration, event/schedule and assignments.
- **Energy Conduits (EC):** up to three approved tablets, one each for
  Mechanical, Electrical and Programming. Receive event, schedule and assigned
  role from the Junction. Work locally when disconnected.
- **Android first:** manually pair Mechanical, Electrical and Programming ECs
  with the CJ before opening JiggaGrid. Never pair ECs to one another.
- Start setup on CJ; enter event, schedule and battery roster, tap Start
  Junction and leave step 3 open. Open each EC wizard in turn, request
  approval, assign the matching crew role on CJ, wait for Ready and finish EC.
  **Finish CJ last, only when all six checks are green and 3/3 ECs are ready.**
- An already-configured tablet does not forcibly rerun setup. Use
  **Settings → Tablet identity & role → Setup wizard** to reopen it.

![Communication topology](docs/diagrams/bluetooth-topology.png)

![Junction wizard showing all three Conduits ready (simulated)](docs/screenshots/setup-guide-cj-3ready-1280x800.png)

[Full first-time setup step by step](docs/SYNC.md#2-first-time-deployment--follow-these-stages-in-order) · [Recover a conflict](docs/SYNC-CONFLICTS.md)

## Match cycle

1. Check the next match, alliance, official timing and assigned battery.
2. Mechanical, Electrical and Programming complete their team-configured checks.
   The Event Desk and lower role panel show the same actual names and states.
   Electrical also assigns a measured eligible battery and records starting voltage.
   Each role signs with initials after its prerequisites are satisfied.
3. Drive Team reviews the alliance plan, checks starting position and autonomous
   selection, then gives a **separate final signature** only when all three crew
   signatures and battery prerequisites are valid.
4. After the match, Drive taps **Match complete → next** after final approval.
   Electrical records the outgoing pack’s measured ending voltage before charging.
   A missing return does not block Drive advancing, but blocks Electrical’s next
   sign-off until all previous returns are recorded.
5. The next match starts with its own checks and field plan. Prior history remains.

Pending role = orange border; subordinate approvals complete at the Junction =
blue; final Drive approval = green. Local green is not remote confirmation.
**Sync** uses a separate color/status: gray local/stopped, orange connecting or
awaiting acknowledgment, blue syncing, red error, green confirmed/current.
A running CJ displays its connected count out of three.

## Full-screen field planning

Drive Team taps the field image for the current match, assigns driver stations,
places and turns each alliance robot, and draws a route by dragging; opponent
paths are optional. Changes save per match. Back returns to the dashboard. Completed
plans are read-only; the next match starts fresh. [Illustrated step-by-step guide](docs/training/FIELD-PLANNING.md).

![Alliance field plan in landscape](docs/screenshots/field-guide-alliance-1280x800.png)

<img src="docs/screenshots/field-guide-stations-600x960.png" width="340" alt="Driver station assignment in portrait">

## Pit tools

**Pit Inventory** (Mechanical/Electrical/Admin): import the team’s CSV or Excel
stock list at the Junction, then record actual use, restock and returns. Stock
counts never block match approval. [Inventory and template](docs/training/PIT-INVENTORY.md).

**Battery Health** (Electrical/Admin): use a CTR Electronics Battery Beak on
a fully charged, rested pack. Record actual measurements, first-use year and
mentor classification; see resistance, 18 A voltage and match start/end trends.
Bad results hold the pack; practice/testing/retired packs cannot be selected for
competition. [Battery health guide](docs/training/ELECTRICAL.md#battery-health).

![Battery trends · landscape](docs/screenshots/battery-trends-1280.png)

<img src="docs/screenshots/inventory-600.png" width="340" alt="Pit Inventory in portrait">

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
[GitHub Releases](https://github.com/Team6344/JiggaGrid/releases).
Install the same production build on every tablet. Standard production
package: `org.team6344.pitcommand`. The launcher is **JiggaGrid** with no orange
LAB ribbon. Lab installs have a different package, data and Bluetooth service
UUID; they cannot exchange records with production. Never mix versions on the
same pit network.

**One-time migration from production 2.0.0:** 2027.1.1 uses the Team 6344 signing certificate introduced in 2027.1.0. Android cannot install it over the original
production signer. Before uninstalling 2.0.0 on any tablet, export and verify
its JSON backup on a separate device/drive. Separately retain API credentials,
field image, CAD files, and device configuration; these are not included in
the backup. Stop synchronization, protect pending changes, and uninstall
the old production app only after the coach verifies the saved records. Then
install 2027.1.1, restore the authoritative event backup on the Junction only
if needed, and run setup on the production tablets. See the
[step-by-step migration](docs/SYNC.md#one-time-migration-from-production-200).
Upgrading 2027.1.0 to 2027.1.1 uses the same production certificate; back up first
and update every participating production tablet together. The Lab app remains untouched.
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
lookups require it. Load the read-only TBA key from a local TXT file, or paste
it. The selected event is reused and import errors remain visible. Internet
status is independent of local Bluetooth sync. API keys remain local, never in a shipped APK or backup.

## Test status and competition readiness

This release promotes the 2027.1.1 Lab Beta 9 workflow. Automated validation
includes 336 model tests (including two new documented-workflow regressions), native policy/lifecycle checks, and four viewport
sizes. Versioning is year.release.patch. Physical deployment checks are
listed in the [release acceptance checklist](docs/RELEASE-ACCEPTANCE-2027.1.1.md). The role and persistent sync design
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
