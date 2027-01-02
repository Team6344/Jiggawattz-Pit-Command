# JiggaGrid 2027.1.1 · What sync does and how to handle a conflict

Read this after [first-time setup](SYNC.md#2-first-time-deployment--follow-these-stages-in-order).
**CJ** = the Central Junction, the main pit tablet. **EC** = an Energy Conduit,
one of the three crew tablets. **Sync** means copying and reconciling saved
records so each tablet sees the current information, even without Internet.

![One CJ with direct two-way links to three ECs; ECs do not connect directly to each other](diagrams/bluetooth-topology.png)

## 1. What travels and what stays on a tablet

- Every saved edit is written locally first. An EC out of range does not
  lose its saved checks or measurements. It still has the last received match.
- The CJ owns team/event, schedule, role assignment, role checklist templates,
  inventory catalogue and mentor battery health designations. Set those on the CJ.
  ECs receive them, not independently pick a schedule or role.
- Each EC exchanges its saved changes with the CJ. The CJ shares current data
  with the other ECs. The ECs never need to connect directly. A new or reconnected
  link can exchange a full snapshot; routine updates send changes where possible.
- Local edits in progress (e.g. typing a voltage, drawing a plan, open conflict
  dialog) may temporarily defer exchange. Commit the edit or cancel it first.
- Match facts, checks, initials, field plan coordinates, measured pack records,
  battery testing and stock movements sync. Files such as imported field image pixels and CAD models,
  Android pairing, device names/settings, TBA keys, caches and imported Scout data
  remain local. Import the same image file on any authorized tablet that needs
  to view a custom-field plan.
- Local green role readiness is not the same as green Sync; an offline
  student may finish a check locally before the CJ sees it. Drive always
  confirms actual received initials and match/pack at the Junction.

## 2. Normal sync colors and retry behavior

| Header status | Meaning | What you should do |
|---|---|---|
| Gray / Start Junction or Sync | Local/stopped, not confirmed current. | Start CJ if stopped; verify EC auto ON. |
| Orange / Reconnecting | Searching or waiting for acknowledged data. | Move into range, leave editable fields, wait. |
| Blue / Syncing | Sending and reconciling data. | Keep both tablets open; wait for final result. |
| Green / Synced or CJ 3/3 Connected | Current records have been confirmed. | Check the actual match and role signatures at CJ. |
| Red / Sync error or Conflict: tap Sync | A link or record needs review. | Read the error; follow the procedure below. |

Configured CJ auto-starts in foreground unless deliberately stopped; each
new EC defaults Automatic sync ON. Tap an EC's Sync button to request a manual
exchange; tapping the CJ count opens Connections, not a conflict choice.
Retry delays are capped at roughly 15 seconds after 2/4/8-second backoff;
normal changes use automatic exchange, with lightweight checks and periodic
reconciliation. There is no promise of radio range or exact delivery time.

## 3. Example A — two different things changed offline

Practice example: Mechanical EC checks guarding on Q1 while Electrical EC
records its starting battery voltage on Q1 out of range. These are distinct
role sections. When each reconnects, the CJ receives each update. The two
independent edits can merge even though they refer to the same match. When both
ECs are synced, verify both values at CJ, then verify the other ECs received
current records. The next valid Drive sign-off still requires all actual
prerequisites. Independent edits are not inherently conflicts.

## 4. Example B — two tablets changed the same thing

Suppose the CJ in Admin and the Electrical EC are disconnected and both
edit the same named **practice** battery record differently (for example,
one marks the demo pack Ready and the other marks it Charging).
The first value at the CJ does not automatically override the EC's later
reconnection. The software tracks which saved revisions each tablet has seen.
If the values differ and both edits started from the same earlier record, they
are concurrent; auto-sync stops for that link rather than guessing.

If two Conduits make overlapping authorized edits independently, the first
may sync to the CJ and the second will see the resulting CJ version as
**OTHER TABLET** when it reconnects. Their records do not travel directly EC-to-EC.

![Decision diagram contrasting automatic independent merges and manual conflicts](diagrams/sync-conflict-flow.png)

### The exact recovery steps

1. Stop editing the disputed record. Bring the affected EC next to the CJ and
   keep both JiggaGrid apps in the foreground. Tell the mentor and do not
   continue relying on the disputed check or battery. Close/save any text editor.
2. On the **affected EC**, tap the header **Sync** (it may say Sync error or
   Conflict: tap Sync). Do not start an independent wizard/reset or edit on a
   third tablet to try to solve it.
3. The EC may show a native **Conflicting edit (1/N)** dialog. Read both
   entries: **THIS TABLET** is the EC you're holding; **OTHER TABLET** is the
   CJ it connects to. Find the exact battery, match/role section or other item.
   If there are multiple conflicts, review each, one at a time.
4. Choose **Keep this** only if this EC's whole displayed record is correct;
   **Keep other** only if the CJ's whole displayed record is correct. Do not
   choose by time, convenience or which tablet you like. With a practice
   battery, physically verify its real status with the mentor. The choice
   decides that affected record or role section, not all other records.
   **Cancel** if you cannot establish the correct value; no guessed approval.
   ![Illustration of native conflict dialog: this tablet vs other tablet, Keep this, Keep other and Cancel](diagrams/conflict-ec-dialog.png)

5. On the EC, read **Review conflict choices** (change counts and resolved
   records), then tap **Apply** when the mentor agrees.
6. On **CJ**, read the native **Approve conflict resolution** dialog, including
   its chosen values. Tap **Apply** if correct; cancel if not. Both tablets
   must acknowledge the proposed merge. A cancellation/timeout is not complete;
   keep records, return to the EC and retry deliberately if appropriate.
   ![Illustration of EC Review conflict choices and CJ Approve conflict resolution confirmations](diagrams/conflict-confirm-dialogs.png)

7. Wait for the EC's **Sync complete · both tablets up to date** and green Sync;
   on CJ confirm the actual selected record and current status. If Automatic
   sync was ON before the conflict, successful manual exchange clears the
   conflict pause. If auto was deliberately OFF, it stays OFF until you enable it.
8. Check disputed data on the other ECs after they sync with CJ. Re-perform
   affected actual checks and enter fresh initials; review and redo final
   Drive approval if required. Never restore an obsolete approval merely
   because a box is green.

| If this is your first practice conflict | Expected result |
|---|---|
| EC says “THIS TABLET: Demo pack · Charging” and CJ says “OTHER TABLET: Demo pack · Ready” | Mentor verifies the actual practice pack. If it truly is Charging, EC taps Keep this. |
| EC applies, CJ approves the same choice | Both show Charging, independent records remain. |
| The conflict was an upcoming match role | Its resolved signature is invalidated; repeat the real checks and sign again. Verify final Drive approval. |

### If manual Sync does not show the choice dialog

Some conflicts protect the Junction's authoritative setup or critical data.
Examples: a leftover event on an EC, unmatched or duplicate match, incompatible
checklist changed while offline, conflicting inventory catalogue/mentor health
designation, or stale battery assignment to an ineligible pack. Read the exact
error. These are not a generic Keep this/Keep other choice.

- Don't create a duplicate match, change event name on an EC, remove
  valid history, invent a reading, rename a pack to bypass a gate, or reset.
- Stop editing; tell the mentor. Keep both local records and record exact
  tablet/event/match/battery. Export backups where available (coach assists;
  import is disabled on managed ECs). Export native diagnostics, note any
  unsent work, and review against the CJ and physical records.
- If a pack is actually outstanding, return/release it appropriately on the
  authorized tablet before retrying. For prevention see [change-event procedure](training/ADMIN.md#changing-from-practice-to-a-real-event-or-between-events). If a prior event/checklist mismatch
  remains, the mentor must review which records belong to the event and perform
  a controlled recovery. Use a manual pit checklist until resolved.

### Pit Inventory and Battery Health special cases

Two offline **stock movements** have unique IDs and both merge, even for the
same part. If two people each use the last item, the resulting shortage is
**Count needs review**, not silently discarded. A mentor physically counts
the bin, then as Admin CJ uses **Correct count** with a reason. This is a
recorded adjustment, not deletion. Inventory is not a match approval gate.

Independent Beak tests are separate dated records. A Bad test creates a hold;
never override it by falsely marking Ready. Retirement is permanent and
wins over a stale earlier designation. Use actual retests and mentor review.

## 5. If a link fails rather than a record conflict

Start with [the troubleshooting checklist](SYNC.md#6-troubleshooting). Check
exact tablet, current version, Android Bluetooth pairing, Nearby devices
permission, approved role, CJ running, EC Automatic sync ON, same event and
match, foreground and range. Capture actual last sync/check/attempt and
error on both tablets before rebooting. CJ Settings → Connections →
Connection test / log → Export test log (CSV). Reboot both devices only after
saving local work, reopen CJ first and then EC, and verify actual records.
Do not use either reset as an ordinary restart.

**Practice is not proof of deployment reliability:** fixture/browser tests
validate behavior, not physical RF, native permission prompts or endurance.
Coach must verify real devices before competition.
