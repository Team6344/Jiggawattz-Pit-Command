"""Generate printable JiggaGrid 2027.1.1 student/coach guides from actual UI screenshots.
Usage: python3 docs/tools/generate_release_guides.py
Requires reportlab and Pillow. No network or secrets.
"""
from pathlib import Path
from xml.sax.saxutils import escape
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import letter, landscape
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from PIL import Image
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/"docs/release-assets";OUT.mkdir(exist_ok=True)
SHOTS=ROOT/"docs/screenshots";LOGO=ROOT/"public/yale-jiggawattz.png"
NAVY=HexColor("#1b2237");ORANGE=HexColor("#ea7916");INK=HexColor("#172039");MUTED=HexColor("#52617f");LIGHT=HexColor("#e7edf5");BLUE=HexColor("#2169b0");GREEN=HexColor("#297943")
def fit(c,path,x,y,w,h):
 with Image.open(path) as im: iw,ih=im.size
 ratio=min(w/iw,h/ih);sw,sh=iw*ratio,ih*ratio
 c.drawImage(str(path),x+(w-sw)/2,y+(h-sh)/2,width=sw,height=sh,mask="auto");return sw,sh
def para(c,text,x,y,w,size=11,leading=15,color=INK,bold=False):
 style=ParagraphStyle("body",fontName="Helvetica-Bold" if bold else "Helvetica",fontSize=size,leading=leading,textColor=color,spaceAfter=0)
 q=Paragraph(text,style);_,h=q.wrap(w,2000);q.drawOn(c,x,y-h);return y-h
def header(c,title,subtitle,page,land=False):
 W,H=landscape(letter) if land else letter
 c.setFillColor(NAVY);c.rect(0,H-80,W,80,fill=1,stroke=0)
 c.setFillColor(white);c.roundRect(28,H-70,62,60,7,fill=1,stroke=0);fit(c,LOGO,32,H-66,54,52);c.setFont("Helvetica-Bold",23);c.setFillColor(white);c.drawString(101,H-37,"Jigga")
 c.setFillColor(ORANGE);c.drawString(101+c.stringWidth("Jigga","Helvetica-Bold",23),H-37,"Grid")
 c.setFillColor(white);c.setFont("Helvetica",10);c.drawString(102,H-54,"YALE JIGGAWATTZ  |  FRC TEAM 6344  |  2027.1.1")
 c.setFillColor(ORANGE);c.rect(0,H-83,W,3,fill=1,stroke=0)
 y=H-104;y=para(c,escape(title),36,y,W-72,21,25,INK,True)-4
 y=para(c,escape(subtitle),36,y,W-72,10.5,14,MUTED)-12
 c.setStrokeColor(LIGHT);c.line(36,39,W-36,39);c.setFont("Helvetica",9);c.setFillColor(MUTED)
 c.drawString(36,25,"JiggaGrid 2027.1.1 • Team 6344 • Practice examples / check actual conditions")
 c.drawRightString(W-36,25,str(page))
 return W,H,y
def steps(c,items,y,w,x=36,size=11,leading=14):
 for i,t in enumerate(items,1):
  c.setFillColor(ORANGE);c.circle(x+9,y-9,8,fill=1,stroke=0);c.setFillColor(white);c.setFont("Helvetica-Bold",9);c.drawCentredString(x+9,y-12,str(i))
  y=para(c,t,x+24,y,w-24,size,leading)-8
 return y
def alert(c,text,x,y,w):
 h=para(c,text,x+10,y-8,w-20,10,13,INK,True);# use top rule rather than dense block
 c.setStrokeColor(ORANGE);c.setLineWidth(3);c.line(x,y-2,x,h-5);return h-12
def block_page(c,title,subtitle,items,shot=None,alerttext=None,page=1):
 c.bookmarkPage("page-"+str(page));c.addOutlineEntry(title,"page-"+str(page),0,False)
 W,H,y=header(c,title,subtitle,page);w=W-72
 y=steps(c,items,y,w)
 if alerttext:y=alert(c,alerttext,36,y,w)
 if shot:
  avail=y-62
  if avail<80:raise RuntimeError(f"Page {page} screenshot space too small: {avail}")
  fit(c,SHOTS/shot,36,54,w,avail)
 if y<53:raise RuntimeError(f"Page {page} overflow at {y}")
 c.showPage()
