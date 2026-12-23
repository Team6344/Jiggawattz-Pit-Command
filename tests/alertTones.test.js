import { describe, expect, it } from "vitest";
import { ALERT_PATTERNS, alertDataUrl, renderAlertWav } from "../src/core/alertTones.js";
import { audioFiles } from "../src/core/audio.js";

describe("original offline alert tones", () => {
  it("preserves established preset identifiers and builds local WAV audio URLs", () => {
    expect(Object.keys(audioFiles)).toEqual(["alarm1", "alarm2", "alarm3", "beep"]);
    for (const name of Object.keys(ALERT_PATTERNS)) {
      expect(audioFiles[name].src).toBe(alertDataUrl(name));
      expect(audioFiles[name].src).toMatch(/^data:audio\/wav;base64,/);
    }
  });

  it("generates distinct valid WAVs, with smooth starts/ends and safe amplitudes", () => {
    const encodings = new Set();
    for (const [name, pattern] of Object.entries(ALERT_PATTERNS)) {
      const bytes = renderAlertWav(name);
      const view = new DataView(bytes.buffer);
      const text = offset => String.fromCharCode(...bytes.slice(offset, offset + 4));
      const sampleCount = pattern.reduce((sum, [duration]) => sum + Math.round(duration * 22050), 0);
      expect(text(0)).toBe("RIFF");
      expect(text(8)).toBe("WAVE");
      expect(text(36)).toBe("data");
      expect(view.getUint32(4, true)).toBe(bytes.length - 8);
      expect(view.getUint16(20, true)).toBe(1);
      expect(view.getUint16(22, true)).toBe(1);
      expect(view.getUint32(24, true)).toBe(22050);
      expect(view.getUint16(34, true)).toBe(16);
      expect(view.getUint32(40, true)).toBe(sampleCount * 2);
      expect(bytes.length).toBe(44 + sampleCount * 2);
      expect(view.getInt16(44, true)).toBe(0);
      expect(view.getInt16(bytes.length - 2, true)).toBe(0);
      const samples = new Int16Array(bytes.buffer, 44);
      let peak = 0;
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
      expect(peak).toBeGreaterThan(10000);
      expect(peak).toBeLessThanOrEqual(19661);
      encodings.add(alertDataUrl(name));
    }
    expect(encodings.size).toBe(4);
  });
});
