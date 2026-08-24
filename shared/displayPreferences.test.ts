import { describe, expect, it } from "vitest";
import { DISPLAY_PREFERENCE_DEFAULTS, DENSITIES, FONT_FAMILIES, FONT_SIZES, THEME_PRESETS } from "./displayPreferences";
import { SUPPORT_EMAIL } from "./productInfo";

describe("display preferences", () => {
  it("provides a varied but bounded set of user-selectable options", () => {
    expect(THEME_PRESETS).toHaveLength(8);
    expect(new Set(THEME_PRESETS).size).toBe(THEME_PRESETS.length);
    expect(FONT_FAMILIES).toEqual(["rounded", "clean", "classic"]);
    expect(FONT_SIZES).toEqual(["small", "standard", "large"]);
    expect(DENSITIES).toEqual(["relaxed", "standard", "compact"]);
  });

  it("has safe defaults and the requested support address", () => {
    expect(DISPLAY_PREFERENCE_DEFAULTS).toEqual({ preset: "sakura", fontFamily: "rounded", fontSize: "standard", density: "standard" });
    expect(SUPPORT_EMAIL).toBe("WORKKIT.support@gmail.com");
  });
});
