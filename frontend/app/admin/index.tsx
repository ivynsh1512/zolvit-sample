import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl, FlatList, Alert, Modal, Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import {
  Users, ShoppingBag, IndianRupee, TrendingUp, LogOut, CheckCircle2,
  Filter, ChevronRight, X,
} from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { colors, spacing, radius, formatINR } from "../../src/theme";

const STAGES = ["Order Placed", "Documents Received", "Under Process", "Filed / Submitted", "Completed"];

export default function AdminDashboard() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [stats, setStats] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string>("All");
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);

  useEffect(() => {
    if (user && user.role !== "admin") router.replace("/(tabs)/home");
  }, [user]);

  const load = async () => {
    try {
      const [s, o]: any = await Promise.all([api.adminStats(), api.adminOrders(filter === "All" ? undefined : filter)]);
      setStats(s);
      setOrders(o);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, [filter]));

  const onRefresh = () => { setRefreshing(true); load(); };

  const updateStatus = async (newStatus: string) => {
    if (!selectedOrder) return;
    try {
      await api.adminUpdateOrder(selectedOrder.id, { status: newStatus, note: `Moved to ${newStatus} by admin` });
      setSelectedOrder(null);
      await load();
    } catch (e: any) {
      Alert.alert("Error", e.message);
    }
  };

  const onLogout = async () => { await logout(); router.replace("/(auth)/login"); };

  if (loading || !stats) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="admin-dashboard">
      <View style={styles.topBar}>
        <View>
          <Text style={styles.badge}>ADMIN</Text>
          <Text style={styles.topTitle}>Dashboard</Text>
        </View>
        <TouchableOpacity testID="admin-logout" onPress={onLogout} style={styles.logoutBtn}>
          <LogOut color={colors.text} size={16} />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.statsGrid}>
          <StatCard icon={<IndianRupee color={colors.accent} size={18} />} label="Revenue" value={formatINR(stats.total_revenue)} tint={colors.accentSoft} testID="stat-revenue" />
          <StatCard icon={<ShoppingBag color={colors.info} size={18} />} label="Total Orders" value={String(stats.total_orders)} tint={colors.infoSoft} testID="stat-orders" />
          <StatCard icon={<CheckCircle2 color={colors.success} size={18} />} label="Completed" value={String(stats.completed_orders)} tint={colors.successSoft} testID="stat-completed" />
          <StatCard icon={<Users color={colors.warning} size={18} />} label="Users" value={String(stats.total_users)} tint={colors.warningSoft} testID="stat-users" />
        </View>

        {/* Quick links */}
        <View style={styles.linksGrid}>
          <TouchableOpacity testID="link-services" style={styles.linkCard} onPress={() => router.push("/admin/services")}>
            <Text style={styles.linkEmoji}>🛠️</Text>
            <Text style={styles.linkText}>Services</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="link-experts" style={styles.linkCard} onPress={() => router.push("/admin/experts")}>
            <Text style={styles.linkEmoji}>👥</Text>
            <Text style={styles.linkText}>Experts</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="link-leads" style={styles.linkCard} onPress={() => router.push("/admin/leads")}>
            <Text style={styles.linkEmoji}>📞</Text>
            <Text style={styles.linkText}>Leads</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="link-analytics" style={styles.linkCard} onPress={() => router.push("/admin/analytics")}>
            <Text style={styles.linkEmoji}>📊</Text>
            <Text style={styles.linkText}>Analytics</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Orders ({orders.length})</Text>
          <TouchableOpacity testID="open-filter" style={styles.filterBtn} onPress={() => setFilterOpen(true)}>
            <Filter color={colors.text} size={14} />
            <Text style={styles.filterText}>{filter}</Text>
          </TouchableOpacity>
        </View>

        {orders.length === 0 ? (
          <View style={styles.empty}><Text style={styles.emptyText}>No orders with this status.</Text></View>
        ) : (
          <View style={{ gap: spacing.sm }}>
            {orders.map((o) => (
              <TouchableOpacity
                key={o.id}
                testID={`admin-order-${o.id}`}
                style={styles.orderCard}
                onPress={() => setSelectedOrder(o)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderIdText}>#{o.id.slice(0, 8).toUpperCase()} · {o.user_name}</Text>
                  <Text style={styles.orderService}>{o.service_name}</Text>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaAmount}>{formatINR(o.amount)}</Text>
                    <Text style={styles.metaDot}>·</Text>
                    <Text style={[styles.metaStatus, { color: o.payment_status === "paid" ? colors.success : colors.warning }]}>
                      {o.payment_status === "paid" ? "PAID" : "PENDING"}
                    </Text>
                  </View>
                </View>
                <View style={styles.statusTag}>
                  <Text style={styles.statusTagText}>{o.status}</Text>
                </View>
                <ChevronRight color={colors.textTertiary} size={16} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Filter Modal */}
      <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setFilterOpen(false)}>
          <Pressable style={styles.modalSheet}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Filter by status</Text>
              <TouchableOpacity onPress={() => setFilterOpen(false)}><X color={colors.text} size={20} /></TouchableOpacity>
            </View>
            {["All", ...STAGES].map((s) => (
              <TouchableOpacity
                key={s}
                testID={`filter-opt-${s.toLowerCase().replace(/\s+/g, "-")}`}
                style={[styles.modalOption, filter === s && { backgroundColor: colors.accentSoft }]}
                onPress={() => { setFilter(s); setFilterOpen(false); }}
              >
                <Text style={[styles.modalOptionText, filter === s && { color: colors.accentDark, fontWeight: "800" }]}>{s}</Text>
                {filter === s ? <CheckCircle2 color={colors.accent} size={18} /> : null}
              </TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Order Detail Modal */}
      <Modal visible={!!selectedOrder} transparent animationType="slide" onRequestClose={() => setSelectedOrder(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedOrder(null)}>
          <Pressable style={[styles.modalSheet, { maxHeight: "85%" }]}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Update Status</Text>
              <TouchableOpacity onPress={() => setSelectedOrder(null)}><X color={colors.text} size={20} /></TouchableOpacity>
            </View>
            {selectedOrder ? (
              <ScrollView>
                <View style={styles.detailBlock}>
                  <Text style={styles.detailLabel}>CUSTOMER</Text>
                  <Text style={styles.detailText}>{selectedOrder.user_name}</Text>
                  <Text style={styles.detailSub}>{selectedOrder.user_email}</Text>
                  {selectedOrder.user_phone ? <Text style={styles.detailSub}>{selectedOrder.user_phone}</Text> : null}
                </View>
                <View style={styles.detailBlock}>
                  <Text style={styles.detailLabel}>SERVICE</Text>
                  <Text style={styles.detailText}>{selectedOrder.service_name}</Text>
                  <Text style={styles.detailSub}>{formatINR(selectedOrder.amount)} · {selectedOrder.payment_status.toUpperCase()}</Text>
                </View>
                <View style={styles.detailBlock}>
                  <Text style={styles.detailLabel}>CURRENT STATUS</Text>
                  <Text style={styles.detailText}>{selectedOrder.status}</Text>
                </View>

                <Text style={styles.detailLabel}>CHANGE STATUS TO</Text>
                {STAGES.map((s) => (
                  <TouchableOpacity
                    key={s}
                    testID={`set-status-${s.toLowerCase().replace(/\s+/g, "-")}`}
                    style={[styles.statusOption, s === selectedOrder.status && { opacity: 0.4 }]}
                    disabled={s === selectedOrder.status}
                    onPress={() => updateStatus(s)}
                  >
                    <Text style={styles.statusOptionText}>{s}</Text>
                    {s === selectedOrder.status ? <Text style={styles.currentTag}>CURRENT</Text> : <ChevronRight color={colors.textTertiary} size={16} />}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function StatCard({ icon, label, value, tint, testID }: any) {
  return (
    <View style={[styles.statCard, { backgroundColor: tint }]} testID={testID}>
      <View style={styles.statIcon}>{icon}</View>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md,
  },
  badge: { fontSize: 10, color: colors.accent, fontWeight: "800", letterSpacing: 1 },
  topTitle: { fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.8, marginTop: 2 },
  logoutBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
  },
  logoutText: { fontSize: 12, fontWeight: "700", color: colors.text },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  statCard: { width: "47%", borderRadius: radius.lg, padding: spacing.md },
  statIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.7)", alignItems: "center", justifyContent: "center" },
  statLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: "700", letterSpacing: 0.4, marginTop: spacing.sm },
  statValue: { fontSize: 22, color: colors.text, fontWeight: "800", marginTop: 4, letterSpacing: -0.5 },
  sectionHead: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginTop: spacing.xl, marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: 18, fontWeight: "800", color: colors.text, letterSpacing: -0.3 },
  filterBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
  },
  filterText: { fontSize: 12, fontWeight: "700", color: colors.text },
  orderCard: {
    flexDirection: "row", alignItems: "center", gap: spacing.sm,
    padding: spacing.md, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg,
  },
  orderIdText: { fontSize: 11, color: colors.textSecondary, fontWeight: "700", letterSpacing: 0.4 },
  orderService: { fontSize: 14, fontWeight: "700", color: colors.text, marginTop: 2 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  metaAmount: { fontSize: 12, color: colors.text, fontWeight: "800" },
  metaDot: { color: colors.textTertiary },
  metaStatus: { fontSize: 10, fontWeight: "800", letterSpacing: 0.4 },
  statusTag: { backgroundColor: colors.bgMuted, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm },
  statusTagText: { fontSize: 10, fontWeight: "800", color: colors.text, letterSpacing: 0.3 },
  empty: { padding: spacing.xl, alignItems: "center" },
  emptyText: { color: colors.textSecondary, fontSize: 13 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    padding: spacing.lg, paddingBottom: spacing.xl,
  },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md },
  modalTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  modalOption: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: spacing.md, borderRadius: radius.md, marginBottom: 6,
  },
  modalOptionText: { fontSize: 14, color: colors.text, fontWeight: "600" },
  detailBlock: { marginBottom: spacing.md },
  detailLabel: { fontSize: 10, color: colors.textSecondary, fontWeight: "800", letterSpacing: 0.6, marginBottom: 4 },
  detailText: { fontSize: 15, color: colors.text, fontWeight: "700" },
  detailSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  statusOption: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    marginBottom: 6,
  },
  statusOptionText: { fontSize: 14, fontWeight: "700", color: colors.text },
  currentTag: { fontSize: 9, fontWeight: "800", color: colors.accent, letterSpacing: 0.5 },
  linksGrid: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  linkCard: { flex: 1, padding: spacing.md, alignItems: "center", backgroundColor: colors.bgMuted, borderRadius: radius.lg },
  linkEmoji: { fontSize: 24 },
  linkText: { fontSize: 12, fontWeight: "800", color: colors.text, marginTop: 6 },
});
