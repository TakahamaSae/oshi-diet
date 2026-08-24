/** @vitest-environment jsdom */

import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTabNav, type Tab } from "./Home";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AppTabNav", () => {
  it("moves to each product area when a tab is clicked", async () => {
    const onSelect = vi.fn<(tab: Tab) => void>();
    const user = userEvent.setup();
    render(<AppTabNav tab="home" onSelect={onSelect} />);

    await user.click(screen.getByRole("button", { name: "推しトレ" }));
    await user.click(screen.getByRole("button", { name: "推し設定" }));
    await user.click(screen.getByRole("button", { name: "宣言" }));

    expect(onSelect.mock.calls.map(([tab]) => tab)).toEqual(["training", "custom", "community"]);
  });

  it("marks only the current tab with aria-current", () => {
    render(<AppTabNav tab="record" onSelect={vi.fn()} />);

    expect(screen.getByRole("button", { name: "記録" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: "ホーム" }).getAttribute("aria-current")).toBeNull();
  });
});
