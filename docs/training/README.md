# JiggaGrid pit crew training
**Yale Jiggawattz · Team 6344 · 2027.1.1**

Start here if the four tablets already have a working setup. If not, first follow the
[complete install/pair/setup walkthrough](../SYNC.md).
Then run the [three-match hands-on rehearsal](REHEARSAL.md).

Use this guide to train the crew before competition. The coach configures the
production tablets using the setup wizard and verifies physical four-tablet
operation before relying on JiggaGrid at an event.

## The operating model

Mechanical, Electrical and Programming each inspect their own work, check their
assigned boxes, and sign with initials. Drive Team is responsible for the
final approval at Central Junction. A check mark is not a signature.

| Tablet | Local pit crew role | Bluetooth role |
| --- | --- | --- |
| Pit/Drive tablet | [Drive Team](DRIVE-TEAM.md) | Central Junction |
| Mechanical tablet | [Mechanical](MECHANICAL.md) | Energy Conduit |
| Electrical tablet | [Electrical](ELECTRICAL.md) | Energy Conduit |
| Programming tablet | [Programming](CONTROLS.md) | Energy Conduit |
| Mentor/lead as needed | [Admin](ADMIN.md) | Existing assigned tablet; do not add a second Junction |

Admin is a selectable workflow mode, not an authenticated account. For a two-tablet rehearsal, the coach assigns the Conduit role deliberately at
the Junction. Three distinct Conduits are needed for all three roles in normal use.

## Before the first match

1. Coach: install the same production build on all tablets, manually pair each
   EC to the CJ in Android before opening the app, then start the CJ wizard.
   Leave CJ step 3 open while each EC is set up, approved and confirmed.
   Finish each EC; finish CJ last after 3/3 ready.
   [Setup and troubleshooting](../SYNC.md).
2. Set tablet clocks and time zones, charge them, open JiggaGrid and keep it awake.
3. Check your assigned role; the Junction assigns the Conduits' crew roles.
   Never independently change the event on a Conduit.
4. Admin or Drive Team: use the Junction wizard to enter the event and import
   a practice schedule once (CSV/JSON) or use Event Desk → Schedule.
   Verify all tablets show the same next match. TBA import is optional and
   requires internet/read API key; official event queue instructions take priority.
5. Electrical: register battery names once, confirm physically charged packs,
   mark only actually charged packs Ready. Select a pack, measure starting voltage and tap **Assign to Q…** in Electrical.
6. Confirm all three Conduits are connected and current (CJ button green). Before beginning, each student
   states their role and what they must sign off.

![Example match dashboard](../screenshots/role-drive-1280x800.png)

## Match cycle (repeat for every match)

1. Confirm match number, time, alliance and intended battery.
2. Mechanical, Electrical and Programming perform actual checks, complete
   their actual tasks in either the Event Desk or their lower role panel (the same checks). The last task prompts for initials; enter them and confirm sign-off. Orange means pending; green means that role has valid approval. The Junction turns blue when the three crew signatures are complete, then green after final Drive approval. Verify Sync status separately.
3. Drive Team opens the [field planner](FIELD-PLANNING.md), chooses alliance robot starting positions and sketches routes, then checks starting position and autonomous selection in either view.
   Verify all three prerequisite signatures in Event Desk. When the FINAL SIGN-OFF panel says prerequisites met, the initials prompt opens. Enter initials and tap **Confirm final approval**. Green final approval means app checks are complete, not
   official inspection or authorization to enter the field.
4. If a check changes or a role re-signs, stop and review. Drive approval
   can become invalid. Re-sign only after the affected work is actually checked.
5. After the match, Electrical measures the returned pack before charging and
   taps **Return to charger** with the actual ending voltage in Electrical. Drive
   can advance after final approval with **Match complete → next → Complete & next match**,
   even if the return is pending. Electrical must record every pending return before signing the next match.
6. Confirm the next match, orange outlines and empty Current field plan. Previous sketches remain available in the history selector. Repeat from step 1.

## Coach-led 20–30 minute rehearsal

The [full three-match rehearsal](REHEARSAL.md) tells each student what to tap, what to expect and how to recover. Use that version for first-time training. This abbreviated list is a reminder.

- Run three fictional matches; use a safely measured practice battery or
  explicitly fictitious data, never fabricated readings in real records.
- Round 1: deliberately leave Programming unsigned. Drive must see the named
  pending role and be unable to give final sign-off; Programming signs, Drive
  completes final approval, Drive advances, Electrical saves the prior ending reading before the next Electrical sign-off.
- Round 2: Mechanical unchecks a signed inspection, rechecks and re-signs.
  Drive must notice final approval invalidated and sign again.
- Round 3: disconnect the Conduit, make independent role changes, reconnect,
  verify every actual signature and battery reading arrives. If conflict appears,
  use mentor review rather than guessing. Advance with a missing ending reading,
  verify next Electrical sign-off is blocked, then enter the actual prior return.
- Export backup and battery-history CSV, check actual readings and match IDs.
  Debrief: can each student explain what orange/green means, why checkboxes
  aren't signatures, and what to do if a sync is stale?

## When something goes wrong

Do not mark a task complete just to turn the border green. Read the pending
roles in Event Desk; confirm each tablet shows the same match. If sync stalls,
save and exit any editable field, verify Junction ready and Conduit Auto ON,
capture diagnostics if practical, then close/reopen both apps. Use the manual
pit checklist if the app or radio is unavailable. Follow mentor/FTA and
official event instructions; JiggaGrid does not replace inspections, safety
procedures or official match timing.

If the EC shows a red conflict, follow [the exact EC/CJ conflict procedure](../SYNC-CONFLICTS.md).
Never choose a value blindly; verify the physical record with the mentor.

## Training handouts

- [Mechanical](MECHANICAL.md)
- [Electrical](ELECTRICAL.md)
- [Programming](CONTROLS.md)
- [Drive Team](DRIVE-TEAM.md)
- [Full-screen field planner](FIELD-PLANNING.md)
- [Three-match rehearsal](REHEARSAL.md)
- [Admin / mentor](ADMIN.md)
- [Pit Inventory](PIT-INVENTORY.md)
