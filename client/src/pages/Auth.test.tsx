/** @vitest-environment jsdom */

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import Auth from "./Auth";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("独自アカウント認証画面", () => {
  it("登録時にパスワード確認が一致しない場合は送信しない", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<Auth />);

    await user.type(screen.getByLabelText("メールアドレス"), "fan@example.com");
    await user.type(screen.getByLabelText("パスワード", { selector: "input" }), "password123");
    await user.type(screen.getByLabelText("パスワード（確認）"), "password999");
    fireEvent.submit(screen.getByRole("button", { name: "無料で登録する" }).closest("form")!);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("パスワードが一致していません");
  });

  it("APIがHTMLを返した場合はJSON解析エラーではなく日本語の接続案内を表示する", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<!DOCTYPE html>", { status: 200, headers: { "content-type": "text/html" } })));
    const user = userEvent.setup();
    render(<Auth />);
    await user.type(screen.getByLabelText("メールアドレス"), "fan@example.com");
    await user.type(screen.getByLabelText("パスワード", { selector: "input" }), "password123");
    await user.type(screen.getByLabelText("パスワード（確認）"), "password123");
    await user.click(screen.getByRole("button", { name: "無料で登録する" }));

    expect((await screen.findByRole("alert")).textContent).toContain("認証サーバーに接続できませんでした");
    expect(screen.getByRole("alert").textContent).not.toContain("Unexpected token");
  });

  it("ログインAPIのエラーを画面に表示する", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "メールアドレスまたはパスワードが違います。" }), { status: 401, headers: { "content-type": "application/json" } })));
    const user = userEvent.setup();
    render(<Auth />);
    await user.click(screen.getByRole("tab", { name: "ログイン" }));
    await user.type(screen.getByLabelText("メールアドレス"), "fan@example.com");
    await user.type(screen.getByLabelText("パスワード"), "password123");
    await user.click(screen.getByRole("button", { name: "ログインする" }));

    expect((await screen.findByRole("alert")).textContent).toContain("メールアドレスまたはパスワードが違います");
    expect(fetch).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({ method: "POST", credentials: "same-origin" }));
  });

  it("オンボーディングページ向けのnoindexメタを設定する", () => {
    render(<Auth />);

    expect(document.title).toBe("オンボーディング | 推し活ダイエット");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(`${window.location.origin}/onboarding`);
  });
});
