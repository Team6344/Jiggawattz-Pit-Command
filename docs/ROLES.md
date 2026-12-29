# JiggaGrid 2.0 — pit crew operations

**JiggaGrid 2.0.0 · December 27, 2026.** The role workflow was exercised on two tablets during Lab testing; simultaneous three-Conduit hardware validation is outstanding. Install the same production version on every device. Start with fresh event data; migration of older production peer journals is not supported yet.

## Roles and responsibility

Choose **Settings → Pit crew role → Save**. This role is specific to the tablet and independent of its Bluetooth role.

| Role | Workspace and actual tasks | Approval |
| --- | --- | --- |
| Mechanical | Robot, Parts, 3D model. Bumper Color Checked; Guarding Checked. | Signs after both checks. |
| Electrical | Batteries. Electrical / battery inspection; measured pack assignment and return. | Signs after actual check and measured assignment when a roster exists. |
| Controls | Programming Changes. Drive test; Programming changes reviewed. | Signs after both checks. |
| Drive Team | Field. Starting position; Auton Selected. Event Desk schedule and completion. | Final sign-off at Central Junction after other three signatures and own checks. |
| Admin | Every workspace, check, battery and schedule action. | Can sign all roles; a legacy Admin-only match can use the single-crew flow. |

Role selection is a workflow aid, **not authentication or access control**. Anyone with Settings access can choose Admin. Initials record a confirmation, not an authenticated identity. Mentors supervise tablet roles.

The [visual walkthrough](SCREENSHOTS.md) illustrates each role, the automatic initials prompt, pending/green borders and final Drive approval using the actual stable web-view UI.

## Seven actual tasks

Four upper Event Desk indicators are automatic and are not extra taps:

| Actual task(s) | Upper indicator |
| --- | --- |
| Guarding Checked | Mechanical inspection |
| Bumper Color Checked | Bumpers and inspection |
| Electrical / battery | Electrical / battery (direct check) |
| Drive test and Programming changes | Software & controls |
| Starting position and Auton Selected | Drive team ready |

When the last required local task is checked, Mechanical, Electrical and Controls receive an initials prompt. Confirm sign-off; cancellation leaves it pending. Retry using the role sign-off action. Checkboxes alone never sign. Orange outline means pending, green means the selected role has a valid signature, neutral means no upcoming match. Drive/Admin green means overall readiness.

## Match cycle

1. Confirm match, alliance and teams against official event information.
2. Mechanical inspects the robot, completes its two tasks and signs.
3. Electrical chooses a verified Ready battery, enters measured starting voltage, taps **Assign to Q…**, completes Electrical / battery and signs.
4. Controls tests and reviews programming, checks both tasks and signs. Record programming changes separately when useful.
5. Drive reviews field plan, starting position and auton; checks both tasks. Verify the three prerequisite initials and the **FINAL SIGN-OFF · DRIVE TEAM** panel. The final initials prompt appears when prerequisites are satisfied on Central Junction; it defers during full-screen planning or other editing. Enter initials and tap **Confirm final approval**.
6. Confirm **SIGNED OFF · ROBOT READY**. Changed prerequisite checks, signatures, battery assignment/starting measurement or field plan can invalidate final readiness. Review and obtain a new approval. App approval does not replace inspection, queue instructions or safe procedures.
7. After the match, Electrical measures actual ending voltage before charging and taps **Return to charger**. Drive waits for **Ending reading saved**, selects **Match complete → next**, reviews and confirms. New match begins with fresh checks and blank sketch; completed plans stay in read-only history.

Admin may sign all roles; in the legacy Admin-only workflow it may explicitly Record later at match completion. Outstanding packs remain reserved until the actual return reading is saved. This exception is not normal split-crew operation.

## Battery rotation and history

- **Batteries → Manage roster:** register names once. Physically verify charge and mark charged usable packs Ready. Flagged, unverified and outstanding assigned packs are not rotation candidates.
- Select a Ready pack, measure starting voltage, tap **Assign to Q…**. This reserves it and saves the measurement. Starting voltage is read-only during active assignment. No automatic swapping or Event Desk voltage entry.
- **Release unused battery** can correct a current unused assignment after confirmation. Never release a pack that ran a match instead of recording ending voltage.
- Measure ending voltage before charging, then **Return to charger**. The pack becomes Charging; readings stay in match history. After physically confirming charge, mark Ready, and measure anew for its next use.
- **More → Export battery history (CSV)** provides match measurements and usage for analysis. Voltage drop alone is not a retirement decision; follow team-approved capacity/internal-resistance tests and safety criteria. Never fabricate readings.

## Field planning

Drive or Admin taps the image to open the full-screen field. Bundled 2026 REBUILT shows B1–B3 and R1–R3 at physical stations; TBA imports preserve order. Manual schedules: **Assign stations** using the official lineup. Unassigned stations remain unknown.

1. Pick **Us** or a partner. **Set start** and tap a position to place its nominal 24 × 24-inch footprint. Rotate left/right in 15° steps; dark triangle marks front, 0° faces image top.
2. **Draw path**, drag to sketch; drawing again replaces that robot's path. **Opponents** selects opposing robots; dashed outlines/routes distinguish them. Both sides remain visible.
3. **Undo / Redo** step through up to 30 edits: placements, rotations, paths, Clear robot and confirmed Clear plan. The local journal survives exiting/reopening the field or app. New edits discard redo; a remote plan/roster change or advancing match resets history rather than overwriting newer plans.
4. Return with **Back**. Editing a sketch or station order clears Drive confirmations and final approval. Completed match history is read-only; Current returns to the live match.

Plans are human discussion sketches, not executable paths, robot-control code or clearance measurements. The bundled image uses the [WPILib field geometry](https://github.com/wpilibsuite/allwpilib/blob/v2026.2.1/fieldImages/src/main/native/resources/edu/wpi/first/fields/2026-rebuilt.json). Custom images have approximate scale and text-only station assignments.

Admin → Field → **Import field image** accepts PNG/JPG/WebP up to 6 MB; use licensed images. **Use bundled field** restores the included practice field. Image pixels stay local; import identical files on tablets that need them. If a saved plan requires another image, import the exact image to display it.

## 3D robot model

Mechanical/Admin → Robot → **3D model**. Use **Load model → Choose model files** for a GLB (recommended on low-memory tablets) or glTF/URDF with accompanying meshes selected together. STEP/STL are not directly supported. Orbit, zoom and select parts. Local model storage is not synced or included in pit backups; load on each tablet separately. Practice model: [tests/fixtures](../tests/fixtures).

## Data and synchronization

One Junction and up to three approved Conduits exchange committed records offline using paired Bluetooth Classic RFCOMM. Saved edits wake persistent links, heartbeat/clock samples occur every seven seconds and full reconciliation is attempted every minute. No cloud account or team Wi-Fi requirement. See [Bluetooth setup](SYNC.md).

Separate causal partitions preserve independent role changes. Competing edits in the same partition require explicit conflict review and fresh approval. A green local outline alone does not prove Junction has received the edit. Final approval is bound to prerequisite approval tokens and measured battery assignment.

JiggaGrid 2.0.0 exports backup format team6344-pitcommand-v5 and imports earlier v1–v4. Restore replaces included pit/event records, not old sync journals. Role, settings, credentials, CAD, field images and undo/redo journal stay local. Use fictional data for practice; see the [deployment checklist](RELEASE-CHECKLIST.md) before competition.

[Workflow chart](WORKFLOW.md) · [Student quick references](training/README.md) · [Getting started](USER-GUIDE.md) · [Beta development history](V2-BETA-HISTORY.md)
