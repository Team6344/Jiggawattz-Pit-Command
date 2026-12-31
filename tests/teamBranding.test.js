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

  it("overlays the suite LAB ribbon only on the separate Lab Android build", () => {
    const script = source("android/build.sh");
    const base = source("android/res/drawable/ic_launcher.xml");
    expect(base).not.toContain("lab_ribbon");
    expect(script).toContain("org.team6344.pitcommand.lab.v2");
    expect(script).toContain('label="JiggaGrid Lab"');
    expect(script.indexOf('resources="$work/lab-res"')).toBeGreaterThan(script.indexOf('if [[ "${PIT_LAB_BUILD:-0}" == 1 ]]'));
    expect(script).toContain('cp -a android/res/. "$resources/"');
    expect(script).toContain('cp -a android/res-lab/. "$resources/"');
    expect(script).toContain('compile --dir "$resources"');
    expect(source("android/res-lab/drawable/ic_launcher.xml")).toContain("@drawable/lab_ribbon_legacy");
    expect(source("android/res-lab/drawable-v26/ic_launcher.xml")).toContain("@drawable/lab_launcher_foreground");
    expect(source("android/res-lab/drawable/lab_launcher_foreground.xml")).toContain("@drawable/lab_ribbon_adaptive");
    for (const kind of ["adaptive", "legacy"]) {
      const ribbon = source(`android/res-lab/drawable/lab_ribbon_${kind}.xml`);
      expect(ribbon).toContain("#F47721");
      expect(ribbon).toContain("#181554");
    }
    const mark = readFileSync("android/res-lab/drawable-nodpi/team_logo_adaptive.png");
    expect(mark.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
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