sections=[
 ("Start here","Coach setup • one Central Junction and three Energy Conduits",[
  "Install the <b>same production version</b> on all tablets. Export and verify backups before upgrades. The 2027.1.0 signing certificate matches 2027.1.1; 2.0.0 needs the documented one-time migration.",
  "Pair each Conduit directly with the Junction in Android. Do not pair Conduits to each other. Grant Nearby devices permission.",
  "At CJ, open Setup wizard: name tablet, set team/event, import schedule, prepare battery roster and start the Junction.",
  "Approve known Conduits individually as Mechanical, Electrical and Programming. Finish setup only once all three have received configuration and are current.",
  "Conduits receive event, match schedule and role from CJ. Do not independently select an event."],"setup-detail-cj-3ready.png","Use the same build throughout the deployment. Lab and production cannot exchange records."),
 ("Read the Event Desk","One actual check list • orange pending, blue crew ready, green final approval",[
  "Confirm your match, alliance and current role. Event Desk mirrors the lower role panel's exact configured task names and states.",
  "Perform every physical check before ticking its box. The final required check prompts for initials; cancel leaves approval pending.",
  "At CJ, blue means Mechanical, Electrical and Programming are signed. Green means the separate final Drive sign-off is recorded.",
  "Sync color is independent: gray stopped/local, orange reconnecting, blue syncing, red error, green confirmed current. A green local role is not proof of remote receipt.",
  "If an affected check changes, correct the work and re-sign. Never bypass an inspection using Admin."],"role-drive-1280x800.png","The app records your checks; it does not replace official inspection or event instructions."),
 ("Mechanical","Inspect the robot, bumper color and guarding",[
  "Check current match and alliance. Inspect the actual robot using the team's configured Mechanical checklist.",
  "Check tasks in Mechanical or Event Desk; the two views are the same records.",
  "Enter initials and confirm sign-off after all assigned tasks are complete.",
  "If damage is found after approval, clear the affected check, tell Drive, correct and re-sign.",
  "Open Pit Inventory to record parts used; open the local 3D model to view CAD if configured."],"role-mechanical-1280x800.png",None),
 ("Electrical • match workflow","Starting voltage, outgoing return, and next sign-off",[
  "Select a physically charged, eligible Ready battery. Measure actual start voltage, enter it and tap <b>Assign to Q…</b>.",
  "Complete configured Electrical tasks and all pending previous returns, then sign using initials.",
  "After the match, measure the outgoing pack's actual ending voltage before placing it on a charger. Verify the match and battery label, enter it and tap <b>Return to charger</b>.",
  "Drive may advance before you finish the return. Your next Electrical sign-off waits for every prior return; do not invent a voltage.",
  "After charging is confirmed, mark an eligible pack Ready. Release unused only if the pack genuinely did not run."],"role-electrical-600x960.png","A missing ending reading never authorizes reusing the reserved pack."),
 ("Electrical • Battery Health","Record actual CTR Electronics Battery Beak data",[
  "Open Electrical → Battery Health and select the named pack.",
  "Only test a fully charged, rested battery off the charger. Use the same CTRE Beak chemistry/capacity settings and consistent conditions. Ask a mentor about damaged packs.",
  "Record the measured resistance with its unit, SOC (even above 100%), unloaded voltage, 1 A and 18 A voltage, and Good/Fair/Bad. Leave unavailable optional fields blank.",
  "Use View graphs & test history. Rising resistance or falling loaded voltage may suggest decline; separate match readings show start/end and pending returns.",
  "Admin records first-use year, reviews tests and classifies Competition, Practice only, Needs testing or Retired. Bad holds until a physical non-Bad retest and explicit review. RETIRE requires reason and typed confirmation."],"battery-trends-1280.png","SOC is a reported charge estimate, not measured battery capacity. Do not infer safe service from a single reading."),
 ("Programming","Drive test and review software changes",[
  "Confirm match and alliance. Check each configured Programming task after actual completion.",
  "Record relevant programming changes or open review items. Notes are not match approvals.",
  "Enter initials and confirm sign-off. Verify the Junction received your actual signature.",
  "If software changes or a test fails afterward, clear the affected check, notify Drive, retest and re-sign."],"role-controls-1280x800.png",None),
 ("Drive Team","Final approval and advance",[
  "Confirm match, lineup and official queue. Open the field planner for starting positions and routes; previous plans remain in history.",
  "Complete configured Drive checks, including starting position and autonomous selection if present.",
  "Review all three crew signatures and the measured assigned battery. Confirm final Drive approval with initials.",
  "After the match, choose Match complete → next → Complete & next match. You can advance even if the outgoing pack's end voltage is pending.",
  "Tell Electrical about pending returns; verify the next match and new readiness tasks."],"field-guide-alliance-1280x800.png","Always follow official queue and inspection instructions."),
 ("Pit Inventory","Mechanical, Electrical and Admin",[
  "Students prepare the stock spreadsheet with Part Name, Part Number, Category, Location, Quantity, Minimum Stock. Use the supplied Excel or CSV template.",
  "Admin on CJ imports CSV / Excel, reviews add/skip preview and confirms. Re-import does not reset existing stock.",
  "Search the part and record actual Used 1, Use…, Restock or Return. Orange means low; red means out of stock or count review.",
  "If separate offline uses create a count discrepancy, physically count the bin. Admin corrects with a reason.",
  "Review movement history and export stock/movement CSV. Inventory does not block sign-off."],"inventory-1280.png",None),
 ("Admin & data","Configure team checklists, public data and backups",[
  "Settings → Event & public data → Role checklists: edit/add/remove/reorder and review changes. Changes apply to untouched future matches, preserving active/completed records.",
  "Optional TBA: import the read-only TXT key or paste it, select the event once, and import when Internet is available. Read any explicit import error.",
  "Settings → Files & backup: export and verify JSON and battery history before clearing an event. Battery Health CSV retains Beak data; match graph uses retained match records.",
  "Import confirmed Scout JSON via USB/local file to Match scouting; no live cross-app Bluetooth link. Credentials, local CAD/field images and pairing settings are not in backup.",
  "Only use typed RESET on intentionally chosen actions, after verifying backups. Bluetooth role reset preserves records; full reset deletes private app data."],"checklists-1280.png","Admin is a selectable workflow mode, not an authenticated security boundary."),
 ("Rehearse and recover","Coach release acceptance remains a physical test",[
  "Run all four tablets together. Confirm actual initials, checklist labels, event, measured battery and sync after each practice step.",
  "Disconnect each Conduit, change roles independently, reconnect and verify conflict/recovery. Capture diagnostics if a connection stalls.",
  "Try Drive advancement with previous return pending and verify the next Electrical approval is gated. Test Beak, inventory import, return/export and backup on actual devices.",
  "Check native Android picker/USB, upgrade, dim/wake, orientation and event-length endurance. Do not claim fixture browser tests are physical RF validation.",
  "If anything fails, use a manual checklist and confirm actual records. Follow official rules and mentor instructions."],"grid-settings-600x960.png",None)
]
# New-reader sequence: explicit physical setup, then role work, then conflict recovery.
first_time=[
 ("Before you touch a tablet","What you need and which tablet does what",[
  "Gather four charged Android 9+ tablets, the same approved JiggaGrid APK, a coach, a data cable or USB drive, and a schedule.",
  "Label one GRID-CJ (Central Junction; coach/Drive), three GRID-MECH, GRID-ELEC and GRID-PROG (Energy Conduits or ECs).",
  "The CJ owns the event, schedule, assignments and checklists. The three ECs send saved crew records through the CJ, not directly to each other.",
  "For a first practice, use the supplied <b>JiggaGrid-PRACTICE-6344.csv</b> (three fictitious matches), approved test packs and sample inventory. Keep competition records separate."],"../diagrams/bluetooth-topology.png","No internet is required for local Bluetooth. Only optional online TBA/public results need Internet."),
 ("Install JiggaGrid and copy the schedule","Fresh tablet • do not open JiggaGrid until Android pairing is complete",[
  "Ask the coach for the approved production APK from the team's GitHub Releases. The same version must be on each tablet.",
  "Connect each tablet to a computer with a data USB cable, unlock it and choose File transfer if prompted. Copy the APK and practice CSV to Downloads. A USB-C flash drive with Files is another option.",
  "Open Android Files → Downloads → tap the APK → Install. If the trusted file manager needs permission to install unknown apps, ask the coach, allow it only for installation, and disable afterward as appropriate.",
  "Verify Android Settings → Apps → JiggaGrid → App info shows the approved version. Clean production icon is JiggaGrid, not the orange LAB ribbon. Repeat for all four.",
  "For upgrades, export/verify backups before installing. 2027.1.0 uses the same signer; 2.0.0 requires coach-supervised migration. Never uninstall a data-bearing copy to force an install."],None,"No Google account or Play Store needed. APK and CSV must be from trusted, coach-approved sources."),
 ("Pair all three ECs manually in Android","Do this first — not inside JiggaGrid",[
  "Leave JiggaGrid closed. On CJ and the first EC open Android Settings → Connected devices / Bluetooth → Pair new device. Turn Bluetooth ON. Menus vary by Android version.",
  "On CJ choose the first EC's Android name. Confirm matching PIN/pair request on both screens. Check that it appears in Saved/Paired devices on CJ.",
  "Repeat from the CJ with GRID-ELEC and GRID-PROG. If their Android names are identical, identify/rename them or pair one at a time.",
  "On each EC verify CJ is saved; on CJ verify all three are saved. A paired device can be temporarily disconnected before the app opens.",
  "If pairing fails, keep both nearby, check exact names and Bluetooth ON, reboot both affected tablets and retry. Do not randomly pair ECs to each other."],"../diagrams/bluetooth-topology.png","Android pairing and JiggaGrid approval are two separate steps."),
 ("Wizard roadmap","Keep the sequence in front of you while switching between tablets",[
  "Android pairing is complete. Start with the CJ wizard and stop at step 3.",
  "Set up Mechanical EC, approve it on CJ, check confirmed configuration, then finish the EC. Repeat for Electrical and Programming.",
  "Finish the CJ last after confirming all six checks and 3/3 ready."],"../diagrams/setup-sequence.png",None),
 ("CJ wizard: choose the identity","Open the app on GRID-CJ only",[
  "Open JiggaGrid. Fresh installs show Setup wizard. If not, tap Settings → Tablet identity &amp; role → Setup wizard.",
  "Under Tablet role select <b>Central Junction</b>. Name it GRID-CJ, tap Next. Allow Nearby devices/Bluetooth if prompted.",
  "Expect step 2, Event configuration. Leave all EC apps closed for now."],"setup-detail-cj-identity.png",None),
 ("CJ wizard: save the event","We configure the event on the CJ only",[
  "Enter your actual team number; practice uses 6344. Type PRACTICE · REBUILT in Competition event name, leave TBA event code blank for offline practice.",
  "Choose Admin (all roles) as Junction pit role for setup. Tap <b>Save event</b> and check the feedback.",
  "For competition enter the actual event name. If online, enter exact TBA event code, import the private read-key TXT or configure/paste your key; tap Load TBA event and check the result. No keys on ECs.",
  "If TBA fails, check the Internet status and error. Use a local schedule when offline. Never assume an empty queue is a valid match list."],"setup-detail-cj-event.png",None),
 ("CJ wizard: import the practice schedule","Offline starting point • three example matches",[
  "Copy the supplied JiggaGrid-PRACTICE-6344.csv into CJ Downloads before this step.",
  "Tap <b>Import match schedule (CSV/JSON)</b>, select Downloads and that CSV in Android Files. Read the Append 3 matches prompt and confirm.",
  "The wizard count must say 3 matches. If 0, check the file name, import confirmation and error. Do not continue with an empty schedule.",
  "In a real event use the actual schedule from TBA or local CSV/JSON; don't import this practice file into the live event."],"setup-detail-cj-schedule.png",None),
 ("CJ wizard: register your batteries","The roster intentionally pauses the wizard",[
  "Tap Prepare battery roster. The wizard closes temporarily; if prompted, allow Admin role so you can register names.",
  "On dashboard select lower Electrical panel, tap <b>Manage roster</b>. Under Register battery names, type one pack name per line and tap <b>Add to roster</b>.",
  "Check each pack appears. Only mark eligible packs Ready after verifying physical charge. Do not enter fabricated real readings.",
  "Tap Settings → Tablet identity &amp; role → Setup wizard; step 2 resumes. Verify 3 matches and the names/count; choose Drive Team if desired and Save event."],"setup-guide-roster-600x960.png",None),
 ("CJ wizard: Start Junction — then STOP","Do not finish the Central Junction before the Conduits",[
  "On step 2 tap <b>Start Junction</b>. Ensure Bluetooth permission is granted and radio enabled.",
  "Expect step 3, Ready for competition. Junction running is green; with no ECs joined the count is 0/3 Conduits ready.",
  "Leave CJ wizard open and keep CJ physically nearby, powered and foreground. Its Finish setup is disabled until 3/3 distinct crew ECs are paired, approved, connected and configuration-ready.",
  "Finish later is only a pause; it does not mean finished. If used, reopen Setup wizard and return to this final checklist."],"setup-detail-cj-waiting.png","The next steps alternate between the EC and CJ."),
 ("Mechanical EC: identify it","Go to the first client tablet while leaving the CJ wizard open",[
  "Pick up the physical GRID-MECH tablet. Open JiggaGrid and its Setup wizard.",
  "Select <b>Energy Conduit</b>, enter GRID-MECH as its tablet name and tap Next. Allow Nearby devices if asked.",
  "You should see step 2, Connect to Junction. No event, team, schedule or API key belongs on an EC."],"setup-detail-ec-identity.png",None),
 ("Mechanical EC: request approval","Select the Android-paired Junction",[
  "Open the Paired Junction dropdown and select the actual CJ's Android device name. If absent, go back to Android Bluetooth and verify it was paired to CJ.",
  "Tap <b>Request approval</b>. Leave this EC at step 3 Ready for competition; it waits for Junction approval and configuration.",
  "Return to CJ. Do not choose another EC as the Junction."],"setup-detail-ec-connect.png",None),
 ("CJ: approve the Mechanical EC","Back on the CJ's already-open wizard",[
  "Scroll the Approve tablets list and find the verified GRID-MECH Android/advertised name. Select Mechanical under Role.",
  "Tap <b>Approve</b>. In the confirmation, check the matching identity and role, then confirm.",
  "Approved · awaiting sync means permission was granted, not that the EC has received its event. Keep both apps open and wait."],"setup-detail-cj-approve.png",None),
 ("EC: wait for confirmation, then finish","Do not confuse approval with connected and current",[
  "On GRID-MECH wait for four green checks: Junction selected, Assigned role: Mechanical, correct practice event and 3 matches, and Configuration received and synced.",
  "Only after those four checks turn green, tap <b>Finish setup</b> on the EC. Verify Mechanical dashboard/current Q1.",
  "On CJ the peer should show Ready and the checklist 1/3 Conduits ready. Leave the Mechanical EC app open."],"setup-detail-ec-ready.png",None),
 ("Repeat for Electrical and Programming","Two more ECs; each uses only one distinct assigned role",[
  "On GRID-ELEC choose Energy Conduit, name it, select paired CJ and Request approval. On CJ select Electrical, Approve and confirm.",
  "Wait for Ready on CJ and four green checks on GRID-ELEC; finish Electrical EC. Expect 2/3 at CJ.",
  "Repeat on GRID-PROG with Programming role. Finish Programming EC only after confirmed configuration.",
  "All three EC apps remain foreground/connected. Do not assign two ECs the same crew role."],"setup-detail-cj-2ready.png",None),
 ("Finish the CJ LAST","Every checklist row must be green",[
  "On CJ verify: Team and event configured, at least one match loaded, Junction pit role selected, Battery roster populated, Junction running, and 3/3 Conduits ready.",
  "Verify each distinct Mechanical, Electrical and Programming EC is Ready. Only now tap <b>Finish setup</b> on CJ.",
  "On the four dashboards confirm matching event and Q1, correct role, green current Sync (CJ 3/3 Connected; EC Synced).",
  "If Finish is disabled, read the non-green row and fix it; do not reset or skip with Finish later. See troubleshooting later in this manual."],"setup-detail-cj-3ready.png",None),
]
sync_pages=[
 ("What sync does","Bluetooth is two-way; the CJ redistributes saved changes",[
  "Each tablet saves its data locally. If an EC loses range, its saved work remains and it shows the last received event/match.",
  "When connected, EC and CJ exchange changes and acknowledge durable records. The CJ passes current records to other ECs. Other ECs do not communicate directly.",
  "CJ owns setup/event/schedule, templates, approvals, catalogue and mentor health designation. Role checks and signatures, battery readings, Beak tests, inventory movements and field coordinates sync.",
  "Android pairings, local tablet preferences, TBA keys, CAD/field images, public-data caches and Scout copy stay local. Use the identical custom field image on any tablet needing the plan."],"../diagrams/bluetooth-topology.png",None),
 ("Read the Sync button","Do not confuse crew approval with confirmed data",[
  "<b>Gray:</b> local/stopped, not confirmed. On CJ tap Start Junction. On EC verify Automatic sync ON.",
  "<b>Orange:</b> reconnecting or waiting for current acknowledgment. Bring EC into range; finish text entry or drawing. Wait for retries.",
  "<b>Blue:</b> Syncing. Let the exchange finish. <b>Red:</b> error/conflict; inspect the exact message.",
  "<b>Green:</b> confirmed current; CJ needs all three ECs current. A green local role does not prove that CJ has received initials.",
  "Tap CJ count for Connections; tap Sync on an affected EC for manual sync. CJ automatically starts foreground unless deliberately stopped. EC retry backoff caps around 15 seconds; radio conditions vary."],"setup-guide-cj-complete-1280x800.png",None),
 ("Offline edits: automatic merge or conflict?","Understand which problem you have before touching Reset",[
  "If Mechanical checks guarding offline and Electrical records its own battery/role data offline, the separate role sections can merge on reconnection. Verify both actual updates on CJ.",
  "If two authorized tablets change the same record differently after a common revision, auto-sync pauses for the affected link; neither version silently wins.",
  "If two Conduits edit concurrently, the first can reach CJ; the second compares its record with CJ's saved version. Tablet-to-tablet direct pairing is unnecessary."],"../diagrams/sync-conflict-flow.png","Do not continue using a disputed record until the mentor confirms it."),
 ("Conflict recovery: the EC steps","Do not guess which edit is correct",[
  "Stop editing the disputed item. Bring affected EC close to CJ; keep both apps foreground. Tell mentor and close/save any text editor.",
  "On the <b>affected EC</b>, tap Sync (red Conflict: tap Sync / Sync error). Read the native Conflicting edit (1/N) dialog.",
  "<b>THIS TABLET</b> means the EC you hold; <b>OTHER TABLET</b> means CJ. Identify the exact item or role section and compare both displayed values.",
  "Choose <b>Keep this</b> only when EC's whole disputed record is verified correct; <b>Keep other</b> only when CJ's is correct. Cancel if unsure. Review each conflict separately.",
  "Example: a practice pack is Charging on EC and Ready on CJ. If mentor physically confirms Charging, choose Keep this on EC. Never decide by which tablet is newer."],"../diagrams/conflict-ec-dialog.png","The choice applies to the disputed complete record or role section, not all other records."),
 ("Conflict recovery: approve on both devices","After choosing the correct record on the EC",[
  "On EC read Review conflict choices, including changes to each tablet and number resolved. Tap Apply only when correct.",
  "Now look at CJ. Read the native Approve conflict resolution dialog and the chosen values. If correct, tap Apply on CJ too; cancel if not.",
  "Wait for Sync complete · both tablets up to date and green Sync. Verify actual values on EC and CJ, then verify other ECs receive current data.",
  "Reperform affected real checks and sign with fresh initials; confirm final Drive approval again as required. A successful manual exchange clears the conflict pause if Automatic sync was ON.",
  "If the error instead says prior event, schedule, checklist/catalogue mismatch or ineligible pack, preserve all records. Ask coach to reconcile; generic Keep this/other may not be available."],"../diagrams/conflict-confirm-dialogs.png","Cancel an unclear choice. Never invent a voltage, change an EC event, delete records or use reset to force sync."),
 ("Connection troubleshooting","A first-time operator's recovery checklist",[
  "CJ stopped? Keep it foreground and tap Start Junction. EC CJ missing? Check Android saved pair, Bluetooth ON and Nearby devices permission.",
  "Approved but awaiting sync? Keep both apps open; check exact role and CJ version. CJ Finish disabled? Read the failed checklist row and finish the missing EC first.",
  "Orange/reconnect? Move tablets close; EC Automatic sync ON, close edit/drawing dialog, wait. Green local crew but missing on CJ? Confirm current match and tap EC Sync.",
  "Before rebooting, use Settings → Connections to note name, role, last check/sync/attempt, error. CJ Connection test / log → Export test log (CSV). Save unfinished work.",
  "Fully restart the two affected tablets, open CJ first then EC, verify actual data. If still not reliable, call a mentor and use paper. Do not Reset as an ordinary reconnect."],"grid-settings-600x960.png",None),
]
field_pages=[
 ("Field planning: open the full-screen view","Drive Team on the CJ; fictional Q1 example",[
  "Verify the current match and alliance in Event Desk. In the lower Drive Team panel tap the field preview image ('Tap to plan alliance starting positions and paths').",
  "The full-screen view shows the match and alliance in the title. Select Current · Q1, not Saved · Q1.",
  "If you cannot find the image, check you are Drive Team or Admin and have an upcoming match. Use landscape for a larger field view."],"field-guide-open-1280x800.png",None),
 ("Field planning: six driver stations","Do not assume Team 6344 is station 1",[
  "Tap Assign stations (or Stations if populated). TBA imports normally fill published stations; manually entered schedule may need assignment.",
  "Select the correct teams in Blue 1–3 and Red 1–3 from the official lineup. For this example Red 1=4391, Red 2=6344, Red 3=6120; Blue 1=4395, 2=11505, 3=3098.",
  "Tap Save stations. If a duplicate warning appears, choose each team exactly once. Bundled field highlights our own numbered station."],"field-guide-station-detail.png",None),
 ("Field planning: place and turn our robot","Set start is a position; Draw path is the route",[
  "Tap Us · 6344. Tap <b>Set start</b>, then touch the agreed position on the field (not the station label). A colored square appears.",
  "Tap left or right 15° rotation buttons to face the chosen direction. The dark triangle marks the front and 0° faces field top.",
  "To move the start, select Set start and tap a new position. Only the chosen robot moves. Each finished edit saves automatically; don't look for a Save button."],"field-guide-place-1280x800.png",None),
 ("Field planning: draw alliance paths","Use the three team buttons to edit the robots separately",[
  "With our robot selected, tap <b>Draw path</b>. Touch the field and drag a route through the agreed waypoints; lift your finger to save the colored line. A single tap is not a path.",
  "Select Partner 1, Set start, place and rotate it, then Draw path and drag. Repeat for Partner 2. Verify all three colored squares and paths.",
  "To replace a path, select that robot and Draw path again; a new completed drag replaces its previous path. If you change the start, recheck/redraw the route."],"field-guide-alliance-1280x800.png","These are strategy sketches, not executable robot paths or an official inspection."),
 ("Field planning: opponents and mistakes","The other alliance stays optional",[
  "Tap Opponents. Select an opponent team button, then Set start, rotate and Draw path. Opponents use dashed outlines/lines. Your alliance remains visible.",
  "Tap Alliance to go back to your own team buttons. Compare routes, not imagined certainty about opponents.",
  "Undo/Redo step through up to 30 saved edits for the current match. Clear robot affects the selected one only; Clear plan requires confirmation and can be undone.",
  "Each completed edit saves automatically. Tap Back. If a remote plan changes, review before drawing again."],"field-guide-opponents-600x960.png",None),
 ("Field planning: sign, advance, review history","Current versus Saved plans",[
  "Tap Back. Verify actual starting position and autonomous selection with Drive Team, tick configured Drive tasks, review three crew signatures and measured battery, then confirm final approval with initials.",
  "If you edit stations/plan later, recheck and re-sign if needed. Drawings do not certify the actual robot.",
  "After match, tap Match complete → next → Complete &amp; next match. The new match has its own empty plan.",
  "Tap field again, select Saved · Q1 to review the old plan (read-only). Switch back to Current · Q2 to edit the new match."],"field-guide-history-1280x800.png",None),
 ("Field planning: coach imports the right season image","The bundled 2026 REBUILT field is for practice",[
  "Obtain the correctly licensed current season PNG/JPEG/WebP image (up to 6 MB) and copy it to CJ Downloads.",
  "As Admin on CJ, open lower Drive Team panel, tap Import field image, select the file, and wait for Field image saved locally. Return to Drive Team role if needed.",
  "Custom-field station locations and scale are not calibrated. Verify actual field dimensions and team station order separately.",
  "Field image bytes stay local; if a plan says saved field image unavailable, import the matching original file on that tablet. Do not clear the plan just because the image is missing. Retain image copies."],"field-guide-import-1280x800.png","Field coordinates sync, field image pixels do not. Keep the season field file with the event backup."),
]
event_change=("Coach: switch from practice to competition","Don't reset, and don't change event name while ECs retain old matches",[
 "Gather all four tablets, sync old records and resolve conflicts. Return used packs or release genuinely unused packs. Save backups: Settings → Files &amp; backup → Export backup; export battery-history CSV and health/inventory exports as appropriate.",
 "Copy and verify the files off tablet. Keep local field/CAD files and private keys separately. Do not remove matches until the coach has the real backup.",
 "As Admin/Drive at CJ, scroll Event Desk → Match queue and Remove each old match after confirmation, keeping the OLD event name. Let all removals sync.",
 "Wait for current Sync and verify zero matches on all four tablets. Reconnect any offline EC; resolve its old records before moving on.",
 "Now reopen CJ Setup wizard, save the NEW event, import the real schedule once, verify correct roles/current match and 3/3 acknowledged configuration. Old voltage history is in backup/CSV; Beak and inventory records remain."],None,"Never restore an old backup over live competition records. An EC with an old event can trigger protective conflict; do not reset to bypass it.")
