# JiggaGrid · development and release validation

Current production 2027.1.0 uses the tested 2.1.0 Beta 17 implementation with
the shared Settings contrast, production promotion of guarded role reset,
and calendar versioning. [PitBeacon](https://github.com/NateRodAlv/PitBeacon)
is the upstream project. Preserve GPL-3.0-only and original notices.

## Build

Follow [README build instructions](../README.md). Manifest and package version
must match. Calendar release format is year.release.patch, e.g. 2027.1.0; Android
version code is 20270100 (larger than prior releases). The web header defaults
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
- `tests/setupWizard.browser.mjs`: setup on all tablet viewports, explicit
  approval/role assignment, durable configuration readiness, client read-only
  deployment fields and existing deployment.
- `tests/touch-layout.browser.mjs`: roles, battery, field/3D, touch sizes and layout.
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
correct end-reading prerequisites, file picker/USB backup/export, full/role
reset on disposable practice app data, dimming, and event-length endurance.
Keep production and Lab data separate; back up and verify records before any
reset. The beta's USB transfer and full four-device configuration still require
physical validation in the event environment. Never claim automated test mocks
prove physical Bluetooth compatibility. Publishing includes the source,
licenses, signed package, corresponding screenshots and release notes; do not
rewrite historical tags.
