# JiggaGrid 2.0.0 — visual workflow

**Version:** [2.0.0 stable release](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/tag/v2.0.0), source tag commit [2013cf42](https://github.com/Team6344/Jiggawattz-Pit-Command/commit/2013cf42c55a00a0416db42b46e3ad0a76193d39). These are direct screenshots of the released application's web-view UI rendered at 1280×800 using fictional match Q3, battery readings, initials and strategy. Native Android toolbar, permission prompts, pairing dialogs and physical Bluetooth are **not** shown; the harness uses a simulated Junction clock/authority only where needed for the approval workflow. No real team records, actual measurements or live Bluetooth claims. The images do not use the experimental 2.1 Lab interface.

[Download stable APK, source and checksums](https://github.com/Team6344/Jiggawattz-Pit-Command/releases/tag/v2.0.0) · [User guide](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/development/docs/USER-GUIDE.md) · [Role training](https://github.com/Team6344/Jiggawattz-Pit-Command/tree/development/docs/training) · [Bluetooth setup](https://github.com/Team6344/Jiggawattz-Pit-Command/blob/development/docs/SYNC.md)

Before competition, pair tablets in Android, approve the Conduits and manually Start Junction, enable Auto on the Conduits, and assign local roles independently in Settings. On one physically tested two-tablet practice pair, switch the Conduit between roles; an intended four-tablet pit uses one Junction and three Conduits but still requires physical validation. Keep the apps foregrounded, confirm actual records and follow official event instructions.

## Role selection and administration

### Select the local pit-crew role

[![Select the local pit-crew role](media/v2.0.0/00-role-settings.webp)](media/v2.0.0/00-role-settings.webp)

Settings → Pit crew role. This selects a workspace on the tablet, not a user identity or Bluetooth role.

### Admin / mentor workspace

[![Admin / mentor workspace](media/v2.0.0/01-admin.webp)](media/v2.0.0/01-admin.webp)

Admin sees Event Desk, Robot, Batteries, Parts, Programming Changes and Field. The queue has two completed practice matches and Q3 is current.

## Mechanical

### Mechanical inspection in progress

[![Mechanical inspection in progress](media/v2.0.0/02-mechanical.webp)](media/v2.0.0/02-mechanical.webp)

The lower Robot pane records Bumper Color Checked and Guarding Checked. The upper readiness indicators update automatically; one of two actual checks is complete.

### Mechanical initials prompt

[![Mechanical initials prompt](media/v2.0.0/03-mechanical-signoff.webp)](media/v2.0.0/03-mechanical-signoff.webp)

Completing both actual checks opens the sign-off dialog. Initials are required; cancel leaves the role pending.

### Mechanical finished

[![Mechanical finished](media/v2.0.0/04-mechanical-signed.webp)](media/v2.0.0/04-mechanical-signed.webp)

Green outline and signed chip confirm the role's approval; other roles may still be pending.

### Mechanical local 3D model

[![Mechanical local 3D model](media/v2.0.0/02-robot-model.webp)](media/v2.0.0/02-robot-model.webp)

The actual bundled model viewer opened a fictional fixture GLB. Models stay local and do not sync.

## Electrical

### Electrical / battery

[![Electrical / battery](media/v2.0.0/05-electrical.webp)](media/v2.0.0/05-electrical.webp)

The electrical role sees Batteries, assigns the pack with its measured starting reading, signs the inspection and later records ending voltage before returning it to the charger.

## Waiting for remaining approvals

### Drive Team waiting for Controls

[![Drive Team waiting for Controls](media/v2.0.0/06-drive-waiting.webp)](media/v2.0.0/06-drive-waiting.webp)

The final approval panel names the missing signature and pending Drive checks. The disabled button prevents premature approval. The simulated browser has no real Bluetooth connection.

## Controls

### Controls / programming

[![Controls / programming](media/v2.0.0/07-controls.webp)](media/v2.0.0/07-controls.webp)

Controls checks Drive test and Programming changes in the lower pane, signs, and can record programming changes separately.

## Drive Team and match completion

### Drive Team field strategy

[![Drive Team field strategy](media/v2.0.0/08-field-planner.webp)](media/v2.0.0/08-field-planner.webp)

The full-screen 2026 REBUILT field uses real six-station labels, footprints, alliance/opponent paths, rotation, Undo/Redo and saved per-match history. The routes pictured are fictional strategy sketches, not executable robot paths.

### Drive Team final approval

[![Drive Team final approval](media/v2.0.0/08-drive-final-signoff.webp)](media/v2.0.0/08-drive-final-signoff.webp)

Once all three prerequisite signatures and Drive tasks are complete, the final initials dialog becomes available on the Central Junction. The harness simulates only the native Junction authority signal to exercise the actual approval UI.

### Drive Team robot ready

[![Drive Team robot ready](media/v2.0.0/09-drive-ready.webp)](media/v2.0.0/09-drive-ready.webp)

The final signature, green outline and ROBOT READY badge indicate all app prerequisites are complete. This is not official competition inspection or authorization.

### Match complete → next

[![Match complete → next](media/v2.0.0/10-match-complete.webp)](media/v2.0.0/10-match-complete.webp)

After Electrical records the actual ending voltage, Drive reviews the match-completion prompt. Cancel retains the current match; confirmation advances and clears the new match's checks.

## Release boundaries

The illustrated workflow is only a practice aid. Role selection and initials are not authentication. Inspect and measure real equipment before recording checks. Use the manual checklist if sync is not reliable. Current competition rules and staff instructions take precedence.
