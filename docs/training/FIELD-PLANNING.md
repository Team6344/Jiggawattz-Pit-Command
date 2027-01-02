# Field planning — from opening the image to finishing a match
**JiggaGrid 2027.1.1 · Team 6344**

[Printable Field Planning Guide](../release-assets/JiggaGrid-2027.1.1-Field-Planning-Guide.pdf)

Use the field planner as a shared strategy sketch before each match. It does
not control the robot, verify game rules or create an executable path.

## 1. Open the full-screen field

1. On **Central Junction**, select the **Drive Team** role (Admin can also use
   it). The upper Event Desk shows the current match, alliance and partners.
2. Check that you are on the correct match, e.g. Q1. In the lower **Drive Team**
   panel tap the large field image labeled **Tap to plan alliance starting
   positions and paths**. It opens the full-screen field planner.
3. Check the title **Q1 · RED · 2026 REBUILT field** in the practice example.
   The left dropdown should say **Current · Q1**. If you see **Saved · Q1**,
   choose Current to edit the current match.

![Open field preview on the Drive Team dashboard](../screenshots/field-guide-open-1280x800.png)

## 2. Identify all six teams and driver stations

- Confirm the actual red/blue lineups with the published schedule. A TBA
  import supplies the station assignments. For a manual schedule without
  station assignments, tap **Assign stations** (if already present, **Stations**).
- Choose the correct team from each Blue 1, 2, 3 and Red 1, 2, 3 dropdown.
  Do not assume Team 6344 always stands at station 1. Each team should occur
  only once; if you get a duplicate-team warning correct the dropdowns.
- Tap **Save stations**. On the bundled field image, B1–B3 and R1–R3 labels
  show the team numbers; your own station border is highlighted. If the
  team or alliance is wrong, ask the CJ operator to correct the schedule.
  Imported custom fields have station positions and scale uncalibrated;
  confirm the actual field layout separately.

![Station assignment in portrait: Team 6344 on red station 2](../screenshots/field-guide-stations-600x960.png)

## 3. Place our robot and decide its starting heading

1. Tap **Us · 6344** (your own team number may differ).
2. Tap **Set start**. Touch the starting location agreed by the Drive Team,
   not the driver station label itself. A colored square with your team number
   appears. The bundled field's square represents a 24 × 24-inch footprint.
3. The dark triangular marker on the square is the robot's front. Tap
   **⟲ 15°** (left) or **⟳ 15°** (right) until facing the agreed direction.
   The number shows the heading; 0° faces field top. The square must be
   placed before rotation is enabled.
4. To move the start, select **Set start** again and tap a new position.
   That changes the selected robot, not the others. After the gesture ends
   the text says **Plan saved · review starting position and auton checks**.

![Robot placed and rotated in landscape](../screenshots/field-guide-place-1280x800.png)

## 4. Draw paths for all alliance robots

1. Keep **Us · 6344** selected, then tap **Draw path** (orange outline).
2. Put a finger at the agreed starting location and drag through the desired
   waypoints across the field. Lift the finger to save. A colored line with
   a dot at its end appears. Draw at least two points; a tap alone isn't a path.
3. Tap **Partner 1 · team number**, then **Set start**, place and rotate that
   robot. Tap Draw path and drag its route. Repeat for **Partner 2**.
4. Draw mode replaces the selected robot's previous path when you finish a
   new drag. Set start does not erase its path; after moving a start, review
   and redraw the route if needed.
5. The three colored squares and lines stay on screen together. Use landscape
   if difficult to see the full wide field. A path is an idea for discussion,
   not proof that it is legal or that the robot can perform it.

![Three colored alliance paths and starting positions in landscape](../screenshots/field-guide-alliance-1280x800.png)

## 5. Optional opponent planning

Tap **Opponents** to switch the three team buttons to Opponent 1–3; the button
now reads **Alliance**. Select an opponent, tap Set start and place/rotate it,
then Draw path and drag an estimated route. Opponents are shown as dashed
footprints/paths; our alliance stays visible. Tap **Alliance** to return to
our side. Estimates are not scouting facts.

![Alliance and opponent markings in portrait](../screenshots/field-guide-opponents-600x960.png)

## 6. Correct mistakes and save

| Control | Action |
|---|---|
| **Undo** | Step back one saved field edit, including an accidental clear. Up to 30 saved edits. |
| **Redo** | Restore an undone edit, until a new edit changes the history. |
| **Clear robot** | Remove only the selected robot's start and path. |
| **Clear plan** | Clears this entire current match plan after confirmation; Undo can recover it. |
| **← Back** | Return to the match dashboard. Every completed edit has already been saved; no extra Save button. |

Undo/Redo is local for the current match. It can reset when the match or a
remote plan changes. If a notice says plan changed elsewhere, review the new
plan before editing. If a different field image or lineup prevents editing,
ask the coach to confirm the image/lineup and clear/redraw only the intended
current plan. Do not erase saved completed-match history.

## 7. Return to the checklist, sign and advance

1. Tap **← Back**. Review and tick the team's configured **Starting Position**
   and **Auton Selected** checks only after the actual start and autonomous
   choice have been agreed. Field drawings do not automatically certify either.
2. Verify Mechanical, Electrical and Programming signatures and the assigned
   measured battery. Enter your initials at **Confirm final approval**.
   Editing the plan/stations may require rechecking Drive tasks and re-signing.
3. After the match, choose **Match complete → next → Complete & next match**.
   The next field plan is empty and belongs to the new match.
4. Tap the field again and choose **Saved · Q1** (or the appropriate completed
   match) in the dropdown. Its field plan is read-only. Choose **Current · Q2**
   to return to the new match and draw a fresh plan.

![Completed, read-only plan in history](../screenshots/field-guide-history-1280x800.png)

## Coach only: use the correct field image

The bundled 2026 REBUILT picture is a practice field. For a new season, get
a correctly licensed PNG/JPEG/WebP (up to 6 MB) image first. On CJ choose Admin
under Settings → Tablet identity & role (where permitted), select the Drive Team
panel, then **Import field image**, choose the local image and wait for
**Field image saved locally**. Return to Drive Team role if needed.

![Import field image location for Admin](../screenshots/field-guide-import-1280x800.png)

**Use bundled field** restores the practice image. Field image bytes do not
sync or travel in the pit backup. Copy the exact same image file to any tablet
that needs to render its saved plan, and retain copies of used custom images.
Plans sync only as coordinates/records. Custom-field scale and station
positions are approximate/not calibrated. A missing image is not missing
plan data; import the matching file instead of clearing the plan.

[Drive Team quick reference](DRIVE-TEAM.md) · [Three-match rehearsal](REHEARSAL.md)
