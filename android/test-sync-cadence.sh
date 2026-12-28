#!/usr/bin/env bash
# Test the foreground scheduler independently of Android/Bluetooth hardware.
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
src=(android/src/org/team6344/pitcommand/SyncCadence.java android/tests/SyncCadenceTest.java android/src/org/team6344/pitcommand/JunctionClock.java android/tests/JunctionClockTest.java android/src/org/team6344/pitcommand/PersistentWire.java android/src/org/team6344/pitcommand/PersistentCadence.java android/tests/PersistentCadenceTest.java android/src/org/team6344/pitcommand/IdleDimming.java android/tests/IdleDimmingTest.java android/src/org/team6344/pitcommand/ConnectionDiagnostics.java android/tests/ConnectionDiagnosticsTest.java android/src/org/team6344/pitcommand/JunctionListener.java android/tests/JunctionListenerTest.java)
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
