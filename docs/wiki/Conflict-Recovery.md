# Offline conflicts · 2027.1.1

Independent edits can merge automatically. If two tablets edit the same record
differently without seeing each other's change, automatic sync pauses instead of
overwriting a record silently.

![Conflict decision diagram](https://github.com/Team6344/JiggaGrid/blob/main/docs/diagrams/sync-conflict-flow.png)

1. Stop edits, keep affected EC and CJ nearby/foreground. Tell mentor.
2. Tap **Sync on the affected EC**; read **Conflicting edit**.
3. **THIS TABLET** is the EC; **OTHER TABLET** is CJ. Choose **Keep this** or **Keep other** only after verifying which entire disputed record is correct.
4. EC **Review conflict choices → Apply**; CJ **Approve conflict resolution → Apply**.
5. Wait for confirmed sync, verify actual values on all devices, recheck affected work and re-sign. Cancel rather than guess.

Old-event, schedule, checklist-version, catalogue, or held-battery conflicts may
require mentor review before manual sync can succeed. Never erase unsent records
or fake values to clear a conflict.

[Detailed examples, special cases, and exact recovery steps](https://github.com/Team6344/JiggaGrid/blob/main/docs/SYNC-CONFLICTS.md).
