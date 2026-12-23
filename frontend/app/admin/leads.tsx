import React, { useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  TextInput, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { ArrowLeft, Phone, Mail, MessageSquare, Filter } from "lucide-react-native";
import { api } from "../../src/api";
import { colors, spacing, radius } from "../../src/theme";

const STATUSES = ["all", "new", "contacted", "converted", "closed"];

export default function AdminLeadsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const all = await api.adminConsultations() as any;
      setItems(filter === "all" ? all : all.filter((c: any) => c.status === filter));
    } finally { setLoading(false); }
  };
  useFocusEffect(useCallback(() => { load(); }, [filter]));

  const updateStatus = async (id: string, status: string) => {
    try { await api.adminUpdateConsultation(id, status); load(); } catch (e: any) { Alert.alert("Error", e.message); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="admin-leads">
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><ArrowLeft color={colors.text} size={20} /></TouchableOpacity>
        <Text style={styles.topTitle}>Consultation Leads</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView horizontal contentContainerStyle={styles.tabs} showsHorizontalScrollIndicator={false}>
        {STATUSES.map((s) => (
          <TouchableOpacity key={s} testID={`filter-${s}`} style={[styles.chip, filter === s && styles.chipActive]} onPress={() => setFilter(s)}>
            <Text style={[styles.chipText, filter === s && styles.chipTextActive]}>{s.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? <View style={styles.center}><ActivityIndicator color={colors.accent} /></View> : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          {items.length === 0 ? <Text style={styles.empty}>No leads in this status.</Text> : null}
          {items.map((c) => (
            <View key={c.id} style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.name}>{c.name}</Text>
                <View style={[styles.statusPill, getStatusStyle(c.status)]}>
                  <Text style={[styles.statusText, getStatusStyle(c.status, true)]}>{c.status?.toUpperCase()}</Text>
                </View>
              </View>
              <View style={styles.row}><Phone size={12} color={colors.textSecondary} /><Text style={styles.metaText}>{c.phone}</Text></View>
              {c.email ? <View style={styles.row}><Mail size={12} color={colors.textSecondary} /><Text style={styles.metaText}>{c.email}</Text></View> : null}
              {c.service_interest ? <Text style={styles.interest}>Interest: <Text style={{ fontWeight: "800", color: colors.text }}>{c.service_interest}</Text></Text> : null}
              {c.message ? <Text style={styles.msg}>{c.message}</Text> : null}
              <Text style={styles.time}>{new Date(c.created_at).toLocaleString("en-IN")}</Text>
              <View style={styles.actions}>
                {["contacted", "converted", "closed"].map((s) => (
                  <TouchableOpacity key={s} testID={`mark-${c.id}-${s}`} style={[styles.actBtn, c.status === s && styles.actBtnActive]} onPress={() => updateStatus(c.id, s)} disabled={c.status === s}>
                    <Text style={[styles.actText, c.status === s && styles.actTextActive]}>{s}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function getStatusStyle(status: string, fg = false) {
  const map: any = {
    new: { bg: colors.warningSoft, fg: colors.warning },
    contacted: { bg: colors.infoSoft, fg: colors.info },
    converted: { bg: colors.successSoft, fg: colors.success },
    closed: { bg: colors.bgMuted, fg: colors.textSecondary },
  };
  const s = map[status] || map.new;
  return fg ? { color: s.fg } : { backgroundColor: s.bg };
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, borderBottomWidth: 1, borderColor: colors.border },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  tabs: { padding: spacing.md, gap: 6, flexDirection: "row" },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 11, fontWeight: "800", color: colors.textSecondary, letterSpacing: 0.5 },
  chipTextActive: { color: "#fff" },
  empty: { textAlign: "center", padding: spacing.xl, color: colors.textSecondary },
  card: { padding: spacing.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  name: { fontSize: 16, fontWeight: "800", color: colors.text },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  statusText: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  row: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  metaText: { fontSize: 12, color: colors.text, fontWeight: "600" },
  interest: { fontSize: 12, color: colors.textSecondary, marginTop: 6 },
  msg: { fontSize: 13, color: colors.text, fontStyle: "italic", marginTop: 6, padding: 8, backgroundColor: colors.bgMuted, borderRadius: radius.sm },
  time: { fontSize: 10, color: colors.textTertiary, marginTop: 6 },
  actions: { flexDirection: "row", gap: 6, marginTop: spacing.sm },
  actBtn: { flex: 1, paddingVertical: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, alignItems: "center" },
  actBtnActive: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  actText: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, textTransform: "uppercase" },
  actTextActive: { color: colors.accentDark },
});
