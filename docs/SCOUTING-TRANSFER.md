# Manual confirmed scouting transfer · JiggaScout → JiggaGrid

**JG 2027.1.1 / JS 2027.1.0 | Offline transfer between separate Junctions**

JiggaScout is the owner of confirmed robot observations. JiggaGrid's **Match
scouting** panel on the Drive Team/Admin Junction displays a local, read-only
copy. There is no live inter-app Bluetooth bridge and no database merge.

1. Configure both apps' Junctions and use the exact same event code. A TBA
   schedule's event code is authoritative when present.
2. On JiggaScout, export the **confirmed scouting transfer** JSON (not its
   general backup). Carry the file to Grid using the USB-C drive/local file
   workflow or the system document picker. The physical USB/picker must be
   tested on your equipment; no cloud account or Wi-Fi is required.
3. On Grid's Event Desk → **Match scouting → Import Scout JSON**, select the
   file and confirm replacement of the previous local copy. It does not change
   readiness checkmarks, sign-offs, battery records or the schedule.
4. Compare the upcoming match's six teams. Tap a team to review confirmed
   observations, phase/form-specific counts and averages, notes and history.
   A null observation is not zero. Form revisions are not mixed; a robot's
   observed data is not an official alliance score.
5. Export another complete fresh snapshot on Scout after new/corrected/
   rejected reports, and import it on Grid. No duplicates are appended;
   wrong-event, corrupt and older files are refused. A stale timestamp
   or a clock inconsistency is flagged. Clear only the Grid local copy if
   needed, then reimport the current Scout file.

Private notes transfer as typed; do not include student names or unrelated
sensitive information. The imported copy is not synchronized to Conduits or
included in Grid's pit backup. Limits: 8 MiB, up to 3,000 reports, 40 fields per
report.

![Confirmed report overview](screenshots/scouting-overview.png)
![Individual team detail](screenshots/scouting-team.png)

## Optional public context (online)

- **Refresh TBA:** exact event code and the local read-only key in Grid Settings (TXT import or paste).
  This adds published rank/W-L-T, alliance scores and OPR/DPR/CCWM separately.
- **Refresh Statbotics EPA:** event team estimates via the Team 6238
  [mirror](https://statbotics.popcornpenguins.com/docs/api).
- An explicit selected-team **FRC Analytics** season rating refresh uses its
  [public endpoint](https://frc.agameserver.org/api-docs).

These distinct external estimates are not blended into an invented average and
do not overwrite observations or match approvals. Each cache is event-scoped,
timestamped, kept offline, and marks stale/failure. Credentials are never sent
to analytics providers. Online provider availability and actual Android file
picker/USB transfer remain physical acceptance checks.

[Coach setup](SYNC.md) · [Drive Team](training/DRIVE-TEAM.md)
