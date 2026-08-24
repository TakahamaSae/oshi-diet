export const THEME_PRESETS = ["sakura", "lavender", "mint", "peach", "sky", "berry", "y2k", "night"] as const;
export type ThemePreset = (typeof THEME_PRESETS)[number];

export const FONT_FAMILIES = ["rounded", "clean", "classic"] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

export const FONT_SIZES = ["small", "standard", "large"] as const;
export type FontSize = (typeof FONT_SIZES)[number];

export const DENSITIES = ["relaxed", "standard", "compact"] as const;
export type Density = (typeof DENSITIES)[number];

export const DISPLAY_PREFERENCE_DEFAULTS = {
  preset: "sakura" as ThemePreset,
  fontFamily: "rounded" as FontFamily,
  fontSize: "standard" as FontSize,
  density: "standard" as Density,
};

export const THEME_PRESET_META: Record<ThemePreset, { name: string; note: string; color: string; soft: string }> = {
  sakura: { name: "さくらミルク", note: "やさしい推し活日和", color: "#db5a82", soft: "#fff1f5" },
  lavender: { name: "ラベンダー夢色", note: "透明感のある夜", color: "#8667d8", soft: "#f2efff" },
  mint: { name: "ミントソーダ", note: "すっきり気分転換", color: "#3aab91", soft: "#eafaf5" },
  peach: { name: "ピーチティー", note: "あたたかく前向き", color: "#e9805e", soft: "#fff2eb" },
  sky: { name: "そらラムネ", note: "軽やかに一歩ずつ", color: "#4c9dd8", soft: "#edf7ff" },
  berry: { name: "ベリーベルベット", note: "大人かわいい余韻", color: "#a853a7", soft: "#faeffb" },
  y2k: { name: "Y2Kポップ", note: "ビビッドに気分UP", color: "#28a9d6", soft: "#effcff" },
  night: { name: "ナイトブルー", note: "落ち着く夜の推し活", color: "#5367b8", soft: "#eef0ff" },
};

export const FONT_FAMILY_META: Record<FontFamily, { name: string; sample: string }> = {
  rounded: { name: "まる文字", sample: "M PLUS Rounded 1c" },
  clean: { name: "すっきり", sample: "Noto Sans JP" },
  classic: { name: "やわらか明朝風", sample: "Zen Maru Gothic" },
};
