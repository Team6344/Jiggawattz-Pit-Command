# JiggaGrid pit crew training
**Yale Jiggawattz · Team 6344 · 2.0.0 · Pit crew training**

Use this guide to train the crew before competition. The current release is 2.0.0. A coach should approve procedures and test the four-tablet configuration before relying on it at competition.

Read the [v2.0.0 visual walkthrough](../SCREENSHOTS.md) before the rehearsal. Its actual stable UI screenshots use fictional practice records and a simulated Junction authority signal, not live Bluetooth.

## The operating model

Mechanical, Electrical and Controls each inspect their own work, check their
assigned boxes, and sign with initials. Drive Team is responsible for the
final approval at Central Junction. A check mark is not a signature.

| Tablet | Local pit crew role | Bluetooth role |
| --- | --- | --- |
| Pit/Drive tablet | [Drive Team](DRIVE-TEAM.md) | Central Junction |
| Mechanical tablet | [Mechanical](MECHANICAL.md) | Energy Conduit |
| Electrical tablet | [Electrical](ELECTRICAL.md) | Energy Conduit |
| Controls tablet | [Controls](CONTROLS.md) | Energy Conduit |
| Mentor/lead as needed | [Admin](ADMIN.md) | Existing assigned tablet; do not add a second Junction |

Admin is a selectable workflow mode, not an authenticated account. On the
two-tablet practice setup, use Junction as Drive Team and switch the
Conduit's local role between Mechanical, Electrical and Controls.

## Before the first match

1. Coach: install the same 2.0.0 production build on all tablets, configure Bluetooth
   roles and approve known Conduits ([setup and troubleshooting](../SYNC.md)).
2. Set tablet clocks and time zones, charge them, open JiggaGrid and keep it awake.
3. Set each local role in Settings → Pit crew role → Save.
4. Admin or Drive Team: set event in Settings → Team & data. Import a practice
   schedule once on Junction via Event Desk → Schedule → Import CSV/JSON.
   Verify all tablets show the same next match. TBA import is optional and
   requires internet/read API key; official event queue instructions take priority.
5. Electrical: register battery names once, confirm physically charged packs,
   mark only actually charged packs Ready. Select a pack, measure starting voltage and tap **Assign to Q…** in Batteries.
6. Confirm all Conduits are Connected and show recent Check times. Before beginning, each student
   states their role and what they must sign off.

## Match cycle (repeat for every match)

See the [printable workflow chart](../WORKFLOW.md) for the entire role sequence.

1. Confirm match number, time, alliance and intended battery.
2. Mechanical, Electrical and Controls perform actual checks, complete
   their actual tasks (Mechanical and Controls in the lower pane; Electrical in Event Desk). The last task prompts for initials; enter them and confirm sign-off. Orange means pending; green means that role has valid approval.
3. Drive Team opens the field planner, chooses alliance robot starting positions and sketches routes, uses Undo/Redo to correct sketches as needed, then checks starting position and autonomous selection; Drive team ready follows automatically.
   Verify all three prerequisite signatures in Event Desk. When the FINAL SIGN-OFF panel says prerequisites met, the initials prompt opens. Enter initials and tap **Confirm final approval**. Green final approval means app checks are complete, not
   official inspection or authorization to enter the field.
4. If a check changes or a role re-signs, stop and review. Drive approval
   can become invalid. Re-sign only after the affected work is actually checked.
5. After the match, Electrical measures the returned pack before charging and
   taps **Return to charger** with the actual Ending voltage in Batteries. Drive confirms Ending reading saved,
   then **Match complete → next → Complete & next match**.
6. Confirm the next match, orange outlines and empty Current field plan. Previous sketches remain available in the history selector. Repeat from step 1.

## Coach-led 20–30 minute rehearsal

- Run three fictional matches; use a safely measured practice battery or
  explicitly fictitious data, never fabricated readings in real records.
- Round 1: deliberately leave Controls unsigned. Drive must see the named
  pending role and be unable to give final sign-off; Controls signs, Drive
  completes approval, Electrical saves the ending reading, Drive advances.
- Round 2: Mechanical unchecks a signed inspection, rechecks and re-signs.
  Drive must notice final approval invalidated and sign again.
- Round 3: disconnect the Conduit, make independent role changes, reconnect,
  verify every actual signature and battery reading arrives. If conflict appears,
  use mentor review rather than guessing. Try completion while the end reading
  is missing, then save it remotely and confirm completion works.
- Export backup and battery-history CSV, check actual readings and match IDs.
  Debrief: can each student explain what orange/green means, why checkboxes
  aren't signatures, and what to do if a sync is stale?

## When something goes wrong

Do not mark a task complete just to turn the border green. Read the pending
roles in Event Desk; confirm each tablet shows the same match. If sync stalls,
save and exit any editable field, verify Junction ready and Conduit Auto ON,
capture diagnostics via **More → Sync details** if practical, then close/reopen both apps. If stable Junction reports unavailable, manually Start Junction again. Use the manual
pit checklist if the app or radio is unavailable. Follow mentor/FTA and
official event instructions; JiggaGrid does not replace inspections, safety
procedures or official match timing.

## Training handouts

- [Mechanical](MECHANICAL.md)
- [Electrical](ELECTRICAL.md)
- [Controls](CONTROLS.md)
- [Drive Team](DRIVE-TEAM.md)
- [Admin / mentor](ADMIN.md)
