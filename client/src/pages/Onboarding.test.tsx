/** @vitest-environment jsdom */

import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Onboarding from "./Onboarding";
import { useAuth } from "@/_core/hooks/useAuth";

vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Onboarding route", () => {
  it("未ログイン時は登録・ログインUIへ到達できる", () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: false, loading: false } as ReturnType<typeof useAuth>);

    render(<Onboarding />);

    expect(screen.getByRole("button", { name: "無料で登録する" })).toBeTruthy();
  });

  it("ログイン済みユーザーはトップへ戻す", async () => {
    vi.mocked(useAuth).mockReturnValue({ isAuthenticated: true, loading: false } as ReturnType<typeof useAuth>);

    render(<Onboarding />);

    expect(screen.getByText("認証状態を確認しています…")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "推し活ノートをはじめる" })).toBeNull();
  });
});