drill=[
 ("First practice: matches Q1–Q3","Use the supplied fictional CSV and four real tablets",[
  "Q1: Electrical selects measured Ready pack; Mechanical and Programming complete actual checks; all three sign. Drive sketches the plan, verifies actual signatures and battery, then signs. After match Electrical returns pack, Drive advances.",
  "Q2: repeat checks and approval; this time Drive advances to Q3 before the prior ending reading. Electrical sees Battery return required for Q2, and cannot sign Q3 until it enters the actual prior return and current prerequisites.",
  "Q3: after a role signs, clear an affected check, correct/re-check and enter fresh initials. Verify final Drive approval needs review.",
  "Use a disposable practice record for the different-edit and same-record conflict exercise with a mentor. Reconnect, resolve, verify both tablets and re-sign as needed."],"role-drive-1280x800.png","Keep fictional training data separate from real competition records. Follow the release acceptance checklist on actual hardware."),
 ("Before competition: extra tools and backup","Coach confirms the device and data workflow",[
  "Use Pit Inventory to import the actual template CSV/XLSX at CJ, verify crew received inventory, try Used 1/Return/Restock and export records.",
  "Use the CTR Battery Beak on a charged, rested test pack to record actual readings and graph. Verify first-use year, review classifications and use a demo record only to exercise retirement.",
  "Export CJ JSON and relevant battery, inventory and health CSVs; copy to separate storage and verify the files. Test restore only with disposable practice data.",
  "Run the full four-tablet endurance, picker/USB, recovery and production-upgrade acceptance checklist. If unsure about anything, use paper and ask mentor."],"inventory-600.png",None),
]
# Link the original role-specific pages and expand the Drive path.
# Table of contents is generated from actual sequence; numbered pages match print output.
full_sections=first_time+[sections[1]]+sync_pages+[sections[2],sections[3],sections[4],sections[5],sections[6]]+field_pages+[sections[7],sections[8],event_change]+drill
manual=canvas.Canvas(str(OUT/"JiggaGrid-2027.1.1-Operations-and-Training-Manual.pdf"),pagesize=letter)
manual.bookmarkPage("page-1");manual.addOutlineEntry("Contents","page-1",0,False)
W,H,y=header(manual,"Operations & training manual","New to JiggaGrid? Start at page 2, then follow your role or use the troubleshooting section.",1)
groups=[("Install & first-time setup",0),("Read the Event Desk",len(first_time)),("Bluetooth Sync & conflict recovery",len(first_time)+1),("Student role guides",len(first_time)+1+len(sync_pages)),("Full-screen field planning",len(first_time)+1+len(sync_pages)+5),("Pit Inventory & Admin",len(first_time)+1+len(sync_pages)+5+len(field_pages)),("Hands-on practice & acceptance",len(full_sections)-len(drill))]
for label,idx in groups:
 top=y
 y=para(manual,escape(label),36,y,W-110,13,17,INK,True)-3
 manual.linkRect("", "page-"+str(idx+2),(36,y, W-36,top),relative=0,thickness=0)
 manual.setFillColor(ORANGE);manual.setFont("Helvetica-Bold",13);manual.drawRightString(W-36,y+6,str(idx+2))
 y-=17
