<div align="center">

<img src="docs/media/yale-jiggawattz.png" width="320" alt="Yale Jiggawattz — FRC Team 6344">

# ⚡ JiggaGrid

**Your pit. Connected. No internet required.**

An offline-first pit operations app for FIRST Robotics Competition, built by
**Yale Jiggawattz · Team 6344**.

[Download JiggaGrid](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/latest) ·
[Setup & operations guide](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/9daaaa583ba400f8d51a7d41597c6d714acc70c5/docs/SYNC.md) ·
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

## Everything the pit needs, in one place

- **Event Desk** — a manually entered or imported match queue, alliance
  information, and clear next-match status.
- **Robot readiness** — pre-match checklist, progress, and student sign-off.
- **Robot Health** — maintenance tasks, priorities, progress, and repairs.
- **Battery manager** — track batteries by name, voltage, cycles, and charge
  status.
- **Parts and pit check-in** — keep inventory and assignments visible.
- **Offline Bluetooth sync** — edit records on either tablet and exchange
  updates without venue Wi-Fi or cellular service.
- **Local backup** — export and import JSON to keep your records portable.

No website needs to be hosted. No cloud account or Google Play is required.
Optional online match-schedule imports are available where internet access
is convenient.

## A connected pit without the internet

The **Central Junction Tablet (CJ)** stays at the pit table. An **Energy
Conduit Tablet (EC)** goes with the students. They can both edit, work
apart, and automatically catch up when nearby. A change check runs roughly
every four seconds while the apps are open; conflicting edits require
explicit review.

```text
             CENTRAL JUNCTION
                Pit table
                    │
          Bluetooth · offline sync
                    │
              ENERGY CONDUIT
               Mobile tablet
```

**JiggaGrid 1.1.0 is stable for one CJ and one EC.** The design allows up to
three ECs (four tablets total), but multi-EC operation has not been
physically validated. Check current FIRST event rules before enabling
Bluetooth at competition.

## Get started

1. [Download the latest Android APK](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/latest)
   (Android 9 or newer).
2. Install it on both tablets and pair them in Android Bluetooth settings.
3. Open **Sync Settings** to choose the Central Junction and Energy Conduit.
4. Follow the [setup and operations guide](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/9daaaa583ba400f8d51a7d41597c6d714acc70c5/docs/SYNC.md)
   for the complete setup, sync behavior, troubleshooting and backup instructions.

Tested on two 2019 Fire HD 10 tablets running LineageOS, including
fresh configuration, near-instant updates, offline edits, reconnect, and
conflict review. For other devices, test before relying on the app at an event.

## Open source

JiggaGrid is released under **GPL-3.0-only**, with the full license and
original PitBeacon attribution retained. The matching source ZIP and build
instructions are provided with each [release](https://github.com/Team6344/Jiggawattz-Pit-Command/releases).
Current development is on the [development branch](https://github.com/Team6344/Jiggawattz-Pit-Command/tree/development);
the original fork baseline is retained on this branch. For developers, see the
[developer guide](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/9daaaa583ba400f8d51a7d41597c6d714acc70c5/docs/DEVELOPMENT.md).
The [original PitBeacon documentation](docs/PITBEACON-UPSTREAM.md) is preserved
for reference.

Made by FRC Team 6344, Yale Jiggawattz, for teams that want to spend less
time managing their pit and more time building robots.

## See JiggaGrid in action

Actual screenshots of JiggaGrid 1.1.0 running on a Fire HD 10 tablet with
example pit records. The Energy Conduit status bar shows automatic Bluetooth
sync while the app operates offline. Click any screenshot for a larger view.

| Next match & readiness | Student sign-off & match queue | Battery tracking |
| :---: | :---: | :---: |
| <a href="docs/media/jiggagrid-match-readiness.png"><img src="docs/media/jiggagrid-match-readiness.png" alt="Next match Q12, alliance details, and robot readiness progress" width="290"></a> | <a href="docs/media/jiggagrid-signoff-queue.png"><img src="docs/media/jiggagrid-signoff-queue.png" alt="Robot readiness checklist, sign-off and match queue" width="290"></a> | <a href="docs/media/jiggagrid-batteries.png"><img src="docs/media/jiggagrid-batteries.png" alt="Battery manager with voltage, cycle count and battery status" width="290"></a> |
