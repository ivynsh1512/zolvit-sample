import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  RefreshControl, Modal, Linking, Platform, TextInput, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  LogOut, IndianRupee, Package, CheckCircle2, Users, ChevronRight,
  X, Filter, Wrench, UserCheck, PhoneCall, BarChart3, Shield,
  FileText, Download, UserPlus, Ban, Check,
} from "lucide-react-native";
import { useAuth, isStaffRole } from "../../src/auth";
import { api } from "../../src/api";
import { Order, User } from "../../src/types";
import { colors, spacing, radius, shadow, formatINR } from "../../src/theme";

const STATUSES = ["placed", "docs_pending", "under_review", "filed", "completed", "cancelled"];
const STATUS_LABELS: Record<string, string> = {
  placed: "Order Placed",
  docs_pending: "Docs Pending",
  under_review: "Under Review",
  filed: "Filed",
  completed: "Completed",
  cancelled: "Cancelled",
};

const STAFF_ROLE_OPTIONS = ["staff", "manager", "support", "expert", "admin"] as const;
const ALL_PERMISSIONS = [
  { key: "manage_orders", label: "Manage & Assign Orders" },
  { key: "manage_services", label: "Edit Catalog & Prices" },
  { key: "manage_users", label: "Manage Client Accounts" },
  { key: "manage_staff", label: "Manage Team & Staff" },
  { key: "view_analytics", label: "View Analytics" },
] as const;

type AdminTab = "orders" | "clients" | "staff" | "ops";