y=alert(manual,"For the offline practice schedule and spreadsheet, use the supplied files in this release package. Setup screenshots are from the signed APK UI with simulated Android Bluetooth acknowledgment, not a physical radio test. A real coach must verify the four actual devices.",36,y,W-72)
fit(manual,SHOTS/"../diagrams/bluetooth-topology.png",36,54,W-72,y-62)
manual.showPage()
for idx,(title,subtitle,items,shot,warning) in enumerate(full_sections,2):block_page(manual,title,subtitle,items,shot,warning,idx)
manual.save()
quick=canvas.Canvas(str(OUT/"JiggaGrid-2027.1.1-Role-Quick-References.pdf"),pagesize=letter)
quick_sections=[sections[2],sections[3],sections[4],sections[5],sections[6],sections[7],sections[8]]
for idx,(title,subtitle,items,shot,warning) in enumerate(quick_sections,1):block_page(quick,title,subtitle,items,shot,warning,idx)
quick.save()
setup=canvas.Canvas(str(OUT/"JiggaGrid-2027.1.1-Setup-and-Sync-Guide.pdf"),pagesize=letter)
for idx,(title,subtitle,items,shot,warning) in enumerate(first_time+sync_pages+[event_change],1):block_page(setup,title,subtitle,items,shot,warning,idx)
setup.save()
field=canvas.Canvas(str(OUT/"JiggaGrid-2027.1.1-Field-Planning-Guide.pdf"),pagesize=letter)
for idx,(title,subtitle,items,shot,warning) in enumerate(field_pages,1):block_page(field,title,subtitle,items,shot,warning,idx)
field.save()
workflow=canvas.Canvas(str(OUT/"JiggaGrid-2027.1.1-Pit-Workflow.pdf"),pagesize=landscape(letter))
W,H,y=header(workflow,"Every match • pit workflow","The four roles work in parallel; Drive gives the final approval.",1,land=True)
def box(x,y,w,h,title,body,fill):
 workflow.setFillColor(fill);workflow.roundRect(x,y-h,w,h,9,fill=1,stroke=0)
 workflow.setFillColor(white);workflow.setFont("Helvetica-Bold",12);workflow.drawString(x+10,y-20,title)
 bottom=para(workflow,body,x+10,y-29,w-20,10,13,white)
 if bottom<y-h+6:raise RuntimeError("Flow text overflow")
