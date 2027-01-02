# JiggaGrid 2027.1.1 — release notes

Promotes Lab Beta 9, keeping the offline Junction/Conduit architecture and student-first workflow.

## What changed since 2027.1.0

- One-time TBA event setup, local TXT key import or paste, visible import feedback and internet validation.
- Four lower role panels: Mechanical, Electrical, Programming and Drive Team. Junction-configurable task names, add/remove/reorder, and the same task states in Event Desk and role panels; completed match snapshots remain intact.
- Drive advances after final approval without blocking for an outgoing battery ending reading. Electrical records previous pending returns before its next approval.
- Separate full-screen Pit Inventory: local CSV/Excel import with review, safe duplicate handling, stock movements, low-stock indicators, offline discrepancy review, and export.
- Battery Health: record actual CTR Battery Beak readings, first-use year, raw SOC above 100% and history. Resistance/load voltage and measured match start/end voltage graphs. Mentor-controlled classification, Bad test hold and deliberate permanent retirement.
- Improved README, Wiki, student guides, screenshots in both orientations, training PDFs and deployment checklist.

## Update and data

2027.1.1 uses production package org.team6344.pitcommand and versionCode 20270110.
The signed production build matches the 2027.1.0 certificate; back up and update all
participating production tablets together. Lab stays separate. For the older 2.0.0
signer mismatch follow [the migration guide](SYNC.md#one-time-migration-from-production-200).
Backup format v7 preserves existing battery health and inventory records.
Match voltage history reflects retained event records: archive/export before clearing a schedule.
A new game field/form is outside this patch; bundled 2026 REBUILT field is a practice image.

## Validation and release decision

336 model tests (including two new documented-workflow regressions); native policy and lifecycle regression checks; exact signed-APK guide walkthroughs with mocked Bluetooth setup and actual field sketch interactions; four viewport
sizes for record entry, graph display, inventory and match handoff. Native
connections and example measurements in screenshots are simulated. See the
[physical release acceptance checklist](RELEASE-ACCEPTANCE-2027.1.1.md).
The beginner documentation was rewalked on the signed APK's actual bundled UI, including the supplied fictional schedule, 0/3 → 1/3 → 2/3 → 3/3 wizard gates, field controls and history. The documented conflict and safe event change have additional model fixtures. On January 2, 2027, the coach confirmed all four physical tablets (one Central Junction and three Energy Conduits) running Lab Beta 9 stayed connected for over three hours, and approved 2027.1.1 for stable publication and student use. Actual USB/picker, live Battery Beak measurements, novice rehearsal and further full-event reliability remain ongoing deployment checks. Issue closure requires evidence for the issue-specific behavior.

GPL-3.0-only. Thanks to Nate and the PitBeacon contributors. Team 6344 directs
the project and approves releases; see the AI-assisted development disclosure in README.
