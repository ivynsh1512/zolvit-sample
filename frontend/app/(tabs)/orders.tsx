import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { Package, ArrowRight, CheckCircle2, Clock } from "lucide-react-native";
import { api } from "../../src/api";
import { colors, spacing, radius, formatINR } from "../../src/theme";

const STATUS_COLOR: Record<string, { c: string; bg: string }> = {
  "Order Placed": { c: colors.info, bg: colors.infoSoft },
  "Documents Received": { c: colors.info, bg: colors.infoSoft },
  "Under Process": { c: colors.warning, bg: colors.warningSoft },
  "Filed / Submitted": { c: colors.accent, bg: colors.accentSoft },
  "Completed": { c: colors.success, bg: colors.successSoft },
};

export default function OrdersScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const res: any = await api.myOrders();
      setOrders(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const onRefresh = () => { setRefreshing(true); load(); };

  if (loading) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="orders-screen">
      <View style={styles.header}>
        <Text style={styles.title}>My Orders</Text>
        <Text style={styles.subtitle}>Track all your filings in one place</Text>
      </View>

      {orders.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}><Package color={colors.textSecondary} size={32} /></View>
          <Text style={styles.emptyTitle}>No orders yet</Text>
          <Text style={styles.emptyDesc}>Browse our services and book one to get started</Text>
          <TouchableOpacity testID="browse-services" style={styles.emptyBtn} onPress={() => router.push("/(tabs)/services")}>
            <Text style={styles.emptyBtnText}>Browse Services</Text>
            <ArrowRight color="#fff" size={16} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {orders.map((o) => {
            const sc = STATUS_COLOR[o.status] || { c: colors.textSecondary, bg: colors.bgMuted };
            const paid = o.payment_status === "paid";
            return (
              <TouchableOpacity
                key={o.id}
                testID={`order-${o.id}`}
                style={styles.card}
                onPress={() => router.push(`/order/${o.id}`)}
              >
                <View style={styles.cardTop}>
                  <Text style={styles.orderId}>#{o.id.slice(0, 8).toUpperCase()}</Text>
                  <View style={[styles.statusPill, { backgroundColor: sc.bg }]}>
                    <Text style={[styles.statusText, { color: sc.c }]}>{o.status}</Text>
                  </View>
                </View>
                <Text style={styles.orderName}>{o.service_name}</Text>
                <View style={styles.cardBottom}>
                  <Text style={styles.orderAmount}>{formatINR(o.amount)}</Text>
                  <View style={[styles.payPill, paid ? styles.payPaid : styles.payPending]}>
                    {paid ? <CheckCircle2 color={colors.success} size={12} /> : <Clock color={colors.warning} size={12} />}
                    <Text style={[styles.payText, { color: paid ? colors.success : colors.warning }]}>
                      {paid ? "PAID" : "PAYMENT PENDING"}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md },
  title: { fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.8 },
  subtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.xl },
  emptyIcon: {
    width: 72, height: 72, borderRadius: 36, backgroundColor: colors.bgMuted,
    alignItems: "center", justifyContent: "center", marginBottom: spacing.md,
  },
  emptyTitle: { fontSize: 20, fontWeight: "800", color: colors.text },
  emptyDesc: { fontSize: 14, color: colors.textSecondary, textAlign: "center", marginTop: 6, marginBottom: spacing.lg },
  emptyBtn: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingHorizontal: spacing.lg, paddingVertical: 14, borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  emptyBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  card: {
    backgroundColor: colors.card, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, padding: spacing.md,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  orderId: { fontSize: 11, color: colors.textSecondary, fontWeight: "700", letterSpacing: 0.5 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  statusText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.4 },
  orderName: { fontSize: 16, fontWeight: "700", color: colors.text, marginTop: 6 },
  cardBottom: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: colors.border,
  },
  orderAmount: { fontSize: 18, fontWeight: "800", color: colors.text },
  payPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill },
  payPaid: { backgroundColor: colors.successSoft },
  payPending: { backgroundColor: colors.warningSoft },
  payText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
});
