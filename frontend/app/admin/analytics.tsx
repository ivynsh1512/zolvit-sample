import React, { useEffect, useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, TrendingUp, MessageSquare, ShoppingBag } from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth, isStaffRole } from "../../src/auth";
import { safeBack } from "../../src/nav";
import { colors, spacing, radius, formatINR } from "../../src/theme";

export default function AdminAnalyticsScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res: any = await api.adminAnalytics();
      setData(res);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && (!user || !isStaffRole(user.role))) {
      router.replace(user ? "/(tabs)/home" : "/(auth)/login");
      return;
    }
    if (!authLoading && user && isStaffRole(user.role)) {
      load();
    }
  }, [authLoading, user, load, router]);

  if (authLoading || !data) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View></SafeAreaView>;

  const max = Math.max(...(data.revenue_7d || []).map((d: any) => d.revenue), 1);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="admin-analytics">
      <View style={styles.topHeader}>
        <View style={[styles.container, styles.topBar]}>
          <TouchableOpacity onPress={() => safeBack(router, "/admin")} style={styles.backBtn}>
            <ArrowLeft color="#FFFFFF" size={17} />
            <Text style={styles.backText}>Admin Console</Text>
          </TouchableOpacity>
          <Text style={styles.topTitle}>Platform Analytics</Text>
          <View style={{ width: 110 }} />
        </View>
      </View>
      <ScrollView contentContainerStyle={[styles.container, { padding: spacing.lg }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}>
        <View style={styles.section}>
          <View style={styles.secHead}>
            <TrendingUp color={colors.accent} size={18} />
            <Text style={styles.secTitle}>Revenue · last 7 days</Text>
          </View>
          <View style={styles.chart}>
            {data.revenue_7d.map((d: any) => (
              <View key={d.date} style={styles.barCol}>
                <View style={styles.barWrap}>
                  <View style={[styles.bar, { height: `${(d.revenue / max) * 100}%`, minHeight: d.revenue > 0 ? 4 : 0 }]} />
                </View>
                <Text style={styles.barLabel}>{d.date}</Text>
                <Text style={styles.barValue}>{d.revenue ? `₹${(d.revenue / 1000).toFixed(1)}k` : "—"}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.secHead}>
            <ShoppingBag color={colors.info} size={18} />
            <Text style={styles.secTitle}>Top services by revenue</Text>
          </View>
          {data.top_services.length === 0 ? (
            <Text style={styles.empty}>No paid orders yet.</Text>
          ) : data.top_services.map((s: any) => (
            <View key={s.name} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>{s.name}</Text>
                <Text style={styles.rowSub}>{s.count} orders</Text>
              </View>
              <Text style={styles.rowVal}>{formatINR(s.revenue)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <View style={styles.secHead}>
            <ShoppingBag color={colors.warning} size={18} />
            <Text style={styles.secTitle}>Orders by category</Text>
          </View>
          {data.by_category.map((c: any) => (
            <View key={c.category} style={styles.row}>
              <Text style={styles.rowName}>{c.category}</Text>
              <Text style={styles.rowVal}>{c.count}</Text>
            </View>
          ))}
        </View>

        <TouchableOpacity testID="open-leads" style={styles.leadsCard} onPress={() => router.push("/admin/leads")}>
          <View style={styles.leadsIcon}><MessageSquare color={colors.accent} size={20} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.leadsTitle}>Consultation leads</Text>
            <Text style={styles.leadsDesc}>{data.leads_total} total · {data.leads_new} new</Text>
          </View>
          <Text style={styles.leadsCta}>View →</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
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
  section: { marginBottom: spacing.lg, padding: spacing.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  secHead: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: spacing.sm },
  secTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  chart: { flexDirection: "row", justifyContent: "space-between", height: 160, paddingTop: spacing.md },
  barCol: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
  barWrap: { width: "70%", height: 100, justifyContent: "flex-end", alignItems: "center" },
  bar: { width: "100%", backgroundColor: colors.accent, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barLabel: { fontSize: 10, color: colors.textSecondary, fontWeight: "700", marginTop: 6 },
  barValue: { fontSize: 9, color: colors.textTertiary, fontWeight: "600", marginTop: 2 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.border },
  rowName: { fontSize: 13, fontWeight: "700", color: colors.text },
  rowSub: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  rowVal: { fontSize: 14, fontWeight: "800", color: colors.text },
  empty: { fontSize: 12, color: colors.textTertiary, padding: spacing.md, textAlign: "center" },
  leadsCard: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, backgroundColor: colors.bgMuted, borderRadius: radius.lg },
  leadsIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
  leadsTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  leadsDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  leadsCta: { fontSize: 13, fontWeight: "800", color: colors.accent },
});
