# JiggaGrid v2.0.0 Beta 1: role-based pit operations
**Experimental Lab build; not production.** Existing JiggaGrid 1.3 and 1.x Lab
are unaffected. Install this same v2 Lab APK on each test tablet. App package
`org.team6344.pitcommand.lab.v2` and Bluetooth service are separate. Use
fictional test data; do not sync or restore v2 backup files into v1.x.

## Configure the crew

In Settings → Pit crew role, select a role and Save. The role is specific to
the tablet and never exchanged as pit data. Existing layout preferences remain
local; the editable Layout Profiles section and header switcher are replaced
by the role selector and small role badge. The existing layout editor remains
available. All roles see overall readiness and can read the other checks.

| Role | Responsibilities |
| --- | --- |
| Mechanical | Mechanical inspection and bumpers/inspection; sign both with initials. |
| Electrical | Electrical/battery check, named battery roster, starting and ending readings, battery assignment and charging status; sign with initials. |
| Controls | Software and controls; sign with initials. |
| Drive team | Use the Central Junction. Manage event schedule, check Drive team ready and perform the final sign-off after the other three roles. Complete the match after Electrical saves the ending reading. |
| Admin | Every check, schedule and battery function; can sign any role, including final drive approval. No override of required checks or starting measurement. For a match with no role-specific workflow started, Admin retains the 1.3 single-crew sign-off workflow. Once roles are used, Admin signs per role. |

The selector is a workflow aid, **not account authentication or a security
boundary**. Any user with Settings access can change the tablet role, including
Admin. Consider mentor-controlled access and an audit policy before competition.

## End-of-match procedure

Electrical records the end voltage in Batteries and returns the battery to
Charging before Drive Team advances to the next match. If the reading is
missing, Drive Team sees a reminder and must wait for Electrical. Admin may
use the existing completion prompt (including explicit Record later).
Admin and Electrical may manage batteries; other roles see a read-only view.
Only Admin or Drive Team has schedule/import/completion controls; Drive Team
final approval and advancement require the Junction topology role.

## Synchronization and sign-off

The second-generation causal protocol tracks schedule/completion, workflow
mode, Mechanical, Electrical (including battery assignment), Controls and
Drive fields separately. Concurrent edits to different roles merge without a
whole-match conflict. Concurrent competing edits within one role require
explicit review and fresh initials for the affected role; no wall-clock
last-write-wins. Final Drive approval is bound to the exact three prerequisite
sign-off tokens and battery assignment/start voltage. A changed subordinate
check or new sign-off invalidates final readiness; other unaffected role
signatures remain. The historical signature is visible as re-sign required
until Drive/Admin signs again. Legacy Admin-only matches retain whole-record
conflict handling. Deletion versus concurrent edit requires explicit review.

Backups created by v2 are tagged `team6344-pitcommand-v2`; v2 can import an
explicitly selected v1 backup, but v1 will reject v2 backups instead of
silently stripping signatures. For Lab tests, import a practice schedule on
one tablet only and seed the others via Bluetooth to avoid duplicate records.

## Physical validation plan

1. Install v2 Lab on the test pair, pair in Android, approve the Conduit and
   start Junction. Use Drive role on Junction, Mechanical on Conduit. Import
   a fictional schedule only on Junction and sync. Role should stay local.
2. On Conduit, check mechanical and bumpers, enter initials and sign off.
   Junction should show their initials and both checks after syncing.
3. Switch Conduit to Electrical and enter an actual practice battery reading,
   assign and sign; switch to Controls and sign its check. Verify permissions
   and read-only controls before each role's edits.
4. At Junction, complete the Drive check and sign only after all three others.
   On Conduit, change a prior check and re-sign; Junction must show not-ready
   until a new final sign-off. Electrical records ending voltage then Drive
   advances. Admin can perform every action without circumventing prerequisites.
5. When four tablets are available, use three Conduits with three independent
   crew roles. Disconnect them, make same-match independent changes, reconnect
   in varied order. Repeat with same-role conflicts, interrupted transfers,
   signed match changes and reconnect recovery. Only simulation covers the
   four-tablet flow so far; physical multi-Conduit validation is still required.

Keep 1.3.0 as the production app. Role-specific workflow, four-tablet radio
performance and any security/access policy must be reviewed before promotion.
