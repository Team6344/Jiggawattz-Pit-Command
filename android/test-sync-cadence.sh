#!/usr/bin/env bash
# Test the foreground scheduler independently of Android/Bluetooth hardware.
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
src=(android/src/org/team6344/pitcommand/SyncStatusPolicy.java android/src/org/team6344/pitcommand/ConnectionModePolicy.java android/tests/SyncStatusPolicyTest.java android/src/org/team6344/pitcommand/ApplicationResetPolicy.java android/tests/ApplicationResetPolicyTest.java android/src/org/team6344/pitcommand/SyncCadence.java android/tests/SyncCadenceTest.java android/src/org/team6344/pitcommand/JunctionClock.java android/tests/JunctionClockTest.java android/src/org/team6344/pitcommand/PersistentWire.java android/src/org/team6344/pitcommand/PersistentCadence.java android/tests/PersistentCadenceTest.java android/src/org/team6344/pitcommand/IdleDimming.java android/tests/IdleDimmingTest.java android/src/org/team6344/pitcommand/ConnectionDiagnostics.java android/tests/ConnectionDiagnosticsTest.java android/src/org/team6344/pitcommand/JunctionListener.java android/tests/JunctionListenerTest.java android/src/org/team6344/pitcommand/PeerIdentity.java android/src/org/team6344/pitcommand/PeerApprovalPolicy.java android/tests/PeerRosterTest.java android/tests/SetupAssignmentPolicyTest.java android/src/org/team6344/pitcommand/LabTabletResetPolicy.java android/tests/LabTabletResetPolicyTest.java)
if command -v javac >/dev/null; then
  javac -source 8 -target 8 -d "$work" "${src[@]}"
else
  : "${ECJ_JAR:?Set ECJ_JAR or install a JDK}"
  java -jar "$ECJ_JAR" -source 8 -target 8 -d "$work" "${src[@]}"
fi
java -cp "$work" org.team6344.pitcommand.SyncCadenceTest
java -cp "$work" org.team6344.pitcommand.JunctionClockTest

java -cp "$work" org.team6344.pitcommand.PersistentCadenceTest

java -cp "$work" org.team6344.pitcommand.IdleDimmingTest

java -cp "$work" org.team6344.pitcommand.ConnectionDiagnosticsTest

java -cp "$work" org.team6344.pitcommand.JunctionListenerTest


java -cp "$work" org.team6344.pitcommand.PeerRosterTest

java -cp "$work" org.team6344.pitcommand.LabTabletResetPolicyTest

java -cp "$work" org.team6344.pitcommand.ApplicationResetPolicyTest

java -cp "$work" org.team6344.pitcommand.SyncStatusPolicyTest

java -cp "$work" org.team6344.pitcommand.SetupAssignmentPolicyTest
