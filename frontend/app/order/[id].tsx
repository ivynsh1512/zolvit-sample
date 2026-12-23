import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { ArrowLeft, CheckCircle2, Circle, Clock, CreditCard } from "lucide-react-native";
import { api } from "../../src/api";
import { colors, spacing, radius, formatINR } from "../../src/theme";

const STAGES = ["Order Placed", "Documents Received", "Under Process", "Filed / Submitted", "Completed"];

export default function OrderDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const o: any = await api.getOrder(String(id));
      setOrder(o);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, [id]));

  if (loading || !order) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  const currentIdx = STAGES.indexOf(order.status);
  const paid = order.payment_status === "paid";

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="order-detail">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Order Details</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}>
        <View style={styles.card}>
          <Text style={styles.orderId}>ORDER #{order.id.slice(0, 8).toUpperCase()}</Text>
          <Text style={styles.serviceName}>{order.service_name}</Text>
          <View style={styles.row}>
            <Text style={styles.amount}>{formatINR(order.amount)}</Text>
            {paid ? (
              <View style={[styles.pill, { backgroundColor: colors.successSoft }]}>
                <CheckCircle2 color={colors.success} size={12} />
                <Text style={[styles.pillText, { color: colors.success }]}>PAID</Text>
              </View>
            ) : (
              <View style={[styles.pill, { backgroundColor: colors.warningSoft }]}>
                <Clock color={colors.warning} size={12} />
                <Text style={[styles.pillText, { color: colors.warning }]}>PAYMENT PENDING</Text>
              </View>
            )}
          </View>
        </View>

        {!paid ? (
          <TouchableOpacity testID="pay-now-button" style={styles.payCta} onPress={() => router.push(`/checkout/${order.id}`)}>
            <CreditCard color="#fff" size={18} />
            <Text style={styles.payCtaText}>Complete Payment · {formatINR(order.amount)}</Text>
          </TouchableOpacity>
        ) : null}

        {paid ? (
          <View style={styles.actionsRow}>
            <TouchableOpacity testID="open-chat" style={styles.actionBtn} onPress={() => router.push(`/chat/${order.id}`)}>
              <Text style={styles.actionText}>💬 Chat</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="open-invoice" style={styles.actionBtn} onPress={() => router.push(`/invoice/${order.id}`)}>
              <Text style={styles.actionText}>📄 Invoice</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {order.assigned_expert_name ? (
          <View style={styles.expertCard} testID="assigned-expert">
            <View style={styles.expertAvatar}><Text style={styles.expertInitial}>{order.assigned_expert_name[0]}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.expertLabel}>YOUR EXPERT</Text>
              <Text style={styles.expertName}>{order.assigned_expert_name}</Text>
              <Text style={styles.expertRole}>{order.assigned_expert_role}</Text>
            </View>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Order Progress</Text>
        <View style={styles.timeline}>
          {STAGES.map((stage, idx) => {
            const done = idx <= currentIdx;
            const active = idx === currentIdx;
            return (
              <View key={stage} style={styles.stageRow}>
                <View style={styles.stageIconWrap}>
                  {done ? (
                    <View style={[styles.stageDot, { backgroundColor: active ? colors.accent : colors.success }]}>
                      <CheckCircle2 color="#fff" size={14} />
                    </View>
                  ) : (
                    <View style={styles.stageDotEmpty}>
                      <Circle color={colors.textTertiary} size={14} />
                    </View>
                  )}
                  {idx < STAGES.length - 1 ? (
                    <View style={[styles.stageLine, { backgroundColor: idx < currentIdx ? colors.success : colors.border }]} />
                  ) : null}
                </View>
                <View style={{ flex: 1, paddingBottom: spacing.md }}>
                  <Text style={[styles.stageLabel, { color: done ? colors.text : colors.textTertiary, fontWeight: active ? "800" : "600" }]}>
                    {stage}
                  </Text>
                  {active ? <Text style={styles.stageNote}>Currently in progress</Text> : null}
                </View>
              </View>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>Activity</Text>
        <View style={styles.activityCard}>
          {order.timeline.map((t: any, idx: number) => (
            <View key={idx} style={styles.activityRow}>
              <View style={styles.activityDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.activityStage}>{t.stage}</Text>
                {t.note ? <Text style={styles.activityNote}>{t.note}</Text> : null}
                <Text style={styles.activityTime}>{new Date(t.at).toLocaleString("en-IN")}</Text>
              </View>
            </View>
          ))}
        </View>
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
  card: {
    backgroundColor: colors.bgMuted, borderRadius: radius.lg, padding: spacing.md,
  },
  orderId: { fontSize: 11, color: colors.textSecondary, fontWeight: "800", letterSpacing: 0.6 },
  serviceName: { fontSize: 20, fontWeight: "800", color: colors.text, marginTop: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.md },
  amount: { fontSize: 22, fontWeight: "800", color: colors.text },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  pillText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  payCta: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm,
    backgroundColor: colors.accent, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md,
  },
  payCtaText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: colors.text, marginTop: spacing.xl, marginBottom: spacing.md, letterSpacing: -0.3 },
  timeline: { paddingLeft: spacing.xs },
  stageRow: { flexDirection: "row", gap: spacing.md },
  stageIconWrap: { alignItems: "center", width: 28 },
  stageDot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  stageDotEmpty: {
    width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center",
    borderWidth: 2, borderColor: colors.border, backgroundColor: colors.bg,
  },
  stageLine: { width: 2, flex: 1, marginTop: 2 },
  stageLabel: { fontSize: 14, marginTop: 4 },
  stageNote: { fontSize: 12, color: colors.accent, fontWeight: "600", marginTop: 2 },
  activityCard: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  activityRow: { flexDirection: "row", gap: spacing.md, paddingVertical: spacing.sm },
  activityDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, marginTop: 8 },
  activityStage: { fontSize: 14, fontWeight: "700", color: colors.text },
  activityNote: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  activityTime: { fontSize: 11, color: colors.textTertiary, marginTop: 4 },
  actionsRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  actionBtn: { flex: 1, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: "center" },
  actionText: { fontSize: 14, fontWeight: "700", color: colors.text },
  expertCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md, padding: spacing.md, backgroundColor: colors.accentSoft, borderRadius: radius.lg },
  expertAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  expertInitial: { color: "#fff", fontSize: 18, fontWeight: "800" },
  expertLabel: { fontSize: 9, fontWeight: "800", color: colors.accentDark, letterSpacing: 0.6 },
  expertName: { fontSize: 14, fontWeight: "800", color: colors.text, marginTop: 2 },
  expertRole: { fontSize: 11, color: colors.textSecondary, fontWeight: "600" },
});
