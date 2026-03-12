export const AppColors = {
  primaryBg: "#F8FAFC",
  secondaryBg: "#FFFFFF",
  textPrimary: "#111827",
  textSecondary: "#6B7280",
  highlightColor: "#FF6B6B",
  subtleGray: "#E5E7EB",
  myLight: "#111827",
  myDark: "#374151",
} as const;

export type AppColorKey = keyof typeof AppColors;
