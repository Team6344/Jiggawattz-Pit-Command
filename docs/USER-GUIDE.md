# JiggaGrid 2.0 — user guide

**JiggaGrid 2.0.0 · December 27, 2026.** JiggaGrid is an offline-first Android pit coordination tool for FIRST Robotics Competition, developed by Yale Jiggawattz (Team 6344), forked from [PitBeacon](https://github.com/NateRodAlv/PitBeacon) by Nathan Rodriguez-Alvarado and contributors. GPL-3.0-only; see [LICENSE](../LICENSE) and [NOTICE](../NOTICE.md).

## Find the right version

| Version | Use |
| --- | --- |
| [2.0.0](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/tag/v2.0.0) | Current production app; role workflow tested during Lab on two tablets. |
| 2.1.0 Lab candidates | Experimental successor; separate package, data and Bluetooth service; not covered by this stable guide. |
| 2.0.0-beta.16 Lab | Historical test build, not the production app. |
| 1.3.0 | Previous release retained for reference, not the current deployment. |

Android 9 or later. Install the signed APK from the maintainer or official GitHub release. With a USB-connected tablet:

    adb devices
    adb install -r ~/Downloads/JiggaGrid-2.0.0.apk

Use ADB with a selected serial when multiple devices are connected. Back up any prior production records first. Use a fresh 2.0 event dataset; migration from 1.3 peer state is intentionally not supported yet. Do not mix Lab with production devices. Do not erase an existing dataset without owner approval and a verified backup.

## Day-before setup (coach/Admin)

- Charge tablets, confirm matching clocks and time zones, mount/power the central tablet and set comfortable touch targets (Settings → Appearance → Touch control size).
- Pair devices through Android; set up one Central Junction, approve known Conduits, then tap **Start Junction**. On each Conduit, select its paired Junction and enable Auto. See [Bluetooth setup](SYNC.md).
- Choose each local role in Settings. Drive on Junction; Mechanical, Electrical and Controls on Conduits. For two-tablet drills switch Conduit role between exercises.
- Settings → Team & data: set event and team. Add/import a queue **on Junction only**; verify other devices receive the same match labels and assignments.
- Register battery roster, verify actually charged packs and mark Ready. Load field image and optional robot CAD separately on relevant tablets.
- Export JSON backups; train students on sign-offs, sync status and the fallback paper checklist.

## Schedule setup

Event Desk → **Schedule** contains Add match, Import CSV/JSON, and Load TBA event. Only Drive/Admin manages queue. The Blue Alliance needs internet and a local read API key; Statbotics is a planned placeholder. Offline, update official queue/times manually. Example fictional CSV (station columns optional):

    match,time,alliance,partners,opponents,red1,red2,red3,blue1,blue2,blue3
    Q1,9:30 AM,blue,"254, 1678","118, 2056, 1323",118,2056,1323,254,6344,1678

Equivalent JSON:

    {"matches":[{"label":"Q1","time":"9:30 AM","alliance":"blue",
      "partners":"254, 1678","opponents":"118, 2056, 1323",
      "stations":{"red":["118","2056","1323"],"blue":["254","6344","1678"]}}]}

Imports append to the queue. Duplicate case-insensitive match labels and queues over 250 matches are rejected without partial import; repeated TBA import adds only new match IDs. Keep each event separate and archive before starting another. Review actual labels and published station order. Manual/legacy lineup order is editable through **Assign stations**.

## During competition practice

Use the [illustrated v2.0.0 walkthrough](SCREENSHOTS.md), [pit crew operating guide](ROLES.md), [one-page workflow](WORKFLOW.md), and [role quick references](training/README.md). Keep app foregrounded for auto-sync. Check match label, local role and recent peer contact. The app does not supersede official inspections, queue instructions or safety procedures.

## Backups, privacy and portability

At start and end of each session: **More → Export backup**, plus battery history CSV at the end. Store files securely on an authorized team device. JSON/CSV may contain names/initials, notes, match strategy and measurements and are not encrypted; don't publish actual records to GitHub. No account or cloud server required. Only optional TBA import needs internet. Role selection is not authentication. Do not put unrelated student personal information into pit records.

Import replaces included event and pit-note data, not a merge. It omits settings, credentials, role, CAD, field pixels and undo/redo journal. Save a verified copy first. Restore while sync is stopped, using an isolated test instance or a single authoritative Junction with clean Conduits. See [deployment checklist](RELEASE-CHECKLIST.md) for fresh-event setup.

## Troubleshooting

- Sudden loss of working sync: save edits, capture both status rows and More → Sync details if practical, close/reopen both apps, Start Junction and confirm Auto ON. Don't clear app data.
- Check advances but Sync is old: no records may have changed. Verify the actual edit on the receiving tablet.
- Wrong match or missing initials: confirm same queue/current match and role; resolve conflicts under mentor review and re-sign if necessary.
- Can't advance: Electrical must record actual ending voltage for the assigned pack.
- Saved field image unavailable: import the same field image locally. Undo/Redo covers the current local journal, not completed history.
- Radio or app unavailable: continue using the manual pit checklist and reconcile reviewed records later. Follow official event staff instructions.

[Bluetooth setup](SYNC.md) · [Developer guide](DEVELOPMENT.md) · [Release checklist](RELEASE-CHECKLIST.md) · [Beta history](V2-BETA-HISTORY.md)
