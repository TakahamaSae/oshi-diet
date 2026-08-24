import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.fn();
const executeMock = vi.fn();

vi.mock("./cloudflare", () => ({
  d1Query: queryMock,
  d1Execute: executeMock,
}));

const { appRouter } = await import("./routers");

type Role = "user" | "admin";
function context(id: number, role: Role) {
  return {
    user: { id, openId: `user-${id}`, name: "Test", email: null, loginMethod: "test", role, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: { protocol: "https", headers: {} } as any,
    res: {} as any,
  } as any;
}

describe("app.deleteDeclaration mutation", () => {
  beforeEach(() => { queryMock.mockReset(); executeMock.mockReset(); });

  it("allows the owner and updates the selected declaration", async () => {
    queryMock.mockResolvedValue([{ user_id: 10 }]);
    const result = await appRouter.createCaller(context(10, "user")).app.deleteDeclaration({ id: 7 });
    expect(result).toEqual({ ok: true, allowed: true });
    expect(executeMock).toHaveBeenCalledWith("UPDATE declarations SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?", [7]);
  });

  it("allows an admin to delete another user's declaration", async () => {
    queryMock.mockResolvedValue([{ user_id: 10 }]);
    const result = await appRouter.createCaller(context(1, "admin")).app.deleteDeclaration({ id: 7 });
    expect(result).toEqual({ ok: true, allowed: true });
    expect(executeMock).toHaveBeenCalledTimes(1);
  });

  it("does not execute deletion for another regular user", async () => {
    queryMock.mockResolvedValue([{ user_id: 10 }]);
    const result = await appRouter.createCaller(context(20, "user")).app.deleteDeclaration({ id: 7 });
    expect(result).toEqual({ ok: false, allowed: false });
    expect(executeMock).not.toHaveBeenCalled();
  });
});
