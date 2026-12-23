import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, Phone, Mail } from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth, isStaffRole } from "../../src/auth";
import { safeBack } from "../../src/nav";
import { colors, spacing, radius, shadow } from "../../src/theme";

const STATUSES = ["all", "new", "contacted", "converted", "closed"];

type LeadItem = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  service_interest?: string;
  message?: string;
  status: string;
  created_at: string;
};

export default function AdminLeadsScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;

  const [items, setItems] = useState<LeadItem[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = (await api.adminConsultations()) as LeadItem[];
      const list = Array.isArray(all) ? all : [];
      setItems(filter === "all" ? list : list.filter((c) => c.status === filter));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    if (!authLoading && (!user || !isStaffRole(user.role))) {
      router.replace(user ? "/(tabs)/home" : "/(auth)/login");
      return;
    }
    if (!authLoading && user && isStaffRole(user.role)) {
      load();
    }
  }, [authLoading, user, load, router]);

  const updateStatus = async (id: string, status: string) => {
    try {
      await api.adminUpdateConsultation(id, status);
      load();
    } catch (e: unknown) {
      Alert.alert("Error", e instanceof Error ? e.message : "Failed to update lead");
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="admin-leads">
      <View style={styles.topHeader}>
        <View style={[styles.container, styles.topBar]}>
          <TouchableOpacity onPress={() => safeBack(router, "/admin")} style={styles.backBtn}>
            <ArrowLeft color="#FFFFFF" size={17} />
            <Text style={styles.backText}>Admin Console</Text>
          </TouchableOpacity>
          <Text style={styles.topTitle}>Consultation Leads</Text>
          <View style={{ width: 110 }} />
        </View>
      </View>

      <View style={styles.filterBarWrap}>
        <View style={[styles.container, styles.tabs]}>
          {STATUSES.map((s) => (
            <TouchableOpacity
              key={s}
              testID={`filter-${s}`}
              style={[styles.chip, filter === s && styles.chipActive]}
              onPress={() => setFilter(s)}
            >
              <Text style={[styles.chipText, filter === s && styles.chipTextActive]}>{s.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading || authLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.container, styles.scroll]}>
          {items.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No leads in this status</Text>
              <Text style={styles.emptySub}>New consultation requests submitted from the website will appear here.</Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {items.map((c) => (
                <View key={c.id} style={[styles.card, isDesktop && { width: "48.8%" }]}>
                  <View style={styles.cardHead}>
                    <Text style={styles.name}>{c.name}</Text>
                    <View style={[styles.statusPill, getStatusStyle(c.status)]}>
                      <Text style={[styles.statusText, getStatusStyle(c.status, true)]}>{c.status?.toUpperCase()}</Text>
                    </View>
                  </View>
                  <View style={styles.row}>
                    <Phone size={13} color={colors.textSecondary} />
                    <Text style={styles.metaText}>{c.phone}</Text>
                  </View>
                  {c.email ? (
                    <View style={styles.row}>
                      <Mail size={13} color={colors.textSecondary} />
                      <Text style={styles.metaText}>{c.email}</Text>
                    </View>
                  ) : null}
                  {c.service_interest ? (
                    <Text style={styles.interest}>
                      Interest: <Text style={{ fontWeight: "800", color: colors.navy }}>{c.service_interest}</Text>
                    </Text>
                  ) : null}
                  {c.message ? <Text style={styles.msg}>{c.message}</Text> : null}
                  <Text style={styles.time}>{new Date(c.created_at).toLocaleString("en-IN")}</Text>
                  <View style={styles.actions}>
                    {["contacted", "converted", "closed"].map((s) => (
                      <TouchableOpacity
                        key={s}
                        testID={`mark-${c.id}-${s}`}
                        style={[styles.actBtn, c.status === s && styles.actBtnActive]}
                        onPress={() => updateStatus(c.id, s)}
                        disabled={c.status === s}
                      >
                        <Text style={[styles.actText, c.status === s && styles.actTextActive]}>{s}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function getStatusStyle(status: string, fg = false) {
  const map: Record<string, { bg: string; fg: string }> = {
    new: { bg: colors.warningSoft, fg: colors.warning },
    contacted: { bg: colors.infoSoft, fg: colors.info },
    converted: { bg: colors.successSoft, fg: colors.success },
    closed: { bg: colors.bgMuted, fg: colors.textSecondary },
  };
  const s = map[status] || map.new;
  return fg ? { color: s.fg } : { backgroundColor: s.bg };
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  container: { width: "100%", maxWidth: 1180, alignSelf: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topHeader: { backgroundColor: colors.navy, paddingVertical: 14, paddingHorizontal: spacing.lg },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: "rgba(255,255,255,0.14)" },
  backText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  topTitle: { fontSize: 17, fontWeight: "800", color: "#FFFFFF" },
  filterBarWrap: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 12, paddingHorizontal: spacing.lg },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  chipTextActive: { color: "#FFFFFF" },
  scroll: { padding: spacing.lg },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  emptyCard: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 32, borderWidth: 1, borderColor: colors.border, alignItems: "center", gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: "800", color: colors.navy },
  emptySub: { fontSize: 13, color: colors.textSecondary, textAlign: "center" },
  card: { width: "100%", backgroundColor: colors.bg, borderRadius: radius.md, padding: 16, borderWidth: 1, borderColor: colors.border, gap: 6, ...shadow.sm },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { fontSize: 16, fontWeight: "800", color: colors.navy },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  statusText: { fontSize: 11, fontWeight: "800" },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontSize: 13, color: colors.textSecondary },
  interest: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  msg: { fontSize: 13, color: colors.text, backgroundColor: colors.bgMuted, padding: 10, borderRadius: radius.sm, marginTop: 4 },
  time: { fontSize: 11, color: colors.textTertiary, marginTop: 2 },
  actions: { flexDirection: "row", gap: 8, marginTop: 8, flexWrap: "wrap" },
  actBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgMuted },
  actBtnActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  actText: { fontSize: 12, fontWeight: "700", color: colors.textSecondary, textTransform: "capitalize" },
  actTextActive: { color: "#FFFFFF" },
});
