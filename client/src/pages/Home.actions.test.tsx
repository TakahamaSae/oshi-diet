/** @vitest-environment jsdom */

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CustomizePanel from "@/components/CustomizePanel";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { Community, Finances, HomeTab, Plan, Training } from "./Home";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("主要タブの代表操作", () => {
  it("ホームのイベント登録CTAを呼び出す", () => {
    const onRecord = vi.fn();
    render(<HomeTab daysLeft={null} logs={[]} chart={[]} minWeight={0} maxWeight={0} notifications={[]} onRecord={onRecord} onGoFinances={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: /イベントを登録/ }));
    expect(onRecord).toHaveBeenCalledTimes(1);
  });

  it("記録トレーニングの計画生成とタイマーを操作できる", () => {
    const onGenerate = vi.fn();
    render(<Training userWeight={55} songs={[]} checklist={[]} mode="standing_travel" setMode={vi.fn()} onGenerate={onGenerate} onToggle={vi.fn()} songTitle="" songUrl="" songType="walking" songMets="3.5" setSongTitle={vi.fn()} setSongUrl={vi.fn()} setSongType={vi.fn()} setSongMets={vi.fn()} onSaveSong={vi.fn()} saving={false} />);

    fireEvent.click(screen.getByTestId("training-generate"));
    fireEvent.click(screen.getByTestId("training-toggle"));

    expect(onGenerate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("training-toggle").textContent).toContain("一時停止");
  });

  it("推し設定を保存できる", () => {
    const onSave = vi.fn();
    render(<ThemeProvider><CustomizePanel profile={{}} oshiname="" color="#db5a82" cheer="" uploading={false} iconUrl="" setOshiname={vi.fn()} setColor={vi.fn()} setCheer={vi.fn()} onUpload={vi.fn()} onSave={onSave} saving={false} /></ThemeProvider>);

    fireEvent.click(screen.getByTestId("custom-save"));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("予算の支出とご褒美枠の保存操作を呼び出す", () => {
    const onSave = vi.fn();
    const onSaveReward = vi.fn();
    render(<Finances expenses={[]} rewards={[]} spent={0} amount="" category="goods" note="" rewardTitle="" rewardAmount="" rewardProgress="7" setAmount={vi.fn()} setCategory={vi.fn()} setNote={vi.fn()} setRewardTitle={vi.fn()} setRewardAmount={vi.fn()} setRewardProgress={vi.fn()} onSave={onSave} onSaveReward={onSaveReward} saving={false} savingReward={false} onExport={vi.fn()} exporting={false} />);

    fireEvent.click(screen.getByTestId("expense-save"));
    fireEvent.click(screen.getByTestId("reward-save"));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSaveReward).toHaveBeenCalledTimes(1);
  });

  it("宣言を保存できる", () => {
    const onSave = vi.fn();
    render(<Community declarations={[]} currentUserId={1} currentUserRole="user" text="今日も一歩" visibility="private" setText={vi.fn()} setVisibility={vi.fn()} onSave={onSave} onReport={vi.fn()} onDelete={vi.fn()} saving={false} />);

    fireEvent.click(screen.getByTestId("declaration-save"));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("Plusの月額・年額CTAを呼び出す", () => {
    const onCheckout = vi.fn();
    render(<Plan plan="free" limits={{}} onCheckout={onCheckout} onEnableNotifications={vi.fn()} />);

    fireEvent.click(screen.getByTestId("plan-checkout-monthly"));
    fireEvent.click(screen.getByTestId("plan-checkout-yearly"));
    expect(onCheckout.mock.calls).toEqual([["monthly"], ["yearly"]]);
  });
});
