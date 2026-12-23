import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Share, Alert,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import {
  ArrowLeft, Gift, Wallet, Copy, Share2, Users, Trophy, ArrowRight,
} from "lucide-react-native";
import { api } from "../src/api";
import { colors, spacing, radius, formatINR } from "../src/theme";

export default function ReferScreen() {
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [wallet, setWallet] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [r, w]: any = await Promise.all([api.myReferral(), api.myWallet()]);
      setData(r);
      setWallet(w);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const onCopy = async () => {
    if (!data?.code) return;
    try {
      await Clipboard.setStringAsync(data.code);
      Alert.alert("Copied", `Referral code ${data.code} copied to clipboard.`);
    } catch {
      Alert.alert("Code", data.code);
    }
  };

  const onShare = async () => {
    if (!data?.code) return;
    try {
      await Share.share({
        message:
          `Hey! I'm using TaxLegal Pro for my tax & legal filings — fast, expert CAs, secure. ` +
          `Sign up with my code "${data.code}" and get ₹${data.referee_bonus} instant credit. https://taxlegal.pro`,
      });
    } catch {}
  };

  if (loading) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="refer-screen">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Refer & Earn</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl }}>
        {/* Hero card */}
        <View style={styles.hero}>
          <View style={styles.heroIcon}><Gift color={colors.accent} size={28} strokeWidth={2.5} /></View>
          <Text style={styles.heroTitle}>Earn ₹{data?.referral_reward} per friend</Text>
          <Text style={styles.heroDesc}>
            Friends get ₹{data?.referee_bonus} signup credit. You get ₹{data?.referral_reward} when they make their first paid order.
          </Text>
        </View>

        {/* Wallet */}
        <View style={styles.walletCard}>
          <View style={styles.walletIcon}><Wallet color="#fff" size={20} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.walletLabel}>Wallet balance</Text>
            <Text style={styles.walletAmount}>{formatINR(wallet?.balance || 0)}</Text>
          </View>
          <Text style={styles.walletHint}>Auto-applied at checkout</Text>
        </View>

        {/* Referral code */}
        <Text style={styles.section}>Your referral code</Text>
        <View style={styles.codeCard}>
          <Text style={styles.codeText} testID="referral-code">{data?.code}</Text>
          <View style={styles.codeBtns}>
            <TouchableOpacity testID="copy-code" style={styles.codeBtn} onPress={onCopy}>
              <Copy color={colors.text} size={14} />
              <Text style={styles.codeBtnText}>Copy</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="share-code" style={[styles.codeBtn, styles.codeBtnPrimary]} onPress={onShare}>
              <Share2 color="#fff" size={14} />
              <Text style={[styles.codeBtnText, { color: "#fff" }]}>Share</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: colors.infoSoft }]} testID="stat-referees">
            <Users color={colors.info} size={18} />
            <Text style={styles.statNum}>{data?.total_referees || 0}</Text>
            <Text style={styles.statLabel}>Friends invited</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.successSoft }]} testID="stat-earned">
            <Trophy color={colors.success} size={18} />
            <Text style={styles.statNum}>{formatINR((data?.successful_paid || 0) * (data?.referral_reward || 0))}</Text>
            <Text style={styles.statLabel}>Earned</Text>
          </View>
        </View>

        {/* Wallet history */}
        <Text style={styles.section}>Wallet history</Text>
        {wallet?.transactions?.length ? (
          <View style={styles.histCard}>
            {wallet.transactions.map((t: any) => (
              <View key={t.id} style={styles.histRow}>
                <View style={[styles.histDot, { backgroundColor: t.amount > 0 ? colors.success : colors.error }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.histReason}>{t.reason}</Text>
                  <Text style={styles.histTime}>{new Date(t.created_at).toLocaleString("en-IN")}</Text>
                </View>
                <Text style={[styles.histAmount, { color: t.amount > 0 ? colors.success : colors.error }]}>
                  {t.amount > 0 ? "+" : ""}{formatINR(t.amount)}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No wallet activity yet. Share your code to start earning!</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderBottomWidth: 1, borderColor: colors.border,
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  hero: {
    backgroundColor: colors.bgMuted, borderRadius: radius.lg, padding: spacing.lg, alignItems: "flex-start",
  },
  heroIcon: {
    width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.accentSoft,
    alignItems: "center", justifyContent: "center", marginBottom: spacing.sm,
  },
  heroTitle: { fontSize: 26, fontWeight: "800", color: colors.text, letterSpacing: -0.7 },
  heroDesc: { fontSize: 14, color: colors.textSecondary, marginTop: 6, lineHeight: 20 },
  walletCard: {
    flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md,
    backgroundColor: colors.primary, borderRadius: radius.lg, marginTop: spacing.md,
  },
  walletIcon: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(16,185,129,0.2)",
    alignItems: "center", justifyContent: "center",
  },
  walletLabel: { fontSize: 11, color: "#A1A1AA", fontWeight: "700", letterSpacing: 0.5 },
  walletAmount: { fontSize: 24, fontWeight: "800", color: "#fff", marginTop: 2 },
  walletHint: { fontSize: 10, color: colors.accent, fontWeight: "700" },
  section: { fontSize: 12, fontWeight: "800", color: colors.textSecondary, marginTop: spacing.lg, marginBottom: spacing.sm, letterSpacing: 0.6 },
  codeCard: {
    backgroundColor: colors.card, borderWidth: 2, borderColor: colors.accent, borderStyle: "dashed",
    borderRadius: radius.lg, padding: spacing.md, alignItems: "center",
  },
  codeText: { fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: 4, marginVertical: spacing.sm },
  codeBtns: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  codeBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
  },
  codeBtnPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  codeBtnText: { fontSize: 13, fontWeight: "700", color: colors.text },
  statsRow: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  statCard: { flex: 1, padding: spacing.md, borderRadius: radius.lg },
  statNum: { fontSize: 22, fontWeight: "800", color: colors.text, marginTop: spacing.sm, letterSpacing: -0.5 },
  statLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: "700", marginTop: 2 },
  histCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, overflow: "hidden" },
  histRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderBottomWidth: 1, borderColor: colors.border },
  histDot: { width: 8, height: 8, borderRadius: 4 },
  histReason: { fontSize: 13, color: colors.text, fontWeight: "600" },
  histTime: { fontSize: 11, color: colors.textTertiary, marginTop: 2 },
  histAmount: { fontSize: 14, fontWeight: "800" },
  empty: { padding: spacing.lg, backgroundColor: colors.bgMuted, borderRadius: radius.lg, alignItems: "center" },
  emptyText: { fontSize: 13, color: colors.textSecondary, textAlign: "center" },
});
