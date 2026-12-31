# JiggaGrid 2027.1.0 · Crew roles and sign-off

Use the [student training](training/README.md) for the daily match cycle.

| Role | Responsibilities |
|---|---|
| Mechanical | Bumper Color Checked and Guarding Checked; Robot/Parts and offline 3D model; initials |
| Electrical | Actual assigned battery, measured starting/ending readings, Electrical/battery check; initials |
| Controls | Drive test and Programming changes reviewed; initials |
| Drive Team | Central Junction, schedule, six-station field planner, Starting position and Auton Selected, separate final sign-off, completion after ending reading |
| Admin | All crew tools and event configuration; same validation rules; not a privileged authentication account |

After the coach configures the Junction, each approved Conduit receives its
role and event. Managed Conduits cannot independently change deployment
configuration. Admin is a local workflow mode, not an authenticated mentor
account or a security boundary. Agree a coach-controlled configuration process.

- Seven actual checks; four upper indicators roll up automatically. Orange
  outline means pending, green means the role has a valid signature. CJ blue
  means Mechanical, Electrical and Controls are signed; green means final
  Drive approval recorded. Sync color is independent: confirm receipt on the CJ.
- Initials are mandatory and do not substitute for actual checks. Changes
  invalidate the affected role's approval and require fresh final approval.
  Final sign-off depends on the exact subordinate signatures and battery
  assignment/starting reading.
- An assigned measured battery is mandatory for Electrical and final
  approval even if no roster was prepared. After a match record actual end
  reading in Batteries. The completion prompt prevents an ordinary split
  workflow advance before the ending reading is saved.
- Matches, measurements and field plan history remain available afterward.
  Admin can perform each role explicitly; an Admin-only match with no split
  signatures retains all-in-one sign-off. Never use Admin to bypass checks.

![Example working dashboard](screenshots/role-drive-1280x800.png)

The 2026 REBUILT bundled [WPILib field image](https://github.com/wpilibsuite/allwpilib/blob/v2026.2.1/fieldImages/src/main/native/resources/edu/wpi/first/fields/2026-field.png)
is a practice field. See the bundled BSD license in
`public/fields/WPILib-LICENSE.txt`. For the new season, import the appropriate
licensed field image locally as Admin. Plans include six station assignments,
rotating scaled footprints, alliance/opponents, draw path, Undo/Redo and
per-match saved history. These are discussion sketches, not executable robot
trajectories. Local image and model files do not sync. Load GLB (recommended
for older tablets), URDF with resources or glTF with sidecars through
Mechanical/Admin Robot → 3D model.

[Coach setup and recovery](SYNC.md) · [Scouting transfer](SCOUTING-TRANSFER.md)
