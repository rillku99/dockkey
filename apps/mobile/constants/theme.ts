/**
 * DockKey design tokens.
 * Coral (#F2705B) dipakai sebagai aksen brand di atas burgundy (#4E0D16),
 * coral-deep (#B84330) untuk teks/tombol yang butuh kontras WCAG AA.
 */
export const colors = {
  cream: "#FFF8EC",
  burgundy: "#4E0D16",
  coral: "#F2705B",
  coralDeep: "#B84330",
  ink: "#2A1015",
  muted: "#6E4A50",
  surface: "#FFFFFF",
  subtle: "#F9EDE0",
  line: "#EADBCB",
  success: "#2E6B4F",
  danger: "#B32424",
  overlay: "rgba(78, 13, 22, 0.45)"
} as const;

export const typography = {
  display: { fontSize: 30, fontWeight: "700" as const, lineHeight: 38, letterSpacing: -0.6 },
  title: { fontSize: 22, fontWeight: "700" as const, lineHeight: 29, letterSpacing: -0.3 },
  heading: { fontSize: 17, fontWeight: "600" as const, lineHeight: 24 },
  body: { fontSize: 15, fontWeight: "400" as const, lineHeight: 22 },
  caption: { fontSize: 13, fontWeight: "400" as const, lineHeight: 19 },
  label: { fontSize: 12, fontWeight: "600" as const, lineHeight: 17, letterSpacing: 0.5 }
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 36
} as const;

export const radius = {
  field: 12,
  card: 18,
  sheet: 24,
  pill: 999
} as const;

export const elevation = {
  card: { shadowColor: "#4E0D16", shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  raised: { shadowColor: "#4E0D16", shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 4 }
} as const;

export const theme = { colors, typography, spacing, radius, elevation } as const;
