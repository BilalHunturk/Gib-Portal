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
  borderStrong: "#c5ccd6",

  text: "#141a21",
  textMuted: "#5b6672",
  textSubtle: "#8a949f",

  primary: "#1f6feb",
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
  label: { fontSize: 13, fontWeight: "600" as const, color: colors.textMuted },
  body: { fontSize: 15, color: colors.text },
  title: { fontSize: 17, fontWeight: "800" as const, color: colors.text },
  hint: { fontSize: 12, color: colors.textSubtle },
  error: { fontSize: 12, fontWeight: "600" as const, color: colors.danger },
} as const;

/** Rahat dokunma hedefi (Android/iOS önerisi ~44–48 px). */
export const touchTarget = 48;
