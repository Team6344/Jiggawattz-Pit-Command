// SPDX-License-Identifier: GPL-3.0-only
// Original synthesized alert tones for Yale Jiggawattz Team 6344, 2026-12-22.
// No imported recordings, melodies, or sound effects. See NOTICE.md.
const SAMPLE_RATE = 22050;
const ATTACK_SECONDS = 0.012;
const RELEASE_SECONDS = 0.025;
const AMPLITUDE = 0.60;

// Each entry is a duration in seconds and a fundamental frequency in Hz.
// A zero frequency means silence. These short patterns are deliberately
// simple and distinct, with no borrowed melody or film sound.
export const ALERT_PATTERNS = {
  alarm1: [[0.20, 880], [0.10, 0], [0.20, 660], [0.10, 0], [0.20, 880], [0.10, 0], [0.20, 660]],
  alarm2: [[0.16, 520], [0.05, 0], [0.16, 740], [0.05, 0], [0.26, 1040], [0.22, 0], [0.16, 520], [0.05, 0], [0.16, 740], [0.05, 0], [0.26, 1040]],
  alarm3: [[0.25, 500], [0.12, 0], [0.25, 500], [0.12, 0], [0.25, 500]],
  beep: [[0.18, 980]],
};

const ascii = (view, offset, value) => {
  for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
};

/** Render a reproducible mono, 16-bit PCM WAV entirely from original code. */
export function renderAlertWav(name) {
  const pattern = ALERT_PATTERNS[name];
  if (!pattern) throw new RangeError("Unknown alert tone: " + name);
  const lengths = pattern.map(([seconds]) => Math.round(seconds * SAMPLE_RATE));
  const sampleCount = lengths.reduce((sum, length) => sum + length, 0);
  const bytes = new Uint8Array(44 + sampleCount * 2);
  const view = new DataView(bytes.buffer);
  ascii(view, 0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  ascii(view, 8, "WAVE");
  ascii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(view, 36, "data");
  view.setUint32(40, sampleCount * 2, true);

  let offset = 44;
  for (const [index, [, frequency]] of pattern.entries()) {
    const count = lengths[index];
    for (let i = 0; i < count; i++) {
      const t = i / SAMPLE_RATE;
      const fade = Math.min(1, t / ATTACK_SECONDS, (count - 1 - i) / (SAMPLE_RATE * RELEASE_SECONDS));
      const phase = 2 * Math.PI * frequency * t;
      // A small second harmonic helps audibility on modest tablet speakers.
      const sample = frequency ? AMPLITUDE * fade * (0.84 * Math.sin(phase) + 0.16 * Math.sin(2 * phase)) : 0;
      view.setInt16(offset, Math.round(sample * 32767), true);
      offset += 2;
    }
  }
  return bytes;
}

/** Android's WebView and the web app can play this offline, without a file or CDN. */
export function alertDataUrl(name) {
  const bytes = renderAlertWav(name);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return "data:audio/wav;base64," + btoa(binary);
}
