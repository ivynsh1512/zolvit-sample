import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { LogOut, Mail, Phone, Shield, ChevronRight, Bell, HelpCircle, FileText, Gift, Wallet, Trash2 } from "lucide-react-native";
import { useAuth } from "../../src/auth";
import { api } from "../../src/api";
import { registerForPushNotifications } from "../../src/push";
import { colors, spacing, radius, formatINR } from "../../src/theme";

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    // Register for push notifications (no-op on web/simulator)
    registerForPushNotifications();
    // Refresh wallet balance
    refreshUser();
    // Fetch unread count
    api.notifications().then((res) => setUnread(res.unread || 0)).catch(() => {});
  }, [refreshUser]);

  const onLogout = async () => {
    await logout();
    router.replace("/(auth)/login");
  };

  const initials = (user?.name || "U").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  if (!user) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]} testID="profile-guest-screen">
        <View style={{ flex: 1, justifyContent: "center", padding: spacing.lg, maxWidth: 440, width: "100%", alignSelf: "center" }}>
          <Text style={styles.h1}>Account</Text>
          <Text style={{ fontSize: 14, color: colors.textSecondary, marginTop: 6, marginBottom: spacing.lg }}>
            Sign in or create an account to track orders, upload documents, and view invoices.
          </Text>
          <TouchableOpacity
            testID="guest-signin-button"
            style={{ height: 52, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginBottom: spacing.sm }}
            onPress={() => router.push("/(auth)/login")}
          >
            <Text style={{ color: colors.primaryFg, fontSize: 15, fontWeight: "700" }}>Sign In / Continue with Google</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="guest-signup-button"
            style={{ height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" }}
            onPress={() => router.push("/(auth)/signup")}
          >
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: "700" }}>Create Account</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="profile-screen">
      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        <Text style={styles.h1}>Profile</Text>

        <View style={styles.userCard}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View>
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <Text style={styles.name}>{user?.name}</Text>
            <View style={styles.row}>
              <Mail size={12} color={colors.textSecondary} />
              <Text style={styles.info}>{user?.email}</Text>
            </View>
            {user?.phone ? (
              <View style={styles.row}>
                <Phone size={12} color={colors.textSecondary} />
                <Text style={styles.info}>{user.phone}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Wallet quick stat */}
        <TouchableOpacity testID="open-refer" style={styles.walletStat} onPress={() => router.push("/refer")}>
          <View style={styles.walletStatIcon}><Wallet color={colors.accent} size={18} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.walletStatLabel}>Wallet & Referrals</Text>
            <Text style={styles.walletStatVal}>{formatINR(user?.wallet_balance || 0)} available</Text>
          </View>
          <View style={styles.codePill}>
            <Gift color={colors.accent} size={10} />
            <Text style={styles.codePillText}>{user?.referral_code || "—"}</Text>
          </View>
        </TouchableOpacity>

        {user?.role === "admin" || user?.role === "super_admin" ? (
          <TouchableOpacity testID="goto-admin" style={styles.adminCta} onPress={() => router.push("/admin")}>
            <Shield color="#fff" size={18} />
            <Text style={styles.adminCtaText}>Open Admin Dashboard</Text>
            <ChevronRight color="#fff" size={18} />
          </TouchableOpacity>
        ) : null}

        <Text style={styles.section}>Account</Text>
        <View style={styles.list}>
          <MenuRow icon={<FileText size={18} color={colors.text} />} label="My Orders" onPress={() => router.push("/(tabs)/orders")} testID="menu-orders" />
          <MenuRow icon={<Gift size={18} color={colors.text} />} label="Refer & Earn" sub={`Earn ₹100 per friend`} onPress={() => router.push("/refer")} testID="menu-refer" />
          <MenuRow
            icon={<Bell size={18} color={colors.text} />}
            label="Notifications"
            badge={unread > 0 ? String(unread) : undefined}
            onPress={() => router.push("/notifications")}
            testID="menu-notifications"
          />
          <MenuRow icon={<HelpCircle size={18} color={colors.text} />} label="Help & Support" onPress={() => router.push("/support")} testID="menu-help" />
          <MenuRow icon={<Shield size={18} color={colors.text} />} label="Privacy Policy" onPress={() => router.push("/legal/privacy")} testID="menu-privacy" />
          <MenuRow icon={<FileText size={18} color={colors.text} />} label="Terms & Conditions" onPress={() => router.push("/legal/terms")} testID="menu-terms" />
          <MenuRow icon={<Trash2 size={18} color={colors.error} />} label="Delete Account" onPress={() => router.push("/delete-account")} testID="menu-delete-account" />
        </View>

        <TouchableOpacity testID="logout-button" style={styles.logoutBtn} onPress={onLogout}>
          <LogOut color={colors.error} size={18} />
          <Text style={styles.logoutText}>Sign out</Text>
        </TouchableOpacity>

        <Text style={styles.version}>TaxLegal Pro v1.1 · Made in India 🇮🇳</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

