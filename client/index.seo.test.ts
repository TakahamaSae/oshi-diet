import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("index.html SEO fallback", () => {
  it("ルートにインデックス可能な内容を含む", () => {
    const html = readFileSync(resolve(import.meta.dirname, "index.html"), "utf-8");

    expect(html).toContain('name="description"');
    expect(html).toContain("<h1>推し活ダイエット</h1>");
    expect(html).toContain('href="/onboarding"');
    expect(html).toContain('rel="canonical"');
  });
});
