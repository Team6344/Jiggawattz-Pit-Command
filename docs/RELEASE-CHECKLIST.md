# JiggaGrid 2.0.0 — deployment and validation checklist

**Current release:** [2.0.0](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/tag/v2.0.0).
Exact matching source, APK and checksums accompany the release. Prior 1.3.0 and Lab versions remain in history.

## Confirmed validation

- 230 app unit/integration tests; 61 native scheduler, clock and wire assertions.
- Actual Chromium layouts at 1280×800, 800×1280, 960×600 and 600×960, including role checks, signed approval, measured battery return, field sketches, station assignments, opponent routes and undo/redo.
- Android release APK built with versionCode 50 and verified signature. GitHub CI verifies source, not physical radios.
- Team 6344 exercised the v2 Lab workflow on two Fire HD 10 tablets. Beta 14 change-driven sync initially worked flawlessly; Beta 15 field planning was reported working well.
- Multi-Conduit/four-tablet hardware, competition-length endurance and fresh-event production setup remain operational checks. No claim of official event compliance or approval.

## Coach's pre-event checklist

- [ ] Obtain APK and checksum from official release; verify checksum and matching version on every tablet.
- [ ] Keep an authorized backup of old records. Start a fresh 2.0 event; do not copy/restore 1.3 peer journals. Migration is not a requirement for this release.
- [ ] Ensure only one Junction; pair and approve intended Conduits. Confirm same app version and matching time zones; use correct local role on each.
- [ ] Import fictional schedule only on Junction. Verify all peers see the same queue. Confirm that duplicate and excessive imports are rejected.
- [ ] Run three practice matches with actual role sign-offs, starting/ending voltage workflow, field plan and match advancement. Review the [training guide](training/README.md) and [illustrated stable workflow](SCREENSHOTS.md).
- [ ] Disconnect one Conduit; make independent edits; reconnect and verify exact records arrive. Test competing edits and mentor conflict review.
- [ ] Test three simultaneous Conduits for one Junction: overlapping role edits, all peers receive final approval, battery return arrives and old plans stay read-only. Test screen awake, range, power, app restart, and recovery throughout an extended shift.
- [ ] Export backup and CSV and restore the practice backup into an isolated empty test instance, not over live records. Confirm readings, signatures, match plan and station assignments. Copy field images/CAD separately.
- [ ] Confirm current FIRST event rules and event staff instructions for Bluetooth and device use. Maintain paper fallback and mentor escalation plan.
- [ ] Coach signs off on the team's intended deployment scope.

## Known limitations / future work

- No 1.3-to-2.0 automatic migration of causal peer history. Production installs should start with a new event on a single authoritative Junction; no destructive reset without backup/owner approval.
- Role selection does not authenticate users. Backups and CSV are unencrypted and may contain names/initials or strategy; protect them locally.
- The 250-match queue cap is per dataset. Archive before a new event; no multi-event database or automatic battery retirement analysis.
- Statbotics is a placeholder. TBA import needs optional internet/read key; otherwise keep schedule/timing current manually.
- Field images and CAD files are local. Field plans are strategy notes, not executable robot motion. Follow official rules and safety procedures.

[User guide](USER-GUIDE.md) · [Workflow](WORKFLOW.md) · [Sync](SYNC.md) · [Developer guide](DEVELOPMENT.md)
