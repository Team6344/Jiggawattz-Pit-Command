"""Reproducible, non-screenshot diagrams for JG first-time training."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import math, textwrap
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'docs/diagrams';OUT.mkdir(exist_ok=True)
W=1440;NAVY='#1b2237';NAVY2='#25334f';ORANGE='#f18726';WHITE='#f7faff';INK='#172039';SLATE='#52617f';BG='#f4f7fc';BLUE='#2169b0';GREEN='#24764c';RED='#ad3b34'
fontdir=Path('/usr/share/fonts/truetype/dejavu')
def f(size,bold=False):return ImageFont.truetype(str(fontdir/('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')),size)
def text(d,xy,s,size=24,bold=False,fill=INK,anchor=None):d.text(xy,s,font=f(size,bold),fill=fill,anchor=anchor)
def wrap(d,txt,x,y,w,size=25,fill=INK,bold=False,leading=9):
 font=f(size,bold);words=txt.split();lines=[];line=''
 for word in words:
  n=f'{line} {word}'.strip()
  if d.textlength(n,font=font)>w and line:lines.append(line);line=word
  else:line=n
 if line:lines.append(line)
 for line in lines:d.text((x,y),line,font=font,fill=fill);y+=size+leading
 return y
def header(title,subtitle,h):
 im=Image.new('RGB',(W,h),BG);d=ImageDraw.Draw(im);d.rectangle((0,0,W,126),fill=NAVY);d.rectangle((0,126,W,132),fill=ORANGE)
 text(d,(42,22),'Jigga',24,True,WHITE); gx=42+d.textlength('Jigga',font=f(24,True));text(d,(gx,22),'Grid',24,True,ORANGE);text(d,(gx+d.textlength('Grid',font=f(24,True)),22),'  /  TEAM 6344',24,True,WHITE);text(d,(42,60),title,37,True,WHITE)
 logo=Image.open(ROOT/'public/yale-jiggawattz.png').convert('RGBA');logo.thumbnail((96,88));d.rounded_rectangle((1307,15,1410,112),radius=11,fill=WHITE);im.paste(logo,(1307+(103-logo.width)//2,15+(97-logo.height)//2),logo)
 wrap(d,subtitle,42,151,W-84,25,SLATE)
 return im,d
def box(d,xy,title,body,fill=NAVY,txt=WHITE,size=23):
 x,y,x2,y2=xy;d.rounded_rectangle(xy,radius=22,fill=fill)
 text(d,(x+20,y+17),title,27,True,txt)
 end=wrap(d,body,x+20,y+60,x2-x-40,size,txt,leading=7)
 if end>y2+6:raise RuntimeError((title,end,y2))
def arrow(d,a,b,col=BLUE,both=False):
 d.line([a,b],fill=col,width=7)
 def head(p,q):
  angle=math.atan2(q[1]-p[1],q[0]-p[0]);n=20
  d.polygon([q,(q[0]-n*math.cos(angle-.55),q[1]-n*math.sin(angle-.55)),(q[0]-n*math.cos(angle+.55),q[1]-n*math.sin(angle+.55))],fill=col)
 head(a,b)
 if both:head(b,a)
# 1: star topology. The physical label and logical role are named explicitly.
im,d=header('One hub. Three direct Bluetooth links.','First pair in Android; then approve in JiggaGrid. Each arrow is a two-way CJ link, never a Conduit-to-Conduit pairing.',900)
box(d,(470,225,970,397),'GRID-CJ  |  CENTRAL JUNCTION','Coach / Drive Team. Owns event, schedule, checklists and approvals.',BLUE)
xs=[42,512,982];roles=[('GRID-MECH','Mechanical EC. Inspections, repair notes and inventory.'),('GRID-ELEC','Electrical EC. Batteries, tests and electrical checks.'),('GRID-PROG','Programming EC. Drive tests and software checks.')]
for x,(title,body) in zip(xs,roles):
 box(d,(x,540,x+416,695),title,body,NAVY,size=24)
 cx=x+208;arrow(d,(720,397),(cx,540),BLUE,True)
d.rounded_rectangle((42,728,W-42,862),radius=16,fill='#e0eaf6')
wrap(d,'No Wi-Fi or Internet required for local sync.',63,747,W-125,27,INK,True)
wrap(d,'No EC-to-EC links. No second Junction. No live Grid-to-Scout Bluetooth. ECs keep local records if temporarily out of range; CJ redistributes acknowledged updates.',63,790,W-125,24,INK)
im.save(OUT/'bluetooth-topology.png')
# 2: ordered setup gate.
im,d=header('Setup is a two-tablet conversation','The CJ must stay on its final wizard step while all three Energy Conduits join. Approval alone is not completion.',1110)
rows=[
 ('1. Android first','Pair CJ with Mechanical, Electrical and Programming individually. Confirm pairing codes on both screens. All three listed on CJ.'),
 ('2. Open JG on CJ','Name it, save team/event, import schedule and prepare roster. Start Junction. STOP on Ready for competition.'),
 ('3. Open JG on EC #1','Choose Energy Conduit, name it, select the paired CJ, tap Request approval. Leave the EC wizard open.'),
 ('4. Go back to CJ','Assign Mechanical, tap Approve and confirm. Wait for Ready. On EC #1 verify role/event and confirmed sync, then Finish setup.'),
 ('5. Repeat #3–4 twice','Electrical then Programming. Three separate roles; all three stay powered and connected.'),
 ('6. Only now finish CJ','All six checklist rows ticked, 3/3 Conduits ready. Tap Finish setup on CJ last. Verify dashboard 3/3 and current match on every tablet.')]
for i,(title,body) in enumerate(rows):
 y=230+i*141;box(d,(50,y,W-50,y+118),title,body,BLUE if i==1 or i==5 else NAVY,size=22)
 if i<5:arrow(d,(720,y+118),(720,y+141),BLUE)
im.save(OUT/'setup-sequence.png')
# 3: sync conflict decisions with numbered exact names.
im,d=header('Two offline edits: merge or review?','CJ and ECs keep local records. Reconnection exchanges saved changes. Different records/roles can merge; conflicting edits to the same record are not silently overwritten.',1040)
box(d,(46,238,685,390),'Different records / roles','Mechanical checks guarding; Electrical records battery voltage. Both edits can sync.',GREEN)
box(d,(755,238,1394,390),'Same record, different values','Example: two tablets change the same battery or role section while offline. Auto-sync pauses.',RED)
arrow(d,(365,390),(365,463),GREEN)
arrow(d,(1074,390),(1074,463),RED)
box(d,(46,463,685,581),'Automatic merge','Verify both updates reach CJ and other ECs; green Sync confirms current records.',GREEN,size=22)
box(d,(755,463,1394,581),'Manual review on EC','Tap Sync. Read THIS TABLET and OTHER TABLET; choose Keep this or Keep other.',NAVY,size=22)
arrow(d,(1074,581),(1074,651),BLUE)
box(d,(755,651,1394,775),'Review conflict choices','EC: verify all choices, tap Apply. CJ: Approve conflict resolution, read chosen values, tap Apply.',BLUE,size=22)
arrow(d,(1074,775),(1074,844),BLUE)
box(d,(755,844,1394,1000),'Check and re-sign','Wait for Sync complete / green. Verify actual values on both tablets; recheck affected roles and final Drive approval.',GREEN,size=22)
d.rounded_rectangle((46,651,685,1000),radius=20,fill='#e0eaf6')
text(d,(68,674),'Stop and ask a mentor if unsure',27,True,INK)
wrap(d,'Cancel an unclear choice. Preserve both records and export backups before any reset. “Keep this” means the EC running manual sync; “Keep other” means the CJ. Conflicts involving event, catalogue or checklist ownership may instead require coach review; never clear records to force sync.',68,728,590,24,INK)
im.save(OUT/'sync-conflict-flow.png')
print('Diagrams:',*[x.name for x in OUT.glob('*.png')],sep='\n')
# Native dialogs are intentionally depicted as illustrations, not screenshots.
im,d=header('What a conflict choice looks like','Illustration of the native dialog wording, not an Android screenshot. Example uses a disposable practice record.',810)
d.rounded_rectangle((105,220,1335,735),radius=26,fill=WHITE,outline='#8193ac',width=4)
text(d,(147,251),'Conflicting edit (1/1)',35,True,INK)
text(d,(147,319),'THIS TABLET  =  the Electrical EC',29,True,BLUE)
text(d,(147,366),'Demo pack · 12.6 V · 0 cycles · charging',26,False,INK)
text(d,(147,424),'OTHER TABLET  =  the CJ',29,True,BLUE)
text(d,(147,471),'Demo pack · 12.8 V · 0 cycles · ready',26,False,INK)
wrap(d,'Choose one complete record. Upcoming match sign-off will be cleared.',147,538,1130,25,INK)
for x,label,col in [(147,'KEEP OTHER',BLUE),(555,'CANCEL',SLATE),(935,'KEEP THIS',BLUE)]:
 d.rounded_rectangle((x,631,x+330,698),radius=10,outline=col,width=3);text(d,(x+165,665),label,25,True,col,'mm')
im.save(OUT/'conflict-ec-dialog.png')
im,d=header('Apply on EC, then approve on CJ','Illustration of the next two native confirmation dialogues. Both sides must apply; verify the selected value before proceeding.',820)
for x,title,body in [
 (45,'EC: Review conflict choices','Changes to this tablet: 1\nChanges to the other tablet: 1\nConflicts resolved: 1'),
 (740,'CJ: Approve conflict resolution','Changes to this tablet: 1\nChanges to the other tablet: 1\nConflicts resolved: 1')]:
 d.rounded_rectangle((x,245,x+655,715),22,fill=WHITE,outline='#8193ac',width=4)
 text(d,(x+22,270),title,28,True,INK)
 yy=336
 for line in body.splitlines():text(d,(x+22,yy),line,23,False,INK);yy+=45
 wrap(d,'Both tablets keep individual records. Upcoming match conflicts require a new sign-off.',x+22,yy+5,610,23,INK)
 if x>100:
  text(d,(x+22,570),'Chosen: Demo pack · charging',23,True,BLUE)
 for j,label in enumerate(['CANCEL','APPLY']):
  bx=x+22+j*300;d.rounded_rectangle((bx,634,bx+278,691),radius=9,outline=BLUE,width=3);text(d,(bx+139,662),label,24,True,BLUE,'mm')
im.save(OUT/'conflict-confirm-dialogs.png')
