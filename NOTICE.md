# JiggaGrid (formerly Jiggawattz Pit Command) — copyright, provenance and license

**Modified version of PitBeacon, distributed under GNU GPL version 3 only
(SPDX: GPL-3.0-only).** This is not the original PitBeacon application.

Original work: PitBeacon, Nathan Rodriguez-Alvarado (NateRodAlv) and the
PitBeacon contributors, 2026. Upstream project:
https://github.com/NateRodAlv/PitBeacon

Fork modifications: Yale Jiggawattz / FIRST Robotics Competition Team 6344
contributors, 2026. Copyright remains with the respective contributors.
The upstream baseline for this fork is commit
`83bf204e9842018300632a87f7d53b04183afe43` (2026-12-18).

## License and notices

The software is free to use, study, modify and redistribute under the
GNU GPL v3. It is provided without warranty. See the full, unmodified
[LICENSE](LICENSE) for the rights and conditions. Existing upstream
copyright and license notices remain intact. The upstream repository
contains the GPL v3 license text; its older npm package metadata separately
said MIT. This fork consistently declares GPL-3.0-only for its own software
distribution rather than relying on that conflicting metadata.

The separately licensed libraries, fonts, and build/runtime components
retain their original licenses. See [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
Team-identifying artwork is used with the team’s supplied branding; this
license is not a grant of trademark rights or an assertion of endorsement.
The four inherited alarm MP3s were removed because their recording origin
and separate redistribution rights could not be verified. All replacement
alert tones are generated from original GPL-3.0-only code in
`src/core/alertTones.js`; no recordings, samples, or film sounds are used.
See [audio provenance and audit](AUDIO_PROVENANCE.md).

## Modification notice

The Team 6344 fork modifies PitBeacon as follows (dates in local time):

| Date | Changes |
| --- | --- |
| 2026-12-22 | Initial local/offline Android packaging, team-specific event desk, local imports and exports, removal of hosted service dependence, local-only defaults, and backup/restore. |
| 2026-12-22 | Responsive Android viewport and portrait/landscape fixes, enlarged touch controls. |
| 2026-12-22 | Yale Jiggawattz team logo, navy and orange palette, and launcher artwork. |
| 2026-12-22 | Keyboard-aware layout, and full-width named battery fields. |
| 2026-12-22 | Prominent fork attribution, GPL notice, third-party license inventory, offline About & licenses, and release-source instructions. |
| 2026-12-22 | Replaced four inherited recordings with original synthesized WAV alerts after researching their unverified provenance; kept preset IDs stable. |
| 2026-12-23 | Refreshed the Android dashboard visual hierarchy and pit-note panels, replaced readiness switches with accessible fixed-size checkboxes, added readiness progress, and refined the native backup toolbar. |
| 2026-12-23 | Added experimental direct, user-initiated two-tablet Bluetooth sync, causal per-record revisions, explicit conflict choices, tombstones and recoverable local writes. |
| 2026-12-23 | Simplified peer setup to a remembered partner and role, retry connection in either tap order, and automatic conflict-free merges after both devices explicitly start sync. |
| 2026-12-23 | Experimental branch: opt-in approved-device hub listener, foreground automatic sync with debounced local revision trigger and bounded backoff, conflict pause, per-device sync history, and isolated Lab APK packaging. |

| 2026-12-27 | v1.3.0 production promotion: adjustable touch controls, compact UI, inherited-feature cleanup, named battery roster and per-match measured voltage workflow/CSV, schedule picker, faster Bluetooth checks and Junction-authoritative app clock. |

| 2026-12-27 | Experimental v2.0 Lab: tablet-local Admin/crew roles, per-role readiness and causal match-section merging, separate test package and transport. |

| 2026-12-27 | Experimental v2.0 Beta 2: role-filtered tool tabs, programming changes, offline field view with separately licensed WPILib field bitmap, direct robot viewer import. |

| 2026-12-27 | v2.0 role workflow: automatic readiness summaries, explicit role signatures and final Drive approval, measured battery assignment/return, compact role workspace, status border and persistent change-driven Bluetooth connections with heartbeat and reconciliation. |
| 2026-12-27 | Full-screen field planning: numbered driver stations, scaled and rotatable allied/opposing robot markers, per-match routes, saved history and Undo/Redo. |
| 2026-12-27 | v2.0.0 release: guard duplicate schedule labels and queue capacity, consistent app branding and release channel labels. |

See Git history for file-level changes. The original upstream repository
and its history are preserved and linked above.

## Corresponding source and installation

For each public APK, obtain the **matching source archive** and source tag from
the same [GitHub release](https://github.com/Team6344/Jiggawattz-Pit-Command/releases)
at no additional cost. Do not rely on a newer development-branch checkout
to rebuild an older released APK. The source archive includes the unminified
app code, assets, Android Java sources, manifest, build script, package
manifest and lockfile, and automated tests.

Run `npm ci` in the matching source archive to obtain the precise dependency
versions and integrity-checked npm registry packages recorded in
`package-lock.json`. The third-party notices list the original source projects
and the source revisions for the vendored Draco and meshoptimizer decoders.
Refer to README.md for prerequisites and build instructions, including
the provided `android/build.sh`. The Android SDK and JDK are external
build tools; a Google account, paid service, or cloud workflow is not required.

You can create your own signing keystore with the JDK's `keytool` and sign
your own modified APK using the build script. Android only allows in-place
updates when the signing certificate matches. Export your data first,
then uninstall the differently signed existing APK and install your own
build (or change the application ID for a separate installation).
No private signing key is required to build or install your modified version.