def arrow(x1,y1,x2,y2):
 workflow.setStrokeColor(MUTED);workflow.setFillColor(MUTED);workflow.setLineWidth(1.8);workflow.line(x1,y1,x2,y2)
 workflow.line(x2,y2,x2-5,y2+5);workflow.line(x2,y2,x2+5,y2+5)
margin=36;gap=12;cw=(W-72-2*gap)/3;top=y
for i,(t,b) in enumerate([("MECHANICAL","Inspect actual robot. Complete assigned checks, enter initials."),("ELECTRICAL","Measure start and assign eligible battery. Complete tasks and prior returns. Sign."),("PROGRAMMING","Perform actual drive test and software review. Complete tasks and sign.")]):
 x=margin+i*(cw+gap);box(x,top,cw,80,t,b,NAVY);arrow(x+cw/2,top-80,x+cw/2,top-101)
box(margin,top-103,W-72,57,"BLUE · ALL CREW SIGNED","Drive verifies three real signatures, measured battery and its configured checks; enter initials and confirm final approval.",BLUE)
arrow(W/2,top-160,W/2,top-178)
box(margin,top-181,W-72,55,"GREEN · FINAL DRIVE APPROVAL","Follow official queue and inspection instructions. After playing the match, Drive advances after final approval.",GREEN)
workflow.setStrokeColor(MUTED);workflow.setLineWidth(1.8);workflow.line(W/2,top-236,W/2,top-246);
for x in [margin+(W-72-gap)/4,margin+(W-72+gap)/2+(W-72-gap)/4]:
 workflow.line(W/2,top-246,x,top-246);arrow(x,top-246,x,top-256)