type MenuRowProps = {
  icon: ReactNode;
  label: string;
  sub?: string;
  onPress?: () => void;
  testID: string;
  badge?: string;
};

function MenuRow({ icon, label, sub, onPress, testID, badge }: MenuRowProps) {
  return (
    <TouchableOpacity testID={testID} style={styles.menuRow} onPress={onPress}>
      <View style={styles.menuIcon}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.menuLabel}>{label}</Text>
        {sub ? <Text style={styles.menuSub}>{sub}</Text> : null}
      </View>
      {badge ? <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View> : null}
      <ChevronRight color={colors.textTertiary} size={18} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  h1: { fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.8, marginBottom: spacing.lg },
  userCard: {
    flexDirection: "row", alignItems: "center",
    padding: spacing.md, backgroundColor: colors.bgMuted, borderRadius: radius.lg,
  },
  avatar: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
  },
  avatarText: { color: "#fff", fontSize: 20, fontWeight: "800" },
  name: { fontSize: 18, fontWeight: "800", color: colors.text },
  row: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  info: { fontSize: 13, color: colors.textSecondary },
  walletStat: {
    flexDirection: "row", alignItems: "center", gap: spacing.sm,
    padding: spacing.md, marginTop: spacing.md,
    backgroundColor: colors.accentSoft, borderRadius: radius.lg,
  },
  walletStatIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  walletStatLabel: { fontSize: 11, fontWeight: "800", color: colors.accentDark, letterSpacing: 0.5 },
  walletStatVal: { fontSize: 16, fontWeight: "800", color: colors.text, marginTop: 2 },
  codePill: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 8, paddingVertical: 4, backgroundColor: "#fff", borderRadius: radius.pill,
  },
  codePillText: { fontSize: 10, fontWeight: "800", color: colors.accentDark, letterSpacing: 0.5 },
  adminCta: {
    flexDirection: "row", alignItems: "center", gap: spacing.sm,
    backgroundColor: colors.primary, padding: spacing.md, borderRadius: radius.lg,
    marginTop: spacing.md,
  },
  adminCtaText: { color: "#fff", fontWeight: "700", fontSize: 15, flex: 1 },
  section: { fontSize: 12, fontWeight: "800", color: colors.textSecondary, marginTop: spacing.lg, marginBottom: spacing.sm, letterSpacing: 0.6 },
  list: {
    backgroundColor: colors.card, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, overflow: "hidden",
  },
  menuRow: {
    flexDirection: "row", alignItems: "center", gap: spacing.md,
    padding: spacing.md, borderBottomWidth: 1, borderColor: colors.border,
  },
  menuIcon: { width: 32, height: 32, borderRadius: radius.sm, backgroundColor: colors.bgMuted, alignItems: "center", justifyContent: "center" },
  menuLabel: { fontSize: 15, fontWeight: "600", color: colors.text },
  menuSub: { fontSize: 11, color: colors.accent, fontWeight: "700", marginTop: 2 },
  badge: { backgroundColor: colors.error, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.pill, minWidth: 18, alignItems: "center" },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  logoutBtn: {
    flexDirection: "row", alignItems: "center", gap: 10,
    padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.errorSoft,
    backgroundColor: colors.errorSoft, marginTop: spacing.lg, justifyContent: "center",
  },
  logoutText: { color: colors.error, fontWeight: "700", fontSize: 15 },
  version: { textAlign: "center", color: colors.textTertiary, fontSize: 11, marginTop: spacing.lg },
});
