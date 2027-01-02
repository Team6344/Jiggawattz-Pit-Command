# Beginner guide quality review — January 1, 2027

Revision after coach feedback. The candidate APK is unchanged. This is a self-review and
simulated walkthrough, **not** a claim that a real novice student or physical Bluetooth
fleet has already validated the manual.

## Walkthrough: could a high-school student start from four fresh tablets?

| New-reader question | Where to find the answer | Check |
|---|---|---|
| Which APK, how do I install and which files do I need? | SYNC.md fresh install; Operations Manual beginning; bundled practice CSV and inventory template | Installation and file transfer described with Android labels; physical Android install/picker still requires a test. |
| Which devices pair, when and how do I know? | SYNC.md A; star topology diagram; one-page setup checklist | Pair all three ECs manually to CJ first. Pairing and in-app approval explicitly separate. Actual Android pairing not simulated as success. |
| What do I tap and where does the CJ stop? | Setup guide, full 0/3 → 3/3 screenshot sequence | Actual signed bundle UI test: start CJ, fill event, import sample practice CSV with app import confirmation, create roster via UI, resume wizard, start CJ, keep finish disabled. Each EC requests; each role/ACK is simulated by native mock; Finish CJ enabled only with three ready. |
| My three ECs are waiting; what does approved mean? | CJ approval and EC four-check pages, troubleshooting table | Actual signed UI screenshot captured while approved but awaiting sync; exact distinct role and received-confirmed checks. |
| Two edits offline: what should I keep? | Sync conflict chapter, decision diagram, explicitly labeled illustration of EC/CJ prompts | Native code examined for Conflicting edit, Keep this/other, Review conflict choices / Apply, CJ Approve conflict resolution / Apply, cancel/timeout behavior. Model test verifies divergent same demo battery from common baseline, selected verified value and third-EC convergence. Physical dialog/radio exercise pending. |
| How do I place and draw robots? | Field Planning Guide, 7 steps and captured controls | Exact signed UI: opened lower field preview; assigned all six driver stations including our example at R2; selected Us/partners/opponent, placed/rotated, drawn paths, Undo/Redo, back/reopen, selected read-only history; mentor image import and restore bundled field tested in browser. Both landscape and portrait. |
| Can I play a first practice and change event afterward? | Three-match rehearsal, Admin event transition, practice CSV | Full model suite and signed-bundle browser checks for handoff, checklist parity, inventory and health at four sizes. New model fixture proves remove old matches under old event, sync empty queues to all ECs, then new event; stale EC correctly refused. |
| How do I recover when a step fails? | SYNC troubleshooting, conflict special cases, coach backup/event change | What to do/expected state described; capture connection log before reboot, avoid ordinary reset, protect pending returns, retain local exports. |
| Is the guide readable on paper and screen? | 40-page indexed manual with PDF bookmarks, separate 22-page Setup & Sync and seven-page field guide, seven role sheets, one-page setup checklist and workflow poster | Verified pages contain text, rendered and visually reviewed whole manual and key pages, checked local Markdown links/anchors and Wiki link destinations. Actual screenshots both orientations; diagram/illustration status labeled. |

## Second pass conclusions

A student can use the written materials to set up and rehearse without needing to know
what CJ or EC means beforehand. The critical process is now explicitly ordered:
Android first, CJ start and wait, EC request/approve/confirm/finish one at a time,
CJ finish last, verify current records. The printable checklist provides a place to
track each physical tablet as it joins. The detailed guide is deliberately separated
from short role-specific handouts so students do not have to read all pages before each match.

The remaining validation is on real hardware: Android pairing/permission and native
dialog screens, actual CJ + three ECs, student-led setup without the coach narrating,
physical conflict/reconnect, sample file transfer, actual Battery Beak, and endurance.
The coach approved publication January 2 after a four-tablet connection endurance trial. The novice rehearsal remains unverified; record results and revise the guides if needed.
