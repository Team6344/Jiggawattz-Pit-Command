<div align="center">

<img src="docs/media/yale-jiggawattz.png" width="320" alt="Yale Jiggawattz — FRC Team 6344">

# ⚡ JiggaGrid

**Your pit. Connected. No internet required.**

An offline-first pit operations app for FIRST Robotics Competition, built by
**Yale Jiggawattz · Team 6344**.

[Download JiggaGrid 2.0.0](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/tag/v2.0.0) ·
[User guide](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/development/docs/USER-GUIDE.md) ·
[Wiki](https://github.com/Team6344/Jiggawattz-Pit-Command/wiki) ·
[Report a problem](https://github.com/Team6344/Jiggawattz-Pit-Command/issues)

</div>

## First, credit where it's due

JiggaGrid is a fork of **[PitBeacon](https://github.com/NateRodAlv/PitBeacon)**,
created by **[Nathan Rodriguez-Alvarado (NateRodAlv)](https://github.com/NateRodAlv)**
and its contributors. Nate's original pit display and open-source work made
JiggaGrid possible. Thank you, Nate, for building and sharing such a great
foundation with the FRC community.

Team 6344 adapted it into a standalone Android app designed for the realities
of a competition pit: crowded venues, unreliable internet, quick turnarounds,
and students who need to know what to do next.

## JiggaGrid 2.0.0: a coordinated pit crew

- **Event Desk** — offline match queue, alliance teams, schedule imports, match completion and readiness.
- **Role-based operation** — Mechanical, Electrical, Controls, Drive Team and Admin; separate workspaces and automatic readiness summaries.
- **Final Drive approval** — the Central Junction displays three prerequisite signatures and the Drive checks; approve with initials after all requirements are met.
- **Battery manager** — named packs, actual starting and ending voltages, manual rotation, per-match history and CSV export.
- **Field strategy** — numbered driver stations, rotatable allied and opposing robots, touch-drawn routes, Undo/Redo and saved match history.
- **Robot/Parts and Programming Changes** — maintenance and change logs, plus a local 3D robot model viewer.
- **Offline Bluetooth sync** — change-driven persistent connections, independent role edits, conflict review and automatic reconciliation.
- **Local backup** — portable JSON records, with no cloud account or Google Play requirement.

Optional The Blue Alliance schedule import needs internet. Core operations do not.

## One pit. Multiple tablets.

The **Central Junction Tablet (CJ)** is Drive Team's hub. Up to three
**Energy Conduit Tablets (EC)** serve Mechanical, Electrical and Controls.

    MECHANICAL ─┐
    ELECTRICAL ─┼── Bluetooth Classic ── CENTRAL JUNCTION (DRIVE)
    CONTROLS ───┘

Saved changes trigger sync; idle links use a seven-second heartbeat and
one-minute full reconciliation. Conflicts require explicit review rather
than silently overwriting another role's work.

**Physical testing during v2 Lab: two tablets.** One Junction plus three
simultaneous Conduits remains to be validated on real hardware. Check current
FIRST event rules before enabling Bluetooth at competition.

## Get started

1. [Download the signed 2.0.0 APK, matching source and checksums](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/tag/v2.0.0)
   (Android 9 or newer). Use fresh event data; older 1.3 peer journals are not automatically migrated.
2. Install the same production version on each tablet and pair them in Android.
3. Open Sync Settings, configure one Junction, approve known Conduits and enable Auto.
4. Set the local pit-crew role on each tablet; import a schedule only on Junction and sync.
5. Train the crew and rehearse with practice data before competition.

### Documentation
- [User guide](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/development/docs/USER-GUIDE.md) and [Bluetooth setup](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/development/docs/SYNC.md)
- [Role workflow](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/development/docs/ROLES.md) and [match flowchart](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/development/docs/WORKFLOW.md)
- [Coach-led training and printable role references](https://github.com/Team6344/Jiggawattz-Pit-Command/tree/development/docs/training)
- [Deployment checklist](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/development/docs/RELEASE-CHECKLIST.md)
- [GitHub Wiki](https://github.com/Team6344/Jiggawattz-Pit-Command/wiki)

## Open source

JiggaGrid is released under **GPL-3.0-only**, with the full license and
original PitBeacon attribution retained. The matching source ZIP and build
instructions are provided with each [release](https://github.com/Team6344/Jiggawattz-Pit-Command/releases).
Current development is on the [development branch](https://github.com/Team6344/Jiggawattz-Pit-Command/tree/development);
the original fork baseline is retained on this landing branch. For developers, see the
[developer guide](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/development/docs/DEVELOPMENT.md).
The [original PitBeacon documentation](docs/PITBEACON-UPSTREAM.md) is preserved
for reference.

Made by FRC Team 6344, Yale Jiggawattz, for teams that want to spend less
time managing their pit and more time building robots.

## Historical tablet screenshots

Historical screenshots of JiggaGrid 1.1.0 running on a Fire HD 10 tablet with
example pit records. The Energy Conduit status bar shows automatic Bluetooth
sync while the app operates offline. Click any screenshot for a larger view.

| Next match & readiness | Student sign-off & match queue | Battery tracking |
| :---: | :---: | :---: |
| <a href="docs/media/jiggagrid-match-readiness.png"><img src="docs/media/jiggagrid-match-readiness.png" alt="Next match Q12, alliance details, and robot readiness progress" width="290"></a> | <a href="docs/media/jiggagrid-signoff-queue.png"><img src="docs/media/jiggagrid-signoff-queue.png" alt="Robot readiness checklist, sign-off and match queue" width="290"></a> | <a href="docs/media/jiggagrid-batteries.png"><img src="docs/media/jiggagrid-batteries.png" alt="Battery manager with voltage, cycle count and battery status" width="290"></a> |
