export const colors = {
  bg: "#FFFFFF",
  bgMuted: "#F4F4F5",
  bgDark: "#09090B",
  card: "#FFFFFF",
  border: "#E4E4E7",
  borderStrong: "#D4D4D8",
  text: "#09090B",
  textSecondary: "#71717A",
  textTertiary: "#A1A1AA",
  accent: "#10B981",
  accentDark: "#059669",
  accentSoft: "#D1FAE5",
  primary: "#09090B",
  primaryFg: "#FFFFFF",
  success: "#059669",
  successSoft: "#D1FAE5",
  warning: "#D97706",
  warningSoft: "#FEF3C7",
  error: "#DC2626",
  errorSoft: "#FEE2E2",
  info: "#2563EB",
  infoSoft: "#DBEAFE",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
};

export const shadow = {
  sm: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  md: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
};

export const formatINR = (amount: number) =>
  `₹${amount.toLocaleString("en-IN")}`;

export const CATEGORY_META: Record<string, { color: string; soft: string; emoji: string }> = {
  "Tax Filing": { color: "#10B981", soft: "#D1FAE5", emoji: "📊" },
  "GST": { color: "#2563EB", soft: "#DBEAFE", emoji: "🧾" },
  "Company Registration": { color: "#7C3AED", soft: "#EDE9FE", emoji: "🏢" },
  "Licenses": { color: "#D97706", soft: "#FEF3C7", emoji: "📜" },
  "Intellectual Property": { color: "#DC2626", soft: "#FEE2E2", emoji: "🛡️" },
};
