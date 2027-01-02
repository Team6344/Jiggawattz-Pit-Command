# JiggaGrid 2027.1.1 · Crew roles and sign-off

Use the [student training](training/README.md) for the daily match cycle.

| Role | Responsibilities |
|---|---|
| Mechanical | Team-configured checks, mechanical repair notes, offline 3D model and Pit Inventory; initials |
| Electrical | Measured assigned battery, previous returns, optional configurable checks, Battery Health and inventory; initials |
| Programming | Drive test and Programming changes reviewed; initials |
| Drive Team | Central Junction, schedule, six-station field planner, Starting position and Auton Selected, separate final sign-off, completion after final approval; Electrical owns pending returns |
| Admin | All crew tools and event configuration; same validation rules; not a privileged authentication account |

After the coach configures the Junction, each approved Conduit receives its
role and event. Managed Conduits cannot independently change deployment
configuration. Admin is a local workflow mode, not an authenticated mentor
account or a security boundary. Agree a coach-controlled configuration process.

- Actual configurable checks appear identically in the Event Desk and role panels. Orange
  outline means pending, green means the role has a valid signature. CJ blue
  means Mechanical, Electrical and Programming are signed; green means final
  Drive approval recorded. Sync color is independent: confirm receipt on the CJ.
- Initials are mandatory and do not substitute for actual checks. Changes
  invalidate the affected role's approval and require fresh final approval.
  Final sign-off depends on the exact subordinate signatures and battery
  assignment/starting reading.
- An assigned measured battery is mandatory for Electrical and final
  approval even if no roster was prepared. After a match record actual end
  reading in Electrical. Drive may advance after final approval even when
  returns are pending; Electrical's next sign-off requires every previous return.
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
Mechanical/Admin → 3D model.

[Coach setup and recovery](SYNC.md) · [Scouting transfer](SCOUTING-TRANSFER.md)
