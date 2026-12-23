import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl, FlatList,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  ShieldCheck, ArrowRight, TrendingUp, Receipt, Briefcase,
  FileCheck2, CalendarCheck, Building2, Users, User as UserIcon,
  Handshake, Award, Utensils, Globe, Store, Copyright, FileText,
} from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { colors, spacing, radius, formatINR, CATEGORY_META } from "../../src/theme";

const ICONS: Record<string, any> = {
  Receipt, Briefcase, TrendingUp, FileCheck2, CalendarCheck, Building2,
  Users, User: UserIcon, Handshake, Award, Utensils, Globe, Store,
  ShieldCheck, Copyright, FileText,
};

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [categories, setCategories] = useState<any[]>([]);
  const [featured, setFeatured] = useState<any[]>([]);
  const [popular, setPopular] = useState<any[]>([]);
  const [packages, setPackages] = useState<any[]>([]);
  const [testimonials, setTestimonials] = useState<any[]>([]);
  const [articles, setArticles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [cats, feat, all, pkgs, tes, arts]: any = await Promise.all([
        api.categories(), api.services({ featured: true }), api.services(),
        api.packages(), api.testimonials(), api.knowledge(),
      ]);
      setCategories(cats);
      setFeatured(feat);
      setPopular(all.filter((s: any) => s.popular));
      setPackages(pkgs);
      setTestimonials(tes);
      setArticles(arts);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = () => { setRefreshing(true); load(); };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator color={colors.accent} size="large" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="home-screen">
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
        contentContainerStyle={{ paddingBottom: spacing.xxl, maxWidth: 960, width: "100%", alignSelf: "center" }}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.hi}>Namaste, {user?.name?.split(" ")[0] || "there"} 👋</Text>
            <Text style={styles.headline}>Tax & Legal{"\n"}made effortless</Text>
          </View>
          {user ? (
            <View style={styles.trustBadge}>
              <ShieldCheck color={colors.accent} size={14} />
              <Text style={styles.trustBadgeText}>ISO 27001</Text>
            </View>
          ) : (
            <TouchableOpacity
              testID="home-signin-button"
              style={styles.trustBadge}
              onPress={() => router.push("/(auth)/login")}
            >
              <ShieldCheck color={colors.accent} size={14} />
              <Text style={styles.trustBadgeText}>Sign In</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Hero CTA */}
        <TouchableOpacity
          testID="hero-file-itr"
          style={styles.hero}
          onPress={() => router.push("/service/itr-salaried")}
          activeOpacity={0.9}
        >
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>LIMITED TIME · 50% OFF</Text>
          </View>
          <Text style={styles.heroTitle}>File your ITR in 24 hours</Text>
          <Text style={styles.heroSubtitle}>Expert CA-assisted filing. Starts at ₹499.</Text>
          <View style={styles.heroCta}>
            <Text style={styles.heroCtaText}>Get started</Text>
            <ArrowRight color={colors.bg} size={16} strokeWidth={2.5} />
          </View>
        </TouchableOpacity>

        {/* Categories */}
        <Text style={styles.sectionTitle}>Browse by category</Text>
        <View style={styles.categoryGrid}>
          {categories.map((c) => {
            const meta = CATEGORY_META[c.name] || { color: colors.accent, soft: colors.accentSoft, emoji: "📋" };
            return (
              <TouchableOpacity
                key={c.name}
                testID={`category-${c.name.toLowerCase().replace(/\s+/g, "-")}`}
                style={[styles.catCard, { borderColor: colors.border }]}
                onPress={() => router.push({ pathname: "/(tabs)/services", params: { category: c.name } })}
              >
                <View style={[styles.catIcon, { backgroundColor: meta.soft }]}>
                  <Text style={{ fontSize: 22 }}>{meta.emoji}</Text>
                </View>
                <Text style={styles.catName}>{c.name}</Text>
                <Text style={styles.catCount}>{c.count} services</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Featured */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Featured</Text>
          <TouchableOpacity onPress={() => router.push("/(tabs)/services")}>
            <Text style={styles.seeAll}>See all →</Text>
          </TouchableOpacity>
        </View>
        <FlatList
          horizontal
          data={featured}
          keyExtractor={(i) => i.slug}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
          renderItem={({ item }) => {
            const Icon = ICONS[item.icon] || FileText;
            return (
              <TouchableOpacity
                testID={`featured-${item.slug}`}
                style={styles.featuredCard}
                onPress={() => router.push(`/service/${item.slug}`)}
              >
                <View style={[styles.featuredIcon, { backgroundColor: colors.accentSoft }]}>
                  <Icon color={colors.accent} size={22} strokeWidth={2} />
                </View>
                <Text style={styles.featuredCategory}>{item.category}</Text>
                <Text style={styles.featuredName} numberOfLines={2}>{item.name}</Text>
                <View style={styles.priceRow}>
                  <Text style={styles.price}>{formatINR(item.price)}</Text>
                  <Text style={styles.priceStrike}>{formatINR(item.original_price)}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />

        {/* Popular */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Most popular</Text>
        </View>
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          {popular.map((item) => {
            const Icon = ICONS[item.icon] || FileText;
            return (
              <TouchableOpacity
                key={item.slug}
                testID={`popular-${item.slug}`}
                style={styles.popularCard}
                onPress={() => router.push(`/service/${item.slug}`)}
              >
                <View style={[styles.popularIcon, { backgroundColor: colors.bgMuted }]}>
                  <Icon color={colors.text} size={20} strokeWidth={2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.popularCategory}>{item.category}</Text>
                  <Text style={styles.popularName}>{item.name}</Text>
                  <Text style={styles.popularDesc} numberOfLines={1}>{item.short_desc}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.popularPrice}>{formatINR(item.price)}</Text>
                  <ArrowRight color={colors.textSecondary} size={16} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Consultation CTA */}
        <TouchableOpacity testID="home-consult" style={styles.consultBanner} onPress={() => router.push("/consult")}>
          <View style={styles.consultLeft}>
            <Text style={styles.consultTitle}>📞 Free Expert Consultation</Text>
            <Text style={styles.consultSub}>Talk to a CA / Lawyer in 30 mins · No charge</Text>
          </View>
          <View style={styles.consultBtn}><Text style={styles.consultBtnText}>Book →</Text></View>
        </TouchableOpacity>

        {/* Packages */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Bundles · Save big</Text>
        </View>
        <FlatList
          horizontal
          data={packages}
          keyExtractor={(i) => i.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
          renderItem={({ item }) => (
            <TouchableOpacity testID={`pkg-${item.id}`} style={styles.pkgCard} onPress={() => router.push("/(tabs)/services")}>
              <Text style={styles.pkgEmoji}>📦</Text>
              <Text style={styles.pkgName}>{item.name}</Text>
              <Text style={styles.pkgTagline} numberOfLines={2}>{item.tagline}</Text>
              <View style={styles.pkgPrices}>
                <Text style={styles.pkgPrice}>{formatINR(item.price)}</Text>
                <Text style={styles.pkgStrike}>{formatINR(item.original_price)}</Text>
              </View>
              <View style={styles.pkgSave}><Text style={styles.pkgSaveText}>SAVE {formatINR(item.savings)}</Text></View>
            </TouchableOpacity>
          )}
        />

        {/* Trust */}
        <View style={styles.trustBlock}>
          <Text style={styles.trustTitle}>Trusted by 2,50,000+ Indian businesses</Text>
          <View style={styles.trustRow}>
            <View style={styles.trustStat}>
              <Text style={styles.trustStatNum}>4.8★</Text>
              <Text style={styles.trustStatLabel}>12K+ reviews</Text>
            </View>
            <View style={styles.trustStat}>
              <Text style={styles.trustStatNum}>500+</Text>
              <Text style={styles.trustStatLabel}>Expert CAs</Text>
            </View>
            <View style={styles.trustStat}>
              <Text style={styles.trustStatNum}>100%</Text>
              <Text style={styles.trustStatLabel}>Secure</Text>
            </View>
          </View>
          <View style={styles.partnerRow}>
            {["MCA", "GST", "ICAI", "ICSI", "ISO"].map((p) => (
              <View key={p} style={styles.partnerChip}><Text style={styles.partnerText}>{p}</Text></View>
            ))}
          </View>
        </View>

        {/* Testimonials */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>What customers say</Text>
        </View>
        <FlatList
          horizontal
          data={testimonials}
          keyExtractor={(_, i) => String(i)}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
          renderItem={({ item }) => (
            <View style={styles.testCard}>
              <Text style={styles.testStars}>{"★".repeat(item.rating)}</Text>
              <Text style={styles.testText} numberOfLines={4}>{item.text}</Text>
              <Text style={styles.testName}>— {item.name}, {item.city}</Text>
              <View style={styles.testService}><Text style={styles.testServiceText}>{item.service}</Text></View>
            </View>
          )}
        />

        {/* Knowledge Hub teaser */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Knowledge hub</Text>
          <TouchableOpacity testID="all-articles" onPress={() => router.push("/blog")}>
            <Text style={styles.seeAll}>See all →</Text>
          </TouchableOpacity>
        </View>
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
          {articles.slice(0, 3).map((a) => (
            <TouchableOpacity key={a.id} testID={`home-article-${a.id}`} style={styles.artCard} onPress={() => router.push({ pathname: "/blog", params: { id: a.id } })}>
              <View style={{ flex: 1 }}>
                <Text style={styles.artCat}>{a.category}</Text>
                <Text style={styles.artTitle} numberOfLines={2}>{a.title}</Text>
                <Text style={styles.artMin}>{a.read_min} min read</Text>
              </View>
              <Text style={styles.artArrow}>→</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Floating CTA */}
      <TouchableOpacity testID="floating-consult" style={styles.fab} onPress={() => router.push("/consult")}>
        <Text style={styles.fabText}>💬 Talk to expert</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  hi: { fontSize: 13, color: colors.textSecondary, fontWeight: "600" },
  headline: { fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.8, lineHeight: 34, marginTop: 4 },
  trustBadge: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.accentBorder,
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: radius.pill,
  },
  trustBadgeText: { fontSize: 12, fontWeight: "700", color: colors.accentDark },
  hero: {
    marginHorizontal: spacing.lg, marginVertical: spacing.md,
    backgroundColor: colors.primary, borderRadius: radius.xl, padding: spacing.lg,
  },
  heroBadge: {
    alignSelf: "flex-start", backgroundColor: colors.accent,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, marginBottom: spacing.sm,
  },
  heroBadgeText: { color: "#fff", fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  heroTitle: { color: "#fff", fontSize: 24, fontWeight: "800", letterSpacing: -0.5, marginTop: 4 },
  heroSubtitle: { color: "#CBD5E1", fontSize: 14, marginTop: 6 },
  heroCta: {
    flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.md,
    backgroundColor: colors.accent, alignSelf: "flex-start",
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.md,
  },
  heroCtaText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  consultBanner: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    marginHorizontal: spacing.lg, marginBottom: spacing.md, padding: spacing.md,
    backgroundColor: colors.accentSoft, borderRadius: radius.lg, gap: spacing.md,
  },
  consultLeft: { flex: 1 },
  consultTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  consultSub: { fontSize: 11, color: colors.accentDark, marginTop: 2, fontWeight: "600" },
  consultBtn: { backgroundColor: colors.accent, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md },
  consultBtnText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  sectionTitle: {
    fontSize: 20, fontWeight: "800", color: colors.text, letterSpacing: -0.5,
    marginHorizontal: spacing.lg, marginTop: spacing.lg, marginBottom: spacing.md,
  },
  sectionHead: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingRight: spacing.lg,
  },
  seeAll: { color: colors.accent, fontSize: 13, fontWeight: "700" },
  categoryGrid: {
    flexDirection: "row", flexWrap: "wrap", gap: spacing.md, paddingHorizontal: spacing.lg,
  },
  catCard: {
    width: "47%", backgroundColor: colors.card, borderRadius: radius.lg,
    borderWidth: 1, padding: spacing.md,
  },
  catIcon: {
    width: 44, height: 44, borderRadius: radius.md,
    alignItems: "center", justifyContent: "center", marginBottom: spacing.sm,
  },
  catName: { fontSize: 14, fontWeight: "700", color: colors.text },
  catCount: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  featuredCard: {
    width: 210, backgroundColor: colors.card, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, padding: spacing.md,
  },
  featuredIcon: {
    width: 40, height: 40, borderRadius: radius.md,
    alignItems: "center", justifyContent: "center", marginBottom: spacing.sm,
  },
  featuredCategory: { fontSize: 10, color: colors.accent, fontWeight: "800", letterSpacing: 0.5 },
  featuredName: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 4, minHeight: 40 },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: spacing.sm },
  price: { fontSize: 18, fontWeight: "800", color: colors.text },
  priceStrike: { fontSize: 12, color: colors.textTertiary, textDecorationLine: "line-through" },
  popularCard: {
    flexDirection: "row", alignItems: "center", gap: spacing.md,
    padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.card,
  },
  popularIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  popularCategory: { fontSize: 10, color: colors.textSecondary, fontWeight: "700", letterSpacing: 0.4 },
  popularName: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 2 },
  popularDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  popularPrice: { fontSize: 15, fontWeight: "800", color: colors.text, marginBottom: 4 },
  pkgCard: { width: 220, padding: spacing.md, backgroundColor: colors.bgMuted, borderRadius: radius.lg },
  pkgEmoji: { fontSize: 24 },
  pkgName: { fontSize: 16, fontWeight: "800", color: colors.text, marginTop: 6 },
  pkgTagline: { fontSize: 12, color: colors.textSecondary, marginTop: 4, minHeight: 32 },
  pkgPrices: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: spacing.sm },
  pkgPrice: { fontSize: 18, fontWeight: "800", color: colors.text },
  pkgStrike: { fontSize: 11, color: colors.textTertiary, textDecorationLine: "line-through" },
  pkgSave: { backgroundColor: colors.accent, alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm, marginTop: 6 },
  pkgSaveText: { color: "#fff", fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  testCard: { width: 260, padding: spacing.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  testStars: { color: "#F59E0B", fontSize: 16 },
  testText: { fontSize: 13, color: colors.text, marginTop: 6, fontStyle: "italic", lineHeight: 19 },
  testName: { fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginTop: 8 },
  testService: { backgroundColor: colors.accentSoft, alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm, marginTop: 6 },
  testServiceText: { fontSize: 10, fontWeight: "800", color: colors.accentDark },
  artCard: { flexDirection: "row", alignItems: "center", padding: spacing.md, backgroundColor: colors.bgMuted, borderRadius: radius.md },
  artCat: { fontSize: 10, fontWeight: "800", color: colors.accent, letterSpacing: 0.5 },
  artTitle: { fontSize: 14, fontWeight: "800", color: colors.text, marginTop: 2 },
  artMin: { fontSize: 11, color: colors.textTertiary, marginTop: 4 },
  artArrow: { fontSize: 18, color: colors.textSecondary },
  trustBlock: {
    marginHorizontal: spacing.lg, marginTop: spacing.xl,
    backgroundColor: colors.bgMuted, borderRadius: radius.lg, padding: spacing.lg,
  },
  trustTitle: { fontSize: 14, fontWeight: "700", color: colors.text, textAlign: "center" },
  trustRow: { flexDirection: "row", justifyContent: "space-around", marginTop: spacing.md },
  trustStat: { alignItems: "center" },
  trustStatNum: { fontSize: 20, fontWeight: "800", color: colors.text },
  trustStatLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  partnerRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center", marginTop: spacing.md },
  partnerChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  partnerText: { fontSize: 10, fontWeight: "800", color: colors.textSecondary, letterSpacing: 0.5 },
  fab: {
    position: "absolute", bottom: 20, right: 20,
    backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 12,
    borderRadius: radius.pill, flexDirection: "row", alignItems: "center", gap: 4,
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 5,
  },
  fabText: { color: "#fff", fontSize: 13, fontWeight: "800" },
});
