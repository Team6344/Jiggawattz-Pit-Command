# Electrical — quick reference
**JiggaGrid 2027.1.1 · Team 6344**

Your responsibility: actual electrical inspection, battery rotation and measured
voltages. Follow the team's safe battery-handling procedure.

![Electrical tablet · practice example](../screenshots/role-electrical-1280x800.png)

## Before every match

1. Register pack names in **Electrical → Manage roster** and verify physical charge.
   Mark only eligible, charged, unassigned packs Ready.
2. Select the actual Ready pack, measure starting voltage, enter it and tap **Assign to Q…**.
   The same action reserves the pack. Event Desk checks **Battery assigned + start voltage** automatically.
3. Complete every additional team-configured Electrical check in either view.
4. Return any outstanding batteries from earlier matches. Enter initials and **Confirm sign-off**
   after every prerequisite is complete. Green means signed; verify the Junction received it.

## After every match

1. Measure ending voltage before charging. In Electrical or the Event Desk's
   **Battery return required** prompt, choose the exact outgoing match and pack.
2. Enter the actual reading and tap **Return to charger**. The pack becomes Charging.
3. Drive can advance even while your return is pending. The pack stays reserved
   and the next Electrical sign-off waits until all earlier returns are recorded.
4. After physically confirming charge, mark an eligible pack Ready. Never fabricate a voltage.
   Use **Release unused battery** only for a genuinely unused pack.

## Battery Health

1. Open **Electrical → Battery Health**. Find the named battery.
2. Use the **CTR Electronics Battery Beak** only after the pack is fully charged and
   rested off the charger. Use consistent chemistry, capacity setting and conditions.
   Ask a mentor about damaged packs; do not test a visibly damaged battery.
3. Tap **Record Beak test** and copy the actual results: internal resistance (match Ω or mΩ),
   SOC (including readings above 100%), unloaded voltage, 1 A and 18 A voltage, and Good/Fair/Bad.
   Leave unavailable optional fields blank. SOC is not measured capacity or health.
4. Tap **View graphs & test history**. Resistance rising or loaded voltage falling can
   indicate aging; the separate match chart shows actual starting (blue) and ending
   (orange) voltage. Missing end values are pending, never zero.
5. Admin at the Junction records the four-digit first-use year on the battery and
   classifies Competition, Practice only, Needs testing, or Retired.
   A Bad Beak result holds the pack until a non-Bad retest and explicit mentor review.
   Fair or elevated resistance warrants review. Retirement requires typed RETIRE and a reason.

![Battery health graphs · landscape](../screenshots/battery-trends-1280.png)

Match-voltage data comes from the retained event's match records; export battery-history
CSV and a backup before clearing the event. Beak history persists in battery records.
Admin can export health CSV separately. Consult [WPILib Battery Basics](https://docs.wpilib.org/en/2026/docs/hardware/hardware-basics/robot-battery.html)
and [CTR Battery Beak](https://store.ctr-electronics.com/products/battery-beak).

[Pit Inventory](PIT-INVENTORY.md) · [All roles and practice drill](README.md)
