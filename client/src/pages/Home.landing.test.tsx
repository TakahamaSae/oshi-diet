/** @vitest-environment jsdom */

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Landing } from "./Home";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Landing free-start CTA", () => {
  it("invokes login and gives immediate visual feedback on click", async () => {
    const onLogin = vi.fn();
    const user = userEvent.setup();
    render(<Landing onLogin={onLogin} />);

    const button = screen.getByTestId("landing-free-start");
    fireEvent.click(button);

    expect(onLogin).toHaveBeenCalledTimes(1);
    expect(button.textContent).toContain("登録・ログインへ…");
  });

  it.each(["{Enter}", "{Space}"]) ("invokes login with keyboard input %s", async (key) => {
    const onLogin = vi.fn();
    const user = userEvent.setup();
    render(<Landing onLogin={onLogin} />);

    const button = screen.getByTestId("landing-free-start");
    button.focus();
    await user.keyboard(key);

    expect(onLogin).toHaveBeenCalledTimes(1);
  });
});
