# JiggaGrid · development and release validation

2027.1.1 promotes the Lab Beta 9 implementation with role checklist parity,
independent battery handoff, Pit Inventory, and Battery Health. [PitBeacon](https://github.com/NateRodAlv/PitBeacon)
is the upstream project. Preserve GPL-3.0-only and original notices.

## Build

Follow [README build instructions](../README.md). Manifest and package version
must match. Calendar release format is year.release.patch, e.g. 2027.1.1; Android
version code is 20270110 (larger than prior releases). The web header defaults
to the package version. Build production without the Lab flag.

Production `org.team6344.pitcommand` and Lab
`org.team6344.pitcommand.lab.v2` use separate app-local storage, distinct RFCOMM
service UUIDs and launcher resources. Developers create explicit beta/dev/rc
versions and use `PIT_LAB_BUILD=1`; never reuse the production package for a
prerelease. Preserve the private signing certificate appropriate to each
published channel; do not commit release keys, passwords or API keys.

## Automated checks

```sh
npm ci
npm run lint
npm test
./android/test-sync-cadence.sh
npm run build
```

Run browser scripts against the final bundled web assets using Playwright and
Chromium:
- `tests/settings-native.browser.mjs`: Settings palette, portrait/landscape,
  no overflow, native-port mock, controls/auto-save and guarded reset.
- `tests/setup-guide.browser.mjs`: actual signed web UI walkthrough from fresh CJ identity to manual simulated paired EC approvals, practice CSV import, roster, individual EC complete and CJ final 3/3.
- `tests/field-planning-guide.browser.mjs`: current field setup, six station assignments, robot placement/rotation, paths, undo/redo, saved read-only history, local field import/reset.
- `tests/setupWizard.browser.mjs`: setup on all tablet viewports, explicit
  approval/role assignment, durable configuration readiness, client read-only
  deployment fields and existing deployment.
- `tests/release-screenshots.browser.mjs`: four role dashboards, field planner, no Lab badge.
- `tests/role-checklists.browser.mjs`, `tests/checklist-parity.browser.mjs`: actual editable checks and parity.
- `tests/crew-handoff.browser.mjs`: Drive advances with a pending return; Electrical next sign-off gates.
- `tests/inventory.browser.mjs`: CSV/XLSX, movement and role scoping.
- `tests/battery-health.browser.mjs`: Beak and match graphs, classification and retirement.
- `tests/scouting-panel.browser.mjs`: actual imported fixtures including
  corrected/rejected reports, simulated public APIs and stale/offline behavior.
- `tests/scouting-link.browser.mjs`: removed legacy bridge cannot receive data.

These tests simulate Android native data or public provider responses, not actual
Bluetooth/Android pickers. Verify the signed release APK's package/version,
certificate and SHA-256; compare all bundled assets to dist, preserve clean
production launcher. Archive corresponding source with release notes.

## Physical validation

[Coach checklist](SYNC.md) and [training](training/README.md) are authoritative.
Test fresh install and intended upgrade, actual wizard/permission, one CJ with
three ECs, approvals, concurrent role edits, rejection, reconnect, stop/resume,
independent Drive handoff and next Electrical sign-off, real Beak entry/graphs and pit inventory spreadsheet, file picker/USB backup/export, full/role
reset on disposable practice app data, dimming, and event-length endurance.
Keep production and Lab data separate; back up and verify records before any
reset. The beta's USB transfer and full four-device configuration still require
physical validation in the event environment. Never claim automated test mocks
prove physical Bluetooth compatibility. Publishing includes the source,
licenses, signed package, corresponding screenshots and release notes; do not
rewrite historical tags.

Regenerate training diagrams with python3 docs/tools/generate_setup_diagrams.py and printable PDFs with python3 docs/tools/generate_release_guides.py. Scripts need Pillow, reportlab and system DejaVu Sans fonts. Capture new guide screenshots against actual extracted APK assets using GRID_SCREENSHOT_ASSETS. No real student/robot data should be used in screenshots.
