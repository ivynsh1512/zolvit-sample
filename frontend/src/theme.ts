import { Platform } from "react-native";

export const colors = {
  bg: "#FFFFFF",
  bgMuted: "#F2F5F8",
  bgSubtle: "#EEF1F6",
  bgDark: "#0F2B48",
  navy: "#0F2B48",
  navyDark: "#0A1E33",
  brand: "#2563EB",
  brandSoft: "#EFF6FF",
  card: "#FFFFFF",
  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  text: "#181C32",
  textSecondary: "#475569",
  textTertiary: "#94A3B8",
  accent: "#059669",
  accentBright: "#10B981",
  accentDark: "#047857",
  accentSoft: "#ECFDF5",
  accentBorder: "#A7F3D0",
  primary: "#1A73E8",
  primaryDark: "#1557B0",
  primaryFg: "#FFFFFF",
  amber: "#F59E0B",
  amberSoft: "#FEF3C7",
  success: "#059669",
  successSoft: "#ECFDF5",
  warning: "#D97706",
  warningSoft: "#FEF3C7",
  error: "#DC2626",
  errorSoft: "#FEF2F2",
  info: "#2563EB",
  infoSoft: "#EFF6FF",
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
  xl: 22,
  pill: 999,
};

export const shadow = {
  sm: Platform.select({
    web: { boxShadow: "0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)" },
    default: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 3,
      elevation: 1,
    },
  }),
  md: Platform.select({
    web: { boxShadow: "0 4px 16px rgba(15, 23, 42, 0.07), 0 1px 3px rgba(15, 23, 42, 0.04)" },
    default: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.07,
      shadowRadius: 8,
      elevation: 3,
    },
  }),
  lg: Platform.select({
    web: { boxShadow: "0 12px 32px rgba(15, 23, 42, 0.09), 0 2px 6px rgba(15, 23, 42, 0.04)" },
    default: {
      shadowColor: "#0F172A",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.1,
      shadowRadius: 16,
      elevation: 5,
    },
  }),
};

export const formatINR = (amount: number) =>
  `₹${amount.toLocaleString("en-IN")}`;

export const CATEGORY_META: Record<string, { color: string; soft: string; emoji: string }> = {
  "Tax Filing": { color: "#059669", soft: "#ECFDF5", emoji: "📊" },
  "GST": { color: "#2563EB", soft: "#EFF6FF", emoji: "🧾" },
  "Company Registration": { color: "#7C3AED", soft: "#F5F3FF", emoji: "🏢" },
  "Licenses": { color: "#D97706", soft: "#FFFBEB", emoji: "📜" },
  "Intellectual Property": { color: "#DC2626", soft: "#FEF2F2", emoji: "🛡️" },
};
