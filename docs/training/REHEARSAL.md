# First practice session — take four new tablets from zero to match Q3
**JiggaGrid 2027.1.1 · Team 6344**

A coach and four students can follow this drill without knowing JiggaGrid already.
Use a separate **practice** deployment and real safe test packs or explicitly
fictional training records. Never enter fabricated measurements in live event
records. Follow team battery safety procedures and mentor direction.

## Before the exercise

- Four charged tablets, identical versions of JiggaGrid, physically labeled CJ,
  MECH, ELEC and PROG; the CJ has the [fictional three-match schedule](../examples/JiggaGrid-PRACTICE-6344.csv).
- Coach has at least two safe test packs, approved measuring equipment, and the
  [inventory sample spreadsheet](../examples/Pit-Inventory-Template.xlsx).
- Pair **all three ECs directly to CJ in Android FIRST**. Follow the
  [exact setup procedure](../SYNC.md#2-first-time-deployment--follow-these-stages-in-order).
  Do not finish the CJ wizard until each EC is approved, configured and ready.
- On all four dashboards verify the same PRACTICE event, Q1, correct assigned role
  and green current Sync. No student enters an event or API key on an EC.

## Round 1 — one normal match

| Who | Tap / action | Expected result |
|---|---|---|
| Electrical | Electrical → Manage roster if not populated; select an eligible Ready pack, measure start, enter Starting voltage, Assign to Q1. Complete configured checks. Enter initials when prompted. | CJ shows selected battery and Electrical signature. |
| Mechanical | Q1 Event Desk or Mechanical panel → actually check bumper and guarding (or configured tasks); tick the boxes, confirm initials. | Mechanical signature visible on CJ. |
| Programming | Actually perform drive test/review changes; tick configured Programming checks, confirm initials. | Programming signature visible on CJ; with all crew signed CJ outline blue. |
| Drive | Lower Drive Team → tap field; follow the [field planner](FIELD-PLANNING.md) to place and draw Us/Partner 1/Partner 2; confirm stations, Back. Check agreed starting position/auton or configured tasks; verify three crew signatures and measured pack, Confirm final approval. | CJ outline green, actual Q1 signed. |
| Electrical | After simulated match, measure outgoing pack end; Return to charger for Q1. | Q1 shows actual start/end; pack Charging. |
| Drive | Match complete → next → Complete & next match. | All synced dashboards move to Q2, new checks, plan blank. |

Verify Q1's saved plan via Current → Saved Q1. It should be read-only;
select Current Q2 again. Ask students what blue/green readiness and blue/green
Sync mean. They are different.

## Round 2 — pending battery return and re-sign

1. Prepare a physically verified eligible pack for Q2. Complete all roles,
   measured start, final Drive sign-off.
2. After the mock match, **do not yet return the Q2 pack**. Drive advances
   to Q3; verify Electrical sees **Battery return required** with Q2's exact pack.
   It is not available for Q3.
3. Electrical can begin the Q3 checklist/assign another eligible measured pack
   but cannot sign Q3 until the real Q2 ending reading is recorded.
4. Measure Q2 pack's ending voltage, save its return. Verify Q2's history and
   that Q3 Electrical sign-off is available only after its other tasks and own
   start measurement are complete.
5. On Q3, clear a previously signed Mechanical check. Verify the affected role
   and final Drive approval no longer valid. Correct/recheck and enter fresh
   initials. Never use old initials to bypass inspection.

## Round 3 — offline edits and mentor review

1. In practice ONLY, temporarily turn Bluetooth off on a crew tablet (using
   Android), complete an authorized check, and verify the small local state
   does not magically arrive at CJ. Separately change a different role check
   on another EC. Re-enable Bluetooth, wait for Sync current, check both
   actual states on CJ. Independent records should merge.
2. Mentor uses a **disposable practice battery record**, not a real assigned
   pack, to exercise a same-record conflict: with EC disconnected, CJ in
   Admin and Electrical edit the same unassigned demo battery differently.
   Restore Bluetooth; affected EC should pause on a conflict (if edits are
   genuinely concurrent and different). Follow [exact conflict steps](../SYNC-CONFLICTS.md#the-exact-recovery-steps)
   with the mentor, choose the verified practice value on EC, approve on CJ.
3. Confirm the winning record, actual values and appropriate re-sign on every
   linked tablet. If no prompt, verify both edits were truly on the same record
   after a common baseline and without any intervening sync. Don't create a
   destructive or unsafe conflict to force a prompt.

## Extra tools before competition

- **Pit Inventory:** import the actual local template, review preview and
  sync stock list. Try Used 1, Return and Restock. Resolve only a real discrepancy
  against a physical count. [Inventory guide](PIT-INVENTORY.md).
- **Battery Health:** use CTR Electronics Battery Beak on fully charged/rested
  packs, copy actual readings, view Beak and match voltage graphs. Try mentor
  classification with a demo/spare record; do not retire a real match pack
  just to test the button. [Electrical guide](ELECTRICAL.md#battery-health).
- **Backups:** on authorized CJ export JSON, battery history and health/stock
  CSV as appropriate. Copy off tablet and verify contents. Never restore over
  competition data during a practice drill.

## Ready to use?

Every student should be able to point to their tablet, show their actual role,
complete an assigned task, sign with initials, distinguish local vs CJ-confirmed
status, and tell the mentor what to do if something is pending or in conflict.
Coach checks all four tablet links plus native file handling and endurance against
the [release acceptance checklist](../RELEASE-ACCEPTANCE-2027.1.1.md).
A paper fallback is required if connectivity or app state is uncertain.

Before transitioning to the real event, the coach follows [the verified archive and event change sequence](ADMIN.md#changing-from-practice-to-a-real-event-or-between-events): return packs, export, clear the old queue while all three ECs still sync it, verify zero, then configure the real event.
