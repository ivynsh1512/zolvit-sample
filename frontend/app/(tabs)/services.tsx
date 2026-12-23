import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, FlatList, RefreshControl, Image, useWindowDimensions, TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ArrowRight, Briefcase, Clock, Search, ArrowLeft } from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { Service } from "../../src/types";
import { colors, spacing, radius, shadow, formatINR } from "../../src/theme";

export default function ServicesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 640 && width < 1024;
  const containerPad = isDesktop ? spacing.xl : spacing.lg;

  const params = useLocalSearchParams<{ category?: string }>();
  const [services, setServices] = useState<Service[]>([]);
  const [categories, setCategories] = useState<{ name: string; count: number }[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>(params.category || "All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [all, cats] = await Promise.all([api.services(), api.categories()]);
      setServices(all);
      setCategories([{ name: "All", count: all.length }, ...(cats as { name: string; count: number }[])]);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = () => { setRefreshing(true); load(); };

  const filtered = services.filter((s) => {
    const matchesCat = selectedCat === "All" || s.category === selectedCat;
    const q = search.trim().toLowerCase();
    const matchesQ = !q || s.name.toLowerCase().includes(q) || (s.short_desc || "").toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  const cardWidthStyle = isDesktop
    ? { width: "31.8%" as const }
    : isTablet
      ? { width: "48.2%" as const }
      : { width: "100%" as const };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="services-screen">
      <View style={styles.header}>
        <View style={[styles.container, { paddingHorizontal: containerPad }]}>
          <View style={styles.headerTopRow}>
            {isDesktop && (
              <TouchableOpacity style={styles.backBtn} onPress={() => router.push("/(tabs)/home")}>
                <ArrowLeft color={colors.navy} size={16} />
                <Text style={styles.backText}>Home</Text>
              </TouchableOpacity>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>WADHWANI LEGALPRO CATALOG</Text>
              <Text style={styles.title}>All Compliance & Legal Services</Text>
              <Text style={styles.subtitle}>{filtered.length} fixed-fee services available</Text>
            </View>
            <View style={[styles.searchBox, isDesktop && { width: 300 }]}>
              <Search color={colors.textTertiary} size={16} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search services..."
                placeholderTextColor={colors.textTertiary}
                value={search}
                onChangeText={setSearch}
              />
            </View>
          </View>
        </View>
      </View>

      <View style={styles.tabsWrap}>
        <View style={[styles.container, { paddingHorizontal: containerPad }]}>
          <FlatList
            horizontal
            data={categories}
            keyExtractor={(i) => i.name}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
            renderItem={({ item }) => {
              const active = selectedCat === item.name;
              return (
                <TouchableOpacity
                  testID={`filter-${item.name.toLowerCase().replace(/\s+/g, "-")}`}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setSelectedCat(item.name)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {item.name} ({item.count})
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingVertical: spacing.lg }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={[styles.container, styles.grid, { paddingHorizontal: containerPad }]}>
          {filtered.map((item) => (
            <View
              key={item.slug}
              testID={`service-${item.slug}`}
              style={[styles.card, cardWidthStyle]}
            >
              {item.image_url ? (
                <Image source={{ uri: item.image_url }} style={styles.cardImg} resizeMode="cover" />
              ) : (
                <View style={styles.cardImgPlaceholder}>
                  <Briefcase color={colors.primary} size={22} />
                </View>
              )}

              <View style={styles.cardBody}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardCategory}>{item.category}</Text>
                  {item.timeline && (
                    <View style={styles.timeRow}>
                      <Clock color={colors.textTertiary} size={12} />
                      <Text style={styles.timeText}>{item.timeline}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.cardName}>{item.name}</Text>
                <Text style={styles.cardDesc} numberOfLines={2}>{item.short_desc}</Text>

                <View style={styles.cardFooter}>
                  <View>
                    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                      <Text style={styles.price}>{formatINR(item.price)}</Text>
                      {item.original_price && item.original_price > item.price && (
                        <Text style={styles.orig}>{formatINR(item.original_price)}</Text>
                      )}
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TouchableOpacity
                      style={styles.detailsBtn}
                      onPress={() => router.push(`/service/${item.slug}`)}
                    >
                      <Text style={styles.detailsBtnText}>Details</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.orderBtn}
                      onPress={() => router.push(user ? `/service/${item.slug}` : "/(auth)/login")}
                    >
                      <Text style={styles.orderBtnText}>{user ? "Order" : "Login to Buy"}</Text>
                      <ArrowRight color="#FFFFFF" size={14} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { width: "100%", maxWidth: 1240, alignSelf: "center" },
  header: { backgroundColor: colors.bg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  headerTopRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14 },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border },
  backText: { fontSize: 13, fontWeight: "700", color: colors.navy },
  eyebrow: { fontSize: 11, fontWeight: "800", color: colors.primary, letterSpacing: 0.8 },
  title: { fontSize: 22, fontWeight: "800", color: colors.navy, letterSpacing: -0.4 },
  subtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 12, height: 42, minWidth: 220 },
  searchInput: { flex: 1, fontSize: 14, color: colors.text },
  tabsWrap: { paddingVertical: 12, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: "#FFFFFF" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  card: { backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden", ...shadow.sm },
  cardImg: { width: "100%", height: 140, backgroundColor: colors.bgSubtle },
  cardImgPlaceholder: { width: "100%", height: 96, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  cardBody: { padding: 16, gap: 8, flex: 1, justifyContent: "space-between" },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardCategory: { fontSize: 11, fontWeight: "800", color: colors.primary, textTransform: "uppercase" },
  timeRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  timeText: { fontSize: 11, color: colors.textSecondary, fontWeight: "600" },
  cardName: { fontSize: 16, fontWeight: "800", color: colors.navy },
  cardDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  cardFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.bgSubtle },
  price: { fontSize: 18, fontWeight: "800", color: colors.navy },
  orig: { fontSize: 12, color: colors.textTertiary, textDecorationLine: "line-through" },
  detailsBtn: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.borderStrong },
  detailsBtnText: { fontSize: 12, fontWeight: "700", color: colors.navy },
  orderBtn: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm },
  orderBtnText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
});
