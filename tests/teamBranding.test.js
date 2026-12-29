import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

describe("Team 6344 branding", () => {
  it("packages the team artwork locally for the dashboard and launcher", () => {
    const html = source("index.html");
    expect(html).toContain('src="./yale-jiggawattz.png"');
    expect(html).toContain("YALE JIGGAWATTZ • FRC 6344");
    expect(html).toContain("Jigga<span>Grid</span>");
    expect(source("src/styles/pitCommand.css")).toContain("linear-gradient(110deg, var(--brand-navy), var(--bg-surface))");
    expect(html).toContain('alt="Yale Jiggawattz, FRC Team 6344"');
    expect(source("android/res/drawable/ic_launcher.xml")).toContain("@drawable/team_logo_icon");
    for (const path of ["public/yale-jiggawattz.png", "android/res/drawable-nodpi/team_logo_icon.png"]) {
      const bytes = readFileSync(new URL("../" + path, import.meta.url));
      expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    }
  });

  it("shares the navy/orange palette between the app and color reset", () => {
    const css = source("src/styles/main.css");
    const reset = source("src/app/customColors.js");
    expect(css).toContain("--brand-navy: #1b1464");
    expect(css).toContain("--brand-orange: #f47721");
    expect(css).toContain("--bg-surface: #1b1464");
    expect(reset).toContain('"--bg-surface": "#1b1464"');
    expect(css).toContain("--border-accent: #f47721");
    expect(reset).toContain('"--border-accent": "#f47721"');
  });
});