export default function AdminDashboardScreen() {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 640 && width < 1024;

  const [tab, setTab] = useState<AdminTab>("orders");
  const [data, setData] = useState<{
    orders: Order[];
    stats: { revenue: number; total_orders: number; completed: number; users: number };
  }>({ orders: [], stats: { revenue: 0, total_orders: 0, completed: 0, users: 0 } });
  const [clients, setClients] = useState<User[]>([]);
  const [staffList, setStaffList] = useState<User[]>([]);
  const [experts, setExperts] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [clientSearch, setClientSearch] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  // Add Staff Modal
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newStaffRole, setNewStaffRole] = useState<string>("staff");
  const [newStaffPerms, setNewStaffPerms] = useState<string[]>(["manage_orders"]);
  const [savingStaff, setSavingStaff] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  useEffect(() => {
    if (!authLoading && (!user || !isStaffRole(user.role))) {
      router.replace(user ? "/(tabs)/home" : "/(auth)/login");
    }
  }, [user, authLoading, router]);

  const load = useCallback(async () => {
    try {
      const [ordList, statRes, expRes, cliRes, stfRes] = await Promise.all([
        api.adminOrders().catch(() => [] as Order[]),
        api.adminStats().catch(() => ({ revenue: 0, total_orders: 0, completed: 0, users: 0 })),
        api.adminExperts().catch(() => []),
        api.adminUsers().catch(() => []),
        api.adminStaff().catch(() => []),
      ]);
      setData({
        orders: Array.isArray(ordList) ? ordList : [],
        stats: {
          revenue: Number(statRes?.revenue || 0),
          total_orders: Number(statRes?.total_orders || 0),
          completed: Number(statRes?.completed || 0),
          users: Number(statRes?.users || 0),
        },
      });
      setExperts(Array.isArray(expRes) ? expRes : []);
      setClients(Array.isArray(cliRes) ? cliRes : []);
      setStaffList(Array.isArray(stfRes) ? stfRes : []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (user && isStaffRole(user.role)) load();
  }, [load, user]);

  const handleStatusUpdate = async (orderId: string, newStatus: string) => {
    setUpdatingId(orderId);
    try {
      await api.adminUpdateOrder(orderId, { status: newStatus });
      await load();
      setSelectedOrder((prev) => (prev && prev.id === orderId ? { ...prev, status: newStatus } : prev));
      notify(`Order updated to ${STATUS_LABELS[newStatus] || newStatus}`);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Failed to update order");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleAssignStaff = async (orderId: string, assigneeId: string) => {
    setAssigningId(orderId);
    try {
      const updated = await api.adminAssignExpert(orderId, assigneeId);
      setSelectedOrder(updated);
      await load();
      notify("Order assigned to team member");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Assignment failed");
    } finally {
      setAssigningId(null);
    }
  };

  const handleToggleClientStatus = async (client: User) => {
    setBusyUserId(client.id);
    try {
      await api.adminUpdateUserStatus(client.id, !client.disabled);
      await load();
      notify(`${client.name} ${client.disabled ? "activated" : "suspended"}`);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not update client");
    } finally {
      setBusyUserId(null);
    }
  };

  const handleCreateStaff = async () => {
    if (!newStaffName.trim() || !newStaffEmail.trim()) {
      notify("Name and email are required");
      return;
    }
    setSavingStaff(true);
    try {
      await api.adminCreateStaff({
        name: newStaffName.trim(),
        email: newStaffEmail.trim().toLowerCase(),
        role: newStaffRole,
        permissions: newStaffPerms,
      });
      setShowAddStaff(false);
      setNewStaffName("");
      setNewStaffEmail("");
      setNewStaffRole("staff");
      setNewStaffPerms(["manage_orders"]);
      await load();
      notify("Staff member added. They can sign in with this email.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not add staff");
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaffPerm = async (member: User, perm: string) => {
    const current = Array.isArray(member.permissions) ? member.permissions : [];
    const next = current.includes(perm) ? current.filter((p) => p !== perm) : [...current, perm];
    setBusyUserId(member.id);
    try {
      await api.adminUpdateStaff(member.id, { permissions: next });
      await load();
      notify("Permissions updated");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Failed to update permissions");
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleStaffActive = async (member: User) => {
    setBusyUserId(member.id);
    try {
      await api.adminUpdateStaff(member.id, { disabled: !member.disabled });
      await load();
      notify(`${member.name} ${member.disabled ? "activated" : "suspended"}`);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Failed to update staff");
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDownloadDoc = async (docId: string, filename: string) => {
    try {
      const doc = await api.getDocument(docId);
      if (Platform.OS === "web" && typeof window !== "undefined") {
        const a = document.createElement("a");
        a.href = doc.data_uri;
        a.download = filename;
        a.click();
      } else {
        await Linking.openURL(doc.data_uri);
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not download document");
    }
  };

  const filteredOrders = statusFilter === "all"
    ? data.orders
    : data.orders.filter((o) => o.status === statusFilter);

  const filteredClients = clients.filter((c) => {
    const q = clientSearch.trim().toLowerCase();
    return !q || c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
  });

  const stats = data.stats || { revenue: 0, total_orders: 0, completed: 0, users: 0 };
  const kpiWidth = isDesktop ? { width: "23.8%" as const } : isTablet ? { width: "48.5%" as const } : { width: "48%" as const };

  // Merge team staff + experts for assignment dropdown
  const assignees = [
    ...staffList.filter((s) => !s.disabled).map((s) => ({ id: s.id, name: s.name, tag: s.role.toUpperCase() })),
    ...experts.map((ex) => ({ id: String(ex.id), name: String(ex.name || ""), tag: String(ex.specialty || "EXPERT") })),
  ];

  if (authLoading || loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="admin-dashboard">
      {/* Admin Top Bar (Strictly Admin Only - No Storefront Link) */}
      <View style={styles.topHeader}>
        <View style={[styles.container, styles.headerInner]}>
          <View style={styles.rowGap}>
            <View style={styles.adminBadge}>
              <Shield color="#FFFFFF" size={16} />
            </View>
            <View>
              <Text style={styles.eyebrow}>WADHWANI LEGALPRO • ADMIN CONSOLE</Text>
              <Text style={styles.title}>Operations & Team Management</Text>
            </View>
          </View>
          <View style={styles.rowGap}>
            <View style={styles.rolePill}>
              <Text style={styles.rolePillText}>{user?.name} ({user?.role})</Text>
            </View>
            <TouchableOpacity
              testID="admin-logout-btn"
              style={styles.logoutBtn}
              onPress={async () => { await logout(); router.replace("/(auth)/login"); }}
            >
              <LogOut color="#FFFFFF" size={15} />
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Admin Tab Bar */}
      <View style={styles.tabBarWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.container, styles.tabBar]}>
          {(
            [
              { id: "orders", label: `Orders (${data.orders.length})` },
              { id: "clients", label: `Clients (${clients.length})` },
              { id: "staff", label: `Team & Staff (${staffList.length})` },
              { id: "ops", label: "Catalog & Tools" },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
                onPress={() => setTab(t.id)}
              >
                <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {toast ? (
        <View style={styles.toastBanner}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[styles.container, styles.scroll]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      >
        {/* KPI Row */}
        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, kpiWidth]}>
            <IndianRupee color={colors.accent} size={18} />
            <Text style={styles.kpiLabel}>Revenue</Text>
            <Text style={styles.kpiVal}>{formatINR(stats.revenue)}</Text>
          </View>
          <View style={[styles.kpiCard, kpiWidth]}>
            <Package color={colors.primary} size={18} />
            <Text style={styles.kpiLabel}>Total Orders</Text>
            <Text style={styles.kpiVal}>{stats.total_orders}</Text>
          </View>
          <View style={[styles.kpiCard, kpiWidth]}>
            <CheckCircle2 color={colors.accent} size={18} />
            <Text style={styles.kpiLabel}>Completed</Text>
            <Text style={styles.kpiVal}>{stats.completed}</Text>
          </View>
          <View style={[styles.kpiCard, kpiWidth]}>
            <Users color={colors.amber} size={18} />
            <Text style={styles.kpiLabel}>Clients</Text>
            <Text style={styles.kpiVal}>{stats.users}</Text>
          </View>
        </View>

        {/* ORDERS TAB */}
        {tab === "orders" && (
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>Client Orders ({filteredOrders.length})</Text>
              <View style={styles.filterPill}>
                <Filter color={colors.textSecondary} size={13} />
                <Text style={styles.filterText}>{statusFilter === "all" ? "All" : STATUS_LABELS[statusFilter]}</Text>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 10 }}>
              {["all", ...STATUSES].map((st) => {
                const active = statusFilter === st;
                return (
                  <TouchableOpacity
                    key={st}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setStatusFilter(st)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {st === "all" ? "All" : STATUS_LABELS[st]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.listGap}>
              {filteredOrders.map((ord) => (
                <TouchableOpacity
                  key={ord.id}
                  testID={`admin-order-${ord.id}`}
                  style={styles.cardRow}
                  onPress={() => setSelectedOrder(ord)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardMeta}>
                      #{ord.id.slice(0, 8).toUpperCase()} • {ord.user_name} ({ord.user_email})
                    </Text>
                    <Text style={styles.cardTitle}>{ord.service_name}</Text>
                    <Text style={styles.cardSub}>
                      {formatINR(ord.amount)} • {ord.payment_status.toUpperCase()}
                      {ord.assigned_expert_name ? ` • Assigned: ${ord.assigned_expert_name}` : " • Unassigned"}
                    </Text>
                  </View>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusText}>{STATUS_LABELS[ord.status] || ord.status}</Text>
                  </View>
                  <ChevronRight color={colors.textTertiary} size={18} />
                </TouchableOpacity>
              ))}
              {filteredOrders.length === 0 && (
                <Text style={styles.emptyText}>No orders match this filter.</Text>
              )}
            </View>
          </View>
        )}

        {/* CLIENTS TAB */}
        {tab === "clients" && (
          <View style={styles.section}>
            <View style={[styles.rowBetween, { flexWrap: "wrap", gap: 12 }]}>
              <Text style={styles.sectionTitle}>Client Accounts ({filteredClients.length})</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Search client name or email..."
                placeholderTextColor={colors.textTertiary}
                value={clientSearch}
                onChangeText={setClientSearch}
              />
            </View>

            <View style={styles.listGap}>
              {filteredClients.map((c) => (
                <View key={c.id} style={styles.cardRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{c.name}</Text>
                    <Text style={styles.cardSub}>{c.email} {c.phone ? `• ${c.phone}` : ""}</Text>
                    <Text style={styles.cardMeta}>
                      Wallet: {formatINR(c.wallet_balance || 0)} • Status: {c.disabled ? "SUSPENDED" : "ACTIVE"}
                    </Text>
                  </View>
                  <TouchableOpacity
                    disabled={busyUserId === c.id}
                    style={[styles.actionBtn, c.disabled ? styles.activateBtn : styles.suspendBtn]}
                    onPress={() => handleToggleClientStatus(c)}
                  >
                    {c.disabled ? <Check color={colors.accentDark} size={14} /> : <Ban color={colors.error} size={14} />}
                    <Text style={c.disabled ? styles.activateText : styles.suspendText}>
                      {c.disabled ? "Activate" : "Suspend"}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
              {filteredClients.length === 0 && <Text style={styles.emptyText}>No clients found.</Text>}
            </View>
          </View>
        )}

        {/* TEAM & STAFF TAB */}
        {tab === "staff" && (
          <View style={styles.section}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.sectionTitle}>Team & Staff Permissions ({staffList.length})</Text>
                <Text style={styles.cardSub}>Add team members and configure role-based access permissions.</Text>
              </View>
              <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowAddStaff(true)}>
                <UserPlus color="#FFFFFF" size={16} />
                <Text style={styles.primaryBtnText}>Add Staff</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.listGap}>
              {staffList.map((m) => {
                const perms = Array.isArray(m.permissions) ? m.permissions : [];
                const isSelf = m.id === user?.id;
                return (
                  <View key={m.id} style={styles.staffCard}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{m.name} {isSelf ? "(You)" : ""}</Text>
                        <Text style={styles.cardSub}>{m.email} • Role: {m.role.toUpperCase()}</Text>
                      </View>
                      {!isSelf && (
                        <TouchableOpacity
                          disabled={busyUserId === m.id}
                          style={[styles.actionBtn, m.disabled ? styles.activateBtn : styles.suspendBtn]}
                          onPress={() => handleToggleStaffActive(m)}
                        >
                          <Text style={m.disabled ? styles.activateText : styles.suspendText}>
                            {m.disabled ? "Activate" : "Suspend"}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    <View style={styles.permWrap}>
                      {ALL_PERMISSIONS.map((p) => {
                        const granted = m.role === "admin" || m.role === "super_admin" || perms.includes(p.key);
                        return (
                          <TouchableOpacity
                            key={p.key}
                            disabled={m.role === "admin" || m.role === "super_admin" || busyUserId === m.id}
                            style={[styles.permChip, granted && styles.permChipActive]}
                            onPress={() => handleToggleStaffPerm(m, p.key)}
                          >
                            <Text style={[styles.permChipText, granted && styles.permChipTextActive]}>
                              {granted ? "✓ " : ""}{p.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* CATALOG & OPS TAB */}
        {tab === "ops" && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Catalog & Operations Tools</Text>
            <View style={[styles.opsGrid, { marginTop: 12 }]}>
              <TouchableOpacity style={styles.opsCard} onPress={() => router.push("/admin/services")}>
                <Wrench color={colors.primary} size={22} />
                <Text style={styles.opsTitle}>Service Catalog</Text>
                <Text style={styles.opsDesc}>Update service prices, images, descriptions, and timelines.</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.opsCard} onPress={() => router.push("/admin/experts")}>
                <UserCheck color={colors.accent} size={22} />
                <Text style={styles.opsTitle}>Experts Directory</Text>
                <Text style={styles.opsDesc}>Manage external CAs, Company Secretaries, and legal experts.</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.opsCard} onPress={() => router.push("/admin/leads")}>
                <PhoneCall color={colors.amber} size={22} />
                <Text style={styles.opsTitle}>Consultation Leads</Text>
                <Text style={styles.opsDesc}>Review inbound consultation requests and follow-ups.</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.opsCard} onPress={() => router.push("/admin/analytics")}>
                <BarChart3 color={colors.navy} size={22} />
                <Text style={styles.opsTitle}>Platform Analytics</Text>
                <Text style={styles.opsDesc}>Track revenue breakdown, conversion, and filing velocity.</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Order Detail / Assign / Documents Modal */}
      <Modal visible={!!selectedOrder} transparent animationType="fade" onRequestClose={() => setSelectedOrder(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Order #{selectedOrder?.id.slice(0, 8).toUpperCase()}</Text>
              <TouchableOpacity onPress={() => setSelectedOrder(null)}>
                <X color={colors.text} size={20} />
              </TouchableOpacity>
            </View>
            {selectedOrder && (
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 540 }}>
                <Text style={styles.modalSub}>{selectedOrder.service_name} • {formatINR(selectedOrder.amount)}</Text>

                <View style={styles.infoBox}>
                  <Text style={styles.infoHeading}>CLIENT INFORMATION</Text>
                  <Text style={styles.infoLine}>Name: {selectedOrder.user_name}</Text>
                  <Text style={styles.infoLine}>Email: {selectedOrder.user_email}</Text>
                  <Text style={styles.infoLine}>Payment: {selectedOrder.payment_status.toUpperCase()}</Text>
                  {selectedOrder.notes ? <Text style={styles.infoLine}>Notes: {selectedOrder.notes}</Text> : null}
                </View>

                <Text style={styles.fieldLabel}>Uploaded Documents ({selectedOrder.documents?.length || 0})</Text>
                {selectedOrder.documents && selectedOrder.documents.length > 0 ? (
                  <View style={{ gap: 6, marginTop: 6 }}>
                    {selectedOrder.documents.map((doc, idx) => (
                      <View key={doc.id || idx} style={styles.docRow}>
                        <FileText color={colors.primary} size={16} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.docName} numberOfLines={1}>{doc.name}</Text>
                          <Text style={styles.docSub}>{doc.required_for || "Supporting Document"}</Text>
                        </View>
                        {doc.id ? (
                          <TouchableOpacity style={styles.dlBtn} onPress={() => handleDownloadDoc(doc.id!, doc.name)}>
                            <Download color="#FFFFFF" size={13} />
                            <Text style={styles.dlBtnText}>View</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.emptyText}>No documents uploaded yet.</Text>
                )}

                <Text style={styles.fieldLabel}>Update Order Status</Text>
                <View style={styles.statusGrid}>
                  {STATUSES.map((st) => {
                    const active = selectedOrder.status === st;
                    return (
                      <TouchableOpacity
                        key={st}
                        disabled={updatingId === selectedOrder.id}
                        style={[styles.statusOpt, active && styles.statusOptActive]}
                        onPress={() => handleStatusUpdate(selectedOrder.id, st)}
                      >
                        <Text style={[styles.statusOptText, active && styles.statusOptTextActive]}>
                          {STATUS_LABELS[st]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.fieldLabel}>Assign to Team Staff or Expert</Text>
                <View style={styles.statusGrid}>
                  {assignees.map((asg) => {
                    const assigned = selectedOrder.assigned_expert_name === asg.name;
                    return (
                      <TouchableOpacity
                        key={asg.id}
                        disabled={assigningId === selectedOrder.id}
                        style={[styles.statusOpt, assigned && styles.statusOptActive]}
                        onPress={() => handleAssignStaff(selectedOrder.id, asg.id)}
                      >
                        <Text style={[styles.statusOptText, assigned && styles.statusOptTextActive]}>
                          {asg.name} ({asg.tag})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Add Staff Member Modal */}
      <Modal visible={showAddStaff} transparent animationType="fade" onRequestClose={() => setShowAddStaff(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Add Team / Staff Member</Text>
              <TouchableOpacity onPress={() => setShowAddStaff(false)}>
                <X color={colors.text} size={20} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ marginTop: 12 }}>
              <Text style={styles.fieldLabel}>Full Name</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. Priya Sharma"
                value={newStaffName}
                onChangeText={setNewStaffName}
              />

              <Text style={styles.fieldLabel}>Work Email (used for Sign In)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. priya@wadhwaniassociates.in"
                autoCapitalize="none"
                keyboardType="email-address"
                value={newStaffEmail}
                onChangeText={setNewStaffEmail}
              />

              <Text style={styles.fieldLabel}>Role</Text>
              <View style={styles.statusGrid}>
                {STAFF_ROLE_OPTIONS.map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.statusOpt, newStaffRole === r && styles.statusOptActive]}
                    onPress={() => setNewStaffRole(r)}
                  >
                    <Text style={[styles.statusOptText, newStaffRole === r && styles.statusOptTextActive]}>
                      {r.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Permissions</Text>
              <View style={styles.permWrap}>
                {ALL_PERMISSIONS.map((p) => {
                  const active = newStaffPerms.includes(p.key);
                  return (
                    <TouchableOpacity
                      key={p.key}
                      style={[styles.permChip, active && styles.permChipActive]}
                      onPress={() =>
                        setNewStaffPerms((prev) =>
                          prev.includes(p.key) ? prev.filter((k) => k !== p.key) : [...prev, p.key]
                        )
                      }
                    >
                      <Text style={[styles.permChipText, active && styles.permChipTextActive]}>
                        {active ? "✓ " : ""}{p.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                disabled={savingStaff}
                style={[styles.primaryBtn, { marginTop: 20, justifyContent: "center" }]}
                onPress={handleCreateStaff}
              >
                {savingStaff ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>Save Staff Member</Text>}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { width: "100%", maxWidth: 1200, alignSelf: "center" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },

  topHeader: { backgroundColor: colors.navy, paddingVertical: 14, paddingHorizontal: spacing.lg },
  headerInner: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 },
  adminBadge: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  eyebrow: { fontSize: 10, fontWeight: "800", color: "#93C5FD", letterSpacing: 1 },
  title: { fontSize: 18, fontWeight: "800", color: "#FFFFFF" },
  rolePill: { backgroundColor: "rgba(255,255,255,0.12)", paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  rolePillText: { color: "#E2E8F0", fontSize: 12, fontWeight: "600" },
  logoutBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.sm, backgroundColor: "rgba(255,255,255,0.14)" },
  logoutText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },

  tabBarWrap: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border },
  tabBar: { paddingHorizontal: spacing.lg, gap: 8, paddingVertical: 10 },
  tabBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.bgMuted },
  tabBtnActive: { backgroundColor: colors.navy },
  tabBtnText: { fontSize: 13, fontWeight: "700", color: colors.textSecondary },
  tabBtnTextActive: { color: "#FFFFFF" },

  toastBanner: { backgroundColor: colors.navy, paddingVertical: 10, paddingHorizontal: spacing.lg, alignItems: "center" },
  toastText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },

  scroll: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  kpiCard: { backgroundColor: colors.bg, borderRadius: radius.md, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 4, ...shadow.sm },
  kpiLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
  kpiVal: { fontSize: 22, fontWeight: "800", color: colors.navy },

  section: { gap: 12 },
  sectionTitle: { fontSize: 18, fontWeight: "800", color: colors.navy },
  filterPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.bg, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  filterText: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: "#FFFFFF" },

  listGap: { gap: 10 },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.bg, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border, ...shadow.sm },
  cardMeta: { fontSize: 11, color: colors.textTertiary, fontWeight: "600" },
  cardTitle: { fontSize: 15, fontWeight: "800", color: colors.navy, marginTop: 2 },
  cardSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  statusPill: { backgroundColor: colors.brandSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  statusText: { fontSize: 11, fontWeight: "700", color: colors.primary },

  searchInput: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 12, height: 40, minWidth: 240, fontSize: 13, color: colors.text },
  actionBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.sm, borderWidth: 1 },
  suspendBtn: { backgroundColor: colors.errorSoft, borderColor: "#FECACA" },
  suspendText: { fontSize: 12, fontWeight: "700", color: colors.error },
  activateBtn: { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
  activateText: { fontSize: 12, fontWeight: "700", color: colors.accentDark },

  primaryBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.sm },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  staffCard: { backgroundColor: colors.bg, borderRadius: radius.md, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 12, ...shadow.sm },
  permWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  permChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border },
  permChipActive: { backgroundColor: colors.brandSoft, borderColor: "#93C5FD" },
  permChipText: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  permChipTextActive: { color: colors.primary, fontWeight: "700" },

  opsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  opsCard: { backgroundColor: colors.bg, borderRadius: radius.md, padding: 18, borderWidth: 1, borderColor: colors.border, width: "48%", minWidth: 240, gap: 6, ...shadow.sm },
  opsTitle: { fontSize: 15, fontWeight: "800", color: colors.navy, marginTop: 4 },
  opsDesc: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },

  emptyText: { fontSize: 13, color: colors.textTertiary, textAlign: "center", paddingVertical: 16 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(15, 43, 72, 0.55)", justifyContent: "center", padding: spacing.lg },
  modalCard: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: spacing.lg, maxWidth: 640, width: "100%", alignSelf: "center", ...shadow.lg },
  modalTitle: { fontSize: 18, fontWeight: "800", color: colors.navy },
  modalSub: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  infoBox: { backgroundColor: colors.bgMuted, borderRadius: radius.sm, padding: 12, marginTop: 12, gap: 4, borderWidth: 1, borderColor: colors.border },
  infoHeading: { fontSize: 10, fontWeight: "800", color: colors.primary, letterSpacing: 0.7 },
  infoLine: { fontSize: 13, color: colors.text },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: colors.navy, marginTop: 14 },
  modalInput: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 12, height: 42, marginTop: 6, fontSize: 14, color: colors.text },
  docRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.bgMuted, padding: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  docName: { fontSize: 13, fontWeight: "700", color: colors.navy },
  docSub: { fontSize: 11, color: colors.textSecondary },
  dlBtn: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm },
  dlBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  statusGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  statusOpt: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgMuted },
  statusOptActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  statusOptText: { fontSize: 12, fontWeight: "600", color: colors.text },
  statusOptTextActive: { color: "#FFFFFF" },
});
