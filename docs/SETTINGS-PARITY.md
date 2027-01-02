# JiggaSuite · Shared settings conventions (JG 2027.1.1 / JS 2027.1.0)

Shared shell blue-grey #232b46, title #27334f, section cards #1b2237 and
boundary #52617f. Persistent title and Close action distinguish Settings
from operational views, with two columns in landscape, stacked groups at
narrow widths. Keep existing navy/orange brand and touch sizes.

| Group | Common behavior | Grid-specific behavior |
|---|---|---|
| Tablet identity & role | saved name, setup wizard | CJ/EC and assigned pit role |
| Connections | modes, peers, explicit approval, auto-sync/status | three Conduits, CJ diagnostic log |
| Display | adjustable touch size and idle dimming | card status and orientation |
| Event & public data | event, local optional TBA key | team number, schedule, local TXT key import, Internet status, role checklists |
| Files & backup | export/import backup | battery CSV, schedule import; separate Battery Health and Pit Inventory exports |
| Advanced | typed full app reset | test date |
| About & licenses | local license notices | PitBeacon attribution |
| Additional Grid groups | | Alerts, Offline readiness |

Ordinary settings save on committed edits. No redundant Save buttons.
Changing connection mode and approval, key removal, and destructive operations
require explicit confirmation. Android system screens/pickers remain separate.

**Bluetooth role reset** (Connections, exact `RESET`) clears app-level local
Bluetooth mode, chosen peer, approvals/setup assignments and diagnostics
only. The same guarded Lab action is now available in production.
It requires the active app, Settings and bundled document, and is refused
without the exact typed confirmation. Does not modify pit records, Android
bonds, identity, keys, display settings, other apps or other tablets.
Reconfigure and approve roles explicitly. **Reset application…** (Advanced,
exact `RESET`) erases this app's private data on Android; export a verified
backup before proceeding. Do not conflate the two actions.

The Bluetooth count is green only when all three distinct expected Conduits
are connected/current. Native status—not UI guesses—controls color. See
[SYNC.md](SYNC.md) for details. No Grid↔Scout bridge; file transfer only.
