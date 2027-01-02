# Bluetooth Sync · 2027.1.1

Manually pair all three ECs directly to the CJ in Android before starting JiggaGrid.
Then approve one device at a time in the CJ wizard. Finish CJ last after 3/3 ready.

![Communication topology](https://github.com/Team6344/JiggaGrid/blob/main/docs/diagrams/bluetooth-topology.png)

Every tablet saves its edits locally. ECs exchange saved changes with the CJ;
CJ shares updates with other ECs. Distinct records/role sections can merge
automatically; concurrent differing edits to the same record pause for review.
No internet or Wi-Fi is needed for normal Grid sync. Imported field pixels,
CAD, local settings, credentials and the Scout copy do not sync.

Gray = stopped/local; orange = reconnecting; blue = syncing; red = error/conflict;
green = confirmed current. CJ connection count opens Connections, EC Sync requests an exchange.
Configured CJ auto-starts unless deliberately stopped; newly configured ECs default Auto ON.
Keep apps foreground, finish editing, and verify the actual matching match and signatures.

[Detailed setup](https://github.com/Team6344/JiggaGrid/blob/main/docs/SYNC.md) · [Conflict Recovery](Conflict-Recovery) · [Troubleshooting](Troubleshooting)
