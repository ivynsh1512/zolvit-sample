import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, FlatList, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ArrowRight, FileText } from "lucide-react-native";
import { api } from "../../src/api";
import { colors, spacing, radius, formatINR } from "../../src/theme";

export default function ServicesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string }>();
  const [services, setServices] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>(params.category || "All");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [all, cats]: any = await Promise.all([api.services(), api.categories()]);
      setServices(all);
      setCategories([{ name: "All", count: all.length }, ...cats]);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = () => { setRefreshing(true); load(); };

  const filtered = selectedCat === "All"
    ? services
    : services.filter((s) => s.category === selectedCat);

  if (loading) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="services-screen">
      <View style={styles.header}>
        <Text style={styles.title}>All Services</Text>
        <Text style={styles.subtitle}>{filtered.length} services available</Text>
      </View>

      <View style={styles.tabsWrap}>
        <FlatList
          horizontal
          data={categories}
          keyExtractor={(i) => i.name}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 8 }}
          renderItem={({ item }) => {
            const active = selectedCat === item.name;
            return (
              <TouchableOpacity
                testID={`filter-${item.name.toLowerCase().replace(/\s+/g, "-")}`}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setSelectedCat(item.name)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {item.name}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {filtered.map((item) => (
          <TouchableOpacity
            key={item.slug}
            testID={`service-${item.slug}`}
            style={styles.card}
            onPress={() => router.push(`/service/${item.slug}`)}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.cardCategory}>{item.category}</Text>
              {item.popular && (
                <View style={styles.hotBadge}>
                  <Text style={styles.hotBadgeText}>POPULAR</Text>
                </View>
              )}
            </View>
            <Text style={styles.cardName}>{item.name}</Text>
            <Text style={styles.cardDesc}>{item.short_desc}</Text>
            <View style={styles.cardFooter}>
              <View>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                  <Text style={styles.cardPrice}>{formatINR(item.price)}</Text>
                  <Text style={styles.cardPriceStrike}>{formatINR(item.original_price)}</Text>
                </View>
                <Text style={styles.cardTimeline}>⚡ {item.timeline}</Text>
              </View>
              <View style={styles.arrowBtn}>
                <ArrowRight color={colors.primaryFg} size={16} strokeWidth={2.5} />
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md },
  title: { fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.8 },
  subtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  tabsWrap: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderColor: colors.border },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: colors.primaryFg },
  card: {
    backgroundColor: colors.card, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, padding: spacing.md,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardCategory: { fontSize: 11, color: colors.accent, fontWeight: "800", letterSpacing: 0.5 },
  hotBadge: { backgroundColor: colors.warningSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  hotBadgeText: { fontSize: 9, fontWeight: "800", color: colors.warning, letterSpacing: 0.5 },
  cardName: { fontSize: 17, fontWeight: "800", color: colors.text, marginTop: 6, letterSpacing: -0.3 },
  cardDesc: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  cardFooter: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: colors.border,
  },
  cardPrice: { fontSize: 20, fontWeight: "800", color: colors.text },
  cardPriceStrike: { fontSize: 13, color: colors.textTertiary, textDecorationLine: "line-through" },
  cardTimeline: { fontSize: 11, color: colors.textSecondary, marginTop: 2, fontWeight: "600" },
  arrowBtn: {
    width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
  },
});