box(margin,top-259,(W-72-gap)/2,74,"DRIVE · NEXT MATCH","Open next match even if prior battery return is pending. Verify next match, checks and field plan.",NAVY)
box(margin+(W-72+gap)/2,top-259,(W-72-gap)/2,74,"ELECTRICAL · RETURN PACK","Record exact outgoing match's ending voltage before charging. All pending returns gate next Electrical sign-off.",NAVY)
para(workflow,"<b>Sync separate:</b> orange reconnecting • blue syncing • red error • green confirmed current. Never invent readings or skip actual checks.",36,top-345,W-72,10,13,MUTED)
workflow.showPage();workflow.save()
print("PDF guides created:",*[p.name for p in OUT.glob("*.pdf")],sep="\n")

# One-sheet companion for students to place next to four devices.
check=canvas.Canvas(str(OUT/"JiggaGrid-2027.1.1-Setup-Checklist.pdf"),pagesize=letter)
W,H,y=header(check,"Four-tablet setup checklist","Do not skip stages. Full instructions: Setup & Sync Guide, or Operations & Training Manual.",1)
def tick(c,text,y):
 c.setStrokeColor(MUTED);c.setLineWidth(1.2);c.rect(36,y-12,12,12,stroke=1,fill=0)
 return para(c,text,56,y,W-92,11,14,INK)-8
