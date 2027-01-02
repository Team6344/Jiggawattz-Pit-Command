# Troubleshooting · 2027.1.1

Check power, foreground app, Nearby devices permission, Bluetooth, paired Junction, explicit approval, matching version, correct role and same match. Orange/reconnecting is not current confirmation; let the transaction finish. Resolve same-record conflicts with [Conflict Recovery](Conflict-Recovery): tap Sync on the EC, choose its or CJ's verified record, apply on EC then approve on CJ; re-sign affected checks. If CJ finish is disabled, leave its step 3 open and finish each EC after actual role/event ACK. CJ finishes last at 3/3.

Settings → Connections provides peer diagnostics. Bluetooth role reset uses exact RESET; stops/forgets app-level setup only, preserving records and Android pairing. Full Reset application in Advanced is destructive; export a verified backup before either. Do not reset as ordinary reconnect.

TBA empty? Check the Internet status and named import error; the selected event is reused. Missing battery ending voltage? Drive can advance after final approval, but Electrical must record the earlier return before its next sign-off.

Imported Scout data stale? Export current confirmed Scout JSON and import in Grid's Match scouting. No cross-app Bluetooth. [Detailed fixes and checklist](https://github.com/Team6344/JiggaGrid/blob/main/docs/SYNC.md#6-troubleshooting) · [File transfer](https://github.com/Team6344/JiggaGrid/blob/main/docs/SCOUTING-TRANSFER.md).
