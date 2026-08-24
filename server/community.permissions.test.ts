import { describe, expect, it } from "vitest";
import { canDeleteDeclaration } from "./routers";

describe("community declaration deletion permissions", () => {
  it("allows the owner to delete their own declaration", () => {
    expect(canDeleteDeclaration(10, "user", 10)).toBe(true);
  });

  it("allows an admin to delete another user's declaration", () => {
    expect(canDeleteDeclaration(1, "admin", 10)).toBe(true);
  });

  it("does not allow another regular user to delete it", () => {
    expect(canDeleteDeclaration(20, "user", 10)).toBe(false);
  });
});
