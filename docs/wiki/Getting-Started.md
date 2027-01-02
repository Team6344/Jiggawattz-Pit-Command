# Getting Started · 2027.1.1

Read the [complete beginner setup, screenshots and troubleshooting](https://github.com/Team6344/JiggaGrid/blob/main/docs/SYNC.md) before opening JiggaGrid.

1. Install matching production APKs. Label GRID-CJ, GRID-MECH, GRID-ELEC, GRID-PROG. With JiggaGrid closed, go to Android Settings → Connected devices / Bluetooth → Pair new device. Pair each EC directly to CJ, confirm matching PIN on both tablets. Repeat until all three are listed on CJ; never pair ECs to one another.
2. Open CJ only. Choose Central Junction, name, Next. Enter team/event, optional TBA code/key or offline schedule, choose Admin, Save event. Prepare battery roster in Electrical (wizard intentionally pauses), reopen Wizard, verify schedule and roster, Start Junction. Leave CJ at step 3.
3. Open Mechanical EC. Choose Energy Conduit, name, Next, select the paired CJ and Request approval. Keep wizard open. On CJ select that paired tablet, assign Mechanical, Approve and confirm.
4. Wait for both tablets to show Ready / confirmed configuration. Finish Mechanical EC. Repeat for Electrical and Programming.
5. **Finish CJ LAST** only when all six readiness checks are green including **3/3 Conduits ready**. Keep all devices powered, foreground and connected; verify same event/current match, correct roles, green current Sync.

![Pairing topology](https://github.com/Team6344/JiggaGrid/blob/main/docs/diagrams/bluetooth-topology.png)

![CJ final wizard](https://github.com/Team6344/JiggaGrid/blob/main/docs/screenshots/setup-guide-cj-3ready-1280x800.png)

Practice with [three-match rehearsal](https://github.com/Team6344/JiggaGrid/blob/main/docs/training/REHEARSAL.md). Older 2.0.0 production needs verified backup/migration; 2027.1.0 can update in place with same signer. Never mix Lab and production.