for line in [
 "Four charged tablets with matching JiggaGrid version, physically labeled GRID-CJ, GRID-MECH, GRID-ELEC, GRID-PROG.",
 "<b>Android first:</b> CJ paired directly to each EC, pairing code confirmed on both screens. No EC-to-EC pairing.",
 "On CJ open JG → Setup wizard → Central Junction. Name, Next; team/event/role, Save event, import schedule, add battery names.",
 "CJ Start Junction; <b>leave step 3 open</b>. Junction running and schedule/roster ready. Do not tap Finish later as a completed setup."
]:y=tick(check,line,y)
y-=4
y=para(check,"<b>One EC at a time:</b> open JG, choose Energy Conduit, name, select paired CJ and Request approval. On CJ select matching role, Approve, confirm; wait for Ready. Verify EC's four green rows, tap Finish setup on that EC.",36,y,W-72,11,15,INK)-12
# Print a compact progress tracking grid.
cols=[36,164,248,344,436,576];headers=["Tablet / role","Paired","Approved","Ready","EC finished"]
check.setFillColor(NAVY);check.roundRect(36,y-25,540,25,4,fill=1,stroke=0);check.setFillColor(white);check.setFont("Helvetica-Bold",10)
for i,label in enumerate(headers):check.drawString(cols[i]+6,y-16,label)
for ri,label in enumerate(["GRID-MECH / Mechanical","GRID-ELEC / Electrical","GRID-PROG / Programming"]):
 y-=29;check.setFillColor(LIGHT if ri%2==0 else white);check.rect(36,y-22,540,26,fill=1,stroke=0);check.setFillColor(INK);check.setFont("Helvetica",9.3);check.drawString(42,y-12,label)
 for x in [200,296,390,500]:
  check.setStrokeColor(MUTED);check.rect(x,y-17,13,13,stroke=1,fill=0)
y-=42
for line in [
 "<b>CJ LAST:</b> all six readiness rows green, including 3/3 Conduits ready, then tap Finish setup on CJ.",
 "All four dashboards show correct roles, same next match/event and current green Sync. If not, use Setup &amp; Sync Guide; don't reset.",
 "Complete the three-match practice rehearsal, then mentor verifies actual four-tablet connection and endurance."
]:y=tick(check,line,y)
check.setFont("Helvetica",10);check.setFillColor(INK);check.drawString(36,y-12,"Coach/mentor initials: ______________________      Date: ____________________")
if y<65:raise RuntimeError("Checklist overflow")
check.showPage();check.save()
