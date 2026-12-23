import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl, Alert, Modal, Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import {
  Users, ShoppingBag, IndianRupee, LogOut, CheckCircle2,
  Filter, ChevronRight, X, Briefcase, PhoneCall, BarChart3, ShieldCheck, ExternalLink,
} from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { colors, spacing, radius, shadow, formatINR } from "../../src/theme";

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
    if (user && user.role !== "admin" && user.role !== "super_admin") {
      router.replace("/(tabs)/home");
    }
  }, [user, router]);

  const load = useCallback(async () => {
    try {
      const [s, o]: any = await Promise.all([
        api.adminStats(),
        api.adminOrders(filter === "All" ? undefined : filter),
      ]);
      setStats(s);
      setOrders(o);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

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
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="admin-dashboard">
      <View style={styles.topBarWrap}>
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <View style={styles.logoBox}>
              <ShieldCheck color={colors.accent} size={20} strokeWidth={2.4} />
            </View>
            <View>
              <Text style={styles.badge}>ADMIN CONSOLE</Text>
              <Text style={styles.topTitle}>Wadhwani LegalPro Operations</Text>
            </View>
          </View>
          <View style={styles.topActions}>
            <TouchableOpacity onPress={() => router.push("/(tabs)/home")} style={styles.ghostBtn}>
              <ExternalLink color={colors.textSecondary} size={15} />
              <Text style={styles.ghostBtnText}>Storefront</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="admin-logout" onPress={onLogout} style={styles.logoutBtn}>
              <LogOut color={colors.text} size={15} />
              <Text style={styles.logoutText}>Sign out</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.statsGrid}>
          <StatCard icon={<IndianRupee color={colors.accent} size={18} />} label="Total Revenue" value={formatINR(stats.total_revenue || 0)} iconBg={colors.accentSoft} testID="stat-revenue" />
          <StatCard icon={<ShoppingBag color={colors.info} size={18} />} label="Total Orders" value={String(stats.total_orders || 0)} iconBg={colors.infoSoft} testID="stat-orders" />
          <StatCard icon={<CheckCircle2 color={colors.success} size={18} />} label="Completed" value={String(stats.completed_orders || 0)} iconBg={colors.successSoft} testID="stat-completed" />
          <StatCard icon={<Users color={colors.warning} size={18} />} label="Customers" value={String(stats.total_users || 0)} iconBg={colors.warningSoft} testID="stat-users" />
        </View>

        <View style={styles.linksGrid}>
          <TouchableOpacity testID="link-services" style={styles.linkCard} onPress={() => router.push("/admin/services")}>
            <View style={[styles.linkIconBox, { backgroundColor: colors.bgSubtle }]}>
              <Briefcase color={colors.text} size={18} strokeWidth={2} />
            </View>
            <Text style={styles.linkText}>Services</Text>
            <Text style={styles.linkSub}>Catalogue & pricing</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="link-experts" style={styles.linkCard} onPress={() => router.push("/admin/experts")}>
            <View style={[styles.linkIconBox, { backgroundColor: colors.infoSoft }]}>
              <Users color={colors.info} size={18} strokeWidth={2} />
            </View>
            <Text style={styles.linkText}>Experts</Text>
            <Text style={styles.linkSub}>CAs & legal team</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="link-leads" style={styles.linkCard} onPress={() => router.push("/admin/leads")}>
            <View style={[styles.linkIconBox, { backgroundColor: colors.accentSoft }]}>
              <PhoneCall color={colors.accent} size={18} strokeWidth={2} />
            </View>
            <Text style={styles.linkText}>Consultations</Text>
            <Text style={styles.linkSub}>Inbound leads</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="link-analytics" style={styles.linkCard} onPress={() => router.push("/admin/analytics")}>
            <View style={[styles.linkIconBox, { backgroundColor: colors.warningSoft }]}>
              <BarChart3 color={colors.warning} size={18} strokeWidth={2} />
            </View>
            <Text style={styles.linkText}>Analytics</Text>
            <Text style={styles.linkSub}>Revenue & trends</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionHead}>
          <View>
            <Text style={styles.sectionTitle}>Recent Orders</Text>
            <Text style={styles.sectionSub}>{orders.length} matching records</Text>
          </View>
          <TouchableOpacity testID="open-filter" style={styles.filterBtn} onPress={() => setFilterOpen(true)}>
            <Filter color={colors.textSecondary} size={14} />
            <Text style={styles.filterText}>{filter}</Text>
          </TouchableOpacity>
        </View>

        {orders.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No orders match the selected filter.</Text>
          </View>
        ) : (
          <View style={styles.ordersList}>
            {orders.map((o) => {
              const isPaid = o.payment_status === "paid";
              return (
                <TouchableOpacity
                  key={o.id}
                  testID={`admin-order-${o.id}`}
                  style={styles.orderCard}
                  onPress={() => setSelectedOrder(o)}
                  activeOpacity={0.8}
                >
                  <View style={{ flex: 1 }}>
                    <View style={styles.orderMetaTop}>
                      <Text style={styles.orderIdText}>#{o.id.slice(0, 8).toUpperCase()}</Text>
                      <Text style={styles.metaDot}>·</Text>
                      <Text style={styles.orderCustomer}>{o.user_name}</Text>
                    </View>
                    <Text style={styles.orderService}>{o.service_name}</Text>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaAmount}>{formatINR(o.amount)}</Text>
                      <View style={[styles.payBadge, { backgroundColor: isPaid ? colors.successSoft : colors.warningSoft }]}>
                        <Text style={[styles.metaStatus, { color: isPaid ? colors.success : colors.warning }]}>
                          {isPaid ? "PAID" : "PENDING"}
                        </Text>
                      </View>
                    </View>
                  </View>
                  <View style={styles.statusTag}>
                    <Text style={styles.statusTagText}>{o.status}</Text>
                  </View>
                  <ChevronRight color={colors.textTertiary} size={16} />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Modal visible={filterOpen} transparent animationType="fade" onRequestClose={() => setFilterOpen(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setFilterOpen(false)}>
          <Pressable style={styles.modalSheet}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Filter Orders</Text>
              <TouchableOpacity onPress={() => setFilterOpen(false)}><X color={colors.text} size={20} /></TouchableOpacity>
            </View>
            {["All", ...STAGES].map((s) => (
              <TouchableOpacity
                key={s}
                testID={`filter-opt-${s.toLowerCase().replace(/\s+/g, "-")}`}
                style={[styles.modalOption, filter === s && { backgroundColor: colors.accentSoft }]}
                onPress={() => { setFilter(s); setFilterOpen(false); }}
              >
                <Text style={[styles.modalOptionText, filter === s && { color: colors.accentDark, fontWeight: "700" }]}>{s}</Text>
                {filter === s ? <CheckCircle2 color={colors.accent} size={18} /> : null}
              </TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!selectedOrder} transparent animationType="fade" onRequestClose={() => setSelectedOrder(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedOrder(null)}>
          <Pressable style={[styles.modalSheet, { maxHeight: "85%" }]}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Order Details & Status</Text>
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
                <Text style={styles.detailLabel}>UPDATE STAGE</Text>
                {STAGES.map((s) => (
                  <TouchableOpacity
                    key={s}
                    testID={`set-status-${s.toLowerCase().replace(/\s+/g, "-")}`}
                    style={[styles.statusOption, s === selectedOrder.status && { backgroundColor: colors.bgMuted, opacity: 0.6 }]}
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

function StatCard({ icon, label, value, iconBg, testID }: any) {
  return (
    <View style={styles.statCard} testID={testID}>
      <View style={[styles.statIcon, { backgroundColor: iconBg }]}>{icon}</View>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBarWrap: { backgroundColor: colors.bg, borderBottomWidth: 1, borderColor: colors.border },
  topBar: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    maxWidth: 1080, width: "100%", alignSelf: "center",
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  logoBox: {
    width: 40, height: 40, borderRadius: radius.md,
    backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentBorder,
    alignItems: "center", justifyContent: "center",
  },
  badge: { fontSize: 10, color: colors.accent, fontWeight: "800", letterSpacing: 1 },
  topTitle: { fontSize: 20, fontWeight: "800", color: colors.text, letterSpacing: -0.4 },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  ghostBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md,
    backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border,
  },
  ghostBtnText: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  logoutBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong,
    backgroundColor: colors.bg,
  },
  logoutText: { fontSize: 12, fontWeight: "700", color: colors.text },
  scrollContent: {
    padding: spacing.lg, paddingBottom: spacing.xxl,
    maxWidth: 1080, width: "100%", alignSelf: "center",
  },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  statCard: {
    flex: 1, minWidth: 160, backgroundColor: colors.bg,
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, ...shadow.sm,
  },
  statIcon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  statLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: "600", marginTop: spacing.sm },
  statValue: { fontSize: 24, color: colors.text, fontWeight: "800", marginTop: 4, letterSpacing: -0.5 },
  linksGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.md },
  linkCard: {
    flex: 1, minWidth: 150, padding: spacing.md, backgroundColor: colors.bg,
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, ...shadow.sm,
  },
  linkIconBox: { width: 36, height: 36, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  linkText: { fontSize: 14, fontWeight: "700", color: colors.text },
  linkSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  sectionHead: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginTop: spacing.xl, marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: 18, fontWeight: "800", color: colors.text, letterSpacing: -0.3 },
  sectionSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  filterBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.bg,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, ...shadow.sm,
  },
  filterText: { fontSize: 12, fontWeight: "700", color: colors.text },
  ordersList: { gap: spacing.sm },
  orderCard: {
    flexDirection: "row", alignItems: "center", gap: spacing.md,
    padding: spacing.md, backgroundColor: colors.bg,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, ...shadow.sm,
  },
  orderMetaTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  orderIdText: { fontSize: 11, color: colors.textSecondary, fontWeight: "700", letterSpacing: 0.4 },
  orderCustomer: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
  orderService: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 3 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  metaAmount: { fontSize: 13, color: colors.text, fontWeight: "800" },
  metaDot: { color: colors.textTertiary },
  payBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.sm },
  metaStatus: { fontSize: 10, fontWeight: "800", letterSpacing: 0.4 },
  statusTag: {
    backgroundColor: colors.bgSubtle, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.sm,
  },
  statusTagText: { fontSize: 11, fontWeight: "700", color: colors.text },
  emptyCard: {
    padding: spacing.xl, alignItems: "center", backgroundColor: colors.bg,
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
  },
  emptyText: { color: colors.textSecondary, fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.5)", justifyContent: "center", padding: spacing.md },
  modalSheet: {
    backgroundColor: colors.bg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border,
    padding: spacing.lg, maxWidth: 460, width: "100%", alignSelf: "center", ...shadow.lg,
  },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md },
  modalTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  modalOption: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: spacing.md, borderRadius: radius.md, marginBottom: 6,
  },
  modalOptionText: { fontSize: 14, color: colors.text, fontWeight: "600" },
  detailBlock: { marginBottom: spacing.md, paddingBottom: spacing.sm, borderBottomWidth: 1, borderColor: colors.border },
  detailLabel: { fontSize: 10, color: colors.textSecondary, fontWeight: "800", letterSpacing: 0.6, marginBottom: 6 },
  detailText: { fontSize: 15, color: colors.text, fontWeight: "700" },
  detailSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  statusOption: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, marginBottom: 8,
  },
  statusOptionText: { fontSize: 14, fontWeight: "700", color: colors.text },
  currentTag: { fontSize: 10, fontWeight: "800", color: colors.accent, letterSpacing: 0.5 },
});
