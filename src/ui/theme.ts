/**
 * Uygulama genelinde ortak tasarım değerleri.
 * Yön (steps.txt): açık gri zemin, beyaz kartlar, tek ana renk (sakin mavi),
 * 8 px tabanlı boşluk, 14–16 px kart köşesi, düşük kontrastlı sınırlar.
 */
export const colors = {
  background: "#f4f6f8",
  surface: "#ffffff",
  surfaceMuted: "#f7f8fa",

  border: "#dfe3e8",
  /** Yazı kutusu kenarı; beyazda 3:1 üstünde. */
  borderStrong: "#7d8794",

  text: "#141a21",
  textMuted: "#5b6672",
  textSubtle: "#66707b",

  primary: "#1a5fd0",
  primarySoft: "#e8f0fd",
  onPrimary: "#ffffff",

  success: "#176b2c",
  successSoft: "#eaf6ee",

  danger: "#b42318",
  dangerSoft: "#fdf0ef",

  warning: "#8a5a00",
  warningSoft: "#fff8e6",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  label: { fontSize: 14, fontWeight: "600" as const, color: colors.textMuted },
  body: { fontSize: 16, color: colors.text },
  title: { fontSize: 17, fontWeight: "800" as const, color: colors.text },
  hint: { fontSize: 13, color: colors.textSubtle },
  error: { fontSize: 13, fontWeight: "600" as const, color: colors.danger },
} as const;

/** Rahat dokunma hedefi (Android/iOS önerisi ~44–48 px). */
export const touchTarget = 48;
/** Sahada en çok basılan düğmeler (imzaya geç, imzala). */
export const fieldTarget = 56;
