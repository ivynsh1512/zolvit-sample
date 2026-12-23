import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { ArrowLeft, Bell, Gift, CheckCircle2, ClipboardCheck } from "lucide-react-native";
import { api } from "../src/api";
import { colors, spacing, radius } from "../src/theme";

const TYPE_META: Record<string, { color: string; bg: string; icon: any }> = {
  order_paid: { color: colors.accent, bg: colors.accentSoft, icon: CheckCircle2 },
  status_change: { color: colors.info, bg: colors.infoSoft, icon: ClipboardCheck },
  referral_reward: { color: colors.warning, bg: colors.warningSoft, icon: Gift },
  default: { color: colors.textSecondary, bg: colors.bgMuted, icon: Bell },
};

export default function NotificationsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const res: any = await api.notifications();
      setItems(res.items || []);
      // Mark all read after fetching
      if (res.unread > 0) {
        try { await api.markNotificationsRead(); } catch {}
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const onRefresh = () => { setRefreshing(true); load(); };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="notifications-screen">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Notifications</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}><Bell color={colors.textSecondary} size={28} /></View>
          <Text style={styles.emptyTitle}>No notifications yet</Text>
          <Text style={styles.emptyDesc}>We&apos;ll let you know about order updates and rewards here.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {items.map((n) => {
            const t = TYPE_META[n.data?.type] || TYPE_META.default;
            const Icon = t.icon;
            return (
              <TouchableOpacity
                key={n.id}
                testID={`notif-${n.id}`}
                style={styles.card}
                onPress={() => {
                  if (n.data?.order_id) router.push(`/order/${n.data.order_id}`);
                }}
              >
                <View style={[styles.dot, { backgroundColor: t.bg }]}>
                  <Icon color={t.color} size={18} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{n.title}</Text>
                  <Text style={styles.body}>{n.body}</Text>
                  <Text style={styles.time}>{new Date(n.created_at).toLocaleString("en-IN")}</Text>
                </View>
                {!n.read ? <View style={styles.unread} /> : null}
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
  topBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderBottomWidth: 1, borderColor: colors.border,
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
  emptyIcon: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: colors.bgMuted,
    alignItems: "center", justifyContent: "center", marginBottom: spacing.md,
  },
  emptyTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  emptyDesc: { fontSize: 13, color: colors.textSecondary, textAlign: "center", marginTop: 6, lineHeight: 19 },
  card: {
    flexDirection: "row", alignItems: "center", gap: spacing.sm,
    padding: spacing.md, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg,
  },
  dot: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 14, fontWeight: "800", color: colors.text },
  body: { fontSize: 12, color: colors.textSecondary, marginTop: 2, lineHeight: 17 },
  time: { fontSize: 10, color: colors.textTertiary, marginTop: 4 },
  unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
});
