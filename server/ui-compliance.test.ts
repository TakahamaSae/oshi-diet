import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const legalPage = readFileSync(resolve(root, "client/src/pages/LegalPage.tsx"), "utf8");
const footer = readFileSync(resolve(root, "client/src/components/LegalFooter.tsx"), "utf8");
const customizePanel = readFileSync(resolve(root, "client/src/components/CustomizePanel.tsx"), "utf8");
const homePage = readFileSync(resolve(root, "client/src/pages/Home.tsx"), "utf8");

describe("public information and customization UI", () => {
  it("contains every required legal route and support address", () => {
    expect(legalPage).toContain("利用規約");
    expect(legalPage).toContain("プライバシーポリシー");
    expect(legalPage).toContain("特商法に基づく表記");
    expect(legalPage).toContain("販売者情報の開示請求");
    expect(legalPage).toContain("SUPPORT_EMAIL");
    expect(footer).toContain("/legal/contact");
    expect(footer).toContain("SUPPORT_EMAIL");
  });

  it("keeps the landing CTA wired to a visible login handler", () => {
    expect(homePage).toContain('data-testid="landing-free-start"');
    expect(homePage).toContain("onClick={begin}");
    expect(homePage).toContain("登録・ログインへ…");
    expect(homePage).toContain('window.location.href = "/auth"');
  });

  it("offers theme, typography and density controls", () => {
    expect(customizePanel).toContain("画面の雰囲気を選ぶ");
    expect(customizePanel).toContain("カラーテーマ");
    expect(customizePanel).toContain("文字サイズ");
    expect(customizePanel).toContain("表示密度");
  });
});
