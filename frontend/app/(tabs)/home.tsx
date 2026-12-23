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
  PhoneCall, MessageSquare, Package, Star, LogIn,
} from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { colors, spacing, radius, shadow, formatINR, CATEGORY_META } from "../../src/theme";

const ICONS: Record<string, any> = {
  Receipt, Briefcase, TrendingUp, FileCheck2, CalendarCheck, Building2,
  Users, User: UserIcon, Handshake, Award, Utensils, Globe, Store,
  ShieldCheck, Copyright, FileText,
};

const CAT_ICON: Record<string, any> = {
  "Tax Filing": Receipt,
  "GST": FileCheck2,
  "Company Registration": Building2,
  "Licenses": Award,
  "Intellectual Property": ShieldCheck,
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
        contentContainerStyle={styles.container}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandGroup}>
            <View style={styles.logoBox}>
              <ShieldCheck color={colors.accent} size={22} strokeWidth={2.4} />
            </View>
            <View>
              <Text style={styles.brandTitle}>Wadhwani LegalPro</Text>
              <Text style={styles.brandSub}>
                {user ? `Welcome back, ${user.name.split(" ")[0]}` : "Tax, GST & Legal Compliance"}
              </Text>
            </View>
          </View>
          {user ? (
            <TouchableOpacity style={styles.accountPill} onPress={() => router.push("/(tabs)/profile")}>
              <ShieldCheck color={colors.accent} size={14} />
              <Text style={styles.accountPillText}>Verified Portal</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              testID="home-signin-button"
              style={styles.signinPill}
              onPress={() => router.push("/(auth)/login")}
            >
              <LogIn color={colors.primaryFg} size={14} />
              <Text style={styles.signinPillText}>Sign In</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Hero */}
        <TouchableOpacity
          testID="hero-file-itr"
          style={styles.hero}
          onPress={() => router.push("/service/itr-salaried")}
          activeOpacity={0.92}
        >
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>CA-ASSISTED COMPLIANCE</Text>
          </View>
          <Text style={styles.heroTitle}>Tax & Legal filings, handled end-to-end</Text>
          <Text style={styles.heroSubtitle}>
            Transparent fixed pricing, dedicated Chartered Accountants, and secure document tracking. Starts at ₹499.
          </Text>
          <View style={styles.heroCta}>
            <Text style={styles.heroCtaText}>Start Income Tax Filing</Text>
            <ArrowRight color="#fff" size={16} strokeWidth={2.5} />
          </View>
        </TouchableOpacity>

        {/* Categories */}
        <Text style={styles.sectionTitle}>Practice Areas</Text>
        <View style={styles.categoryGrid}>
          {categories.map((c) => {
            const meta = CATEGORY_META[c.name] || { color: colors.accent, soft: colors.accentSoft, emoji: "" };
            const CatIcon = CAT_ICON[c.name] || FileText;
            return (
              <TouchableOpacity
                key={c.name}
                testID={`category-${c.name.toLowerCase().replace(/\s+/g, "-")}`}
                style={styles.catCard}
                onPress={() => router.push({ pathname: "/(tabs)/services", params: { category: c.name } })}
              >
                <View style={[styles.catIcon, { backgroundColor: meta.soft }]}>
                  <CatIcon color={meta.color} size={20} strokeWidth={2.2} />
                </View>
                <Text style={styles.catName}>{c.name}</Text>
                <Text style={styles.catCount}>{c.count} services</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Featured */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Featured Services</Text>
          <TouchableOpacity onPress={() => router.push("/(tabs)/services")}>
            <Text style={styles.seeAll}>View all</Text>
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
                  <Icon color={colors.accent} size={20} strokeWidth={2.1} />
                </View>
                <Text style={styles.featuredCategory}>{item.category.toUpperCase()}</Text>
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
          <Text style={styles.sectionTitle}>Most Requested</Text>
        </View>
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
          {popular.map((item) => {
            const Icon = ICONS[item.icon] || FileText;
            return (
              <TouchableOpacity
                key={item.slug}
                testID={`popular-${item.slug}`}
                style={styles.popularCard}
                onPress={() => router.push(`/service/${item.slug}`)}
              >
                <View style={styles.popularIcon}>
                  <Icon color={colors.text} size={20} strokeWidth={2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.popularCategory}>{item.category}</Text>
                  <Text style={styles.popularName}>{item.name}</Text>
                  <Text style={styles.popularDesc} numberOfLines={1}>{item.short_desc}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.popularPrice}>{formatINR(item.price)}</Text>
                  <ArrowRight color={colors.textTertiary} size={16} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Consultation CTA */}
        <TouchableOpacity testID="home-consult" style={styles.consultBanner} onPress={() => router.push("/consult")}>
          <View style={styles.consultIconBox}>
            <PhoneCall color={colors.accent} size={20} strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.consultTitle}>Schedule an Expert Consultation</Text>
            <Text style={styles.consultSub}>Speak directly with a Chartered Accountant or Legal Advisor</Text>
          </View>
          <View style={styles.consultBtn}>
            <Text style={styles.consultBtnText}>Book Call</Text>
          </View>
        </TouchableOpacity>

        {/* Packages */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Business Bundles</Text>
        </View>
        <FlatList
          horizontal
          data={packages}
          keyExtractor={(i) => i.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
          renderItem={({ item }) => (
            <TouchableOpacity testID={`pkg-${item.id}`} style={styles.pkgCard} onPress={() => router.push("/(tabs)/services")}>
              <View style={styles.pkgHeader}>
                <View style={styles.pkgIconBox}>
                  <Package color={colors.accent} size={18} />
                </View>
                <View style={styles.pkgSave}>
                  <Text style={styles.pkgSaveText}>SAVE {formatINR(item.savings)}</Text>
                </View>
              </View>
              <Text style={styles.pkgName}>{item.name}</Text>
              <Text style={styles.pkgTagline} numberOfLines={2}>{item.tagline}</Text>
              <View style={styles.pkgPrices}>
                <Text style={styles.pkgPrice}>{formatINR(item.price)}</Text>
                <Text style={styles.pkgStrike}>{formatINR(item.original_price)}</Text>
              </View>
            </TouchableOpacity>
          )}
        />

        {/* Trust */}
        <View style={styles.trustBlock}>
          <Text style={styles.trustTitle}>Built for Indian Businesses & Founders</Text>
          <View style={styles.trustRow}>
            <View style={styles.trustStat}>
              <Text style={styles.trustStatNum}>4.8 / 5</Text>
              <Text style={styles.trustStatLabel}>Client Rating</Text>
            </View>
            <View style={styles.trustStat}>
              <Text style={styles.trustStatNum}>500+</Text>
              <Text style={styles.trustStatLabel}>Verified CAs & Lawyers</Text>
            </View>
            <View style={styles.trustStat}>
              <Text style={styles.trustStatNum}>100%</Text>
              <Text style={styles.trustStatLabel}>Encrypted Storage</Text>
            </View>
          </View>
          <View style={styles.partnerRow}>
            {["MCA", "GSTN", "ICAI", "ICSI", "ISO 27001"].map((p) => (
              <View key={p} style={styles.partnerChip}><Text style={styles.partnerText}>{p}</Text></View>
            ))}
          </View>
        </View>

        {/* Testimonials */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Client Stories</Text>
        </View>
        <FlatList
          horizontal
          data={testimonials}
          keyExtractor={(_, i) => String(i)}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
          renderItem={({ item }) => (
            <View style={styles.testCard}>
              <View style={styles.starsRow}>
                {Array.from({ length: item.rating || 5 }).map((_, idx) => (
                  <Star key={idx} color="#F59E0B" fill="#F59E0B" size={14} />
                ))}
              </View>
              <Text style={styles.testText} numberOfLines={4}>{item.text}</Text>
              <Text style={styles.testName}>{item.name} · {item.city}</Text>
              <View style={styles.testService}><Text style={styles.testServiceText}>{item.service}</Text></View>
            </View>
          )}
        />

        {/* Knowledge Hub teaser */}
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>Compliance Guides</Text>
          <TouchableOpacity testID="all-articles" onPress={() => router.push("/blog")}>
            <Text style={styles.seeAll}>All guides</Text>
          </TouchableOpacity>
        </View>
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
          {articles.slice(0, 3).map((a) => (
            <TouchableOpacity key={a.id} testID={`home-article-${a.id}`} style={styles.artCard} onPress={() => router.push({ pathname: "/blog", params: { id: a.id } })}>
              <View style={{ flex: 1 }}>
                <Text style={styles.artCat}>{a.category.toUpperCase()}</Text>
                <Text style={styles.artTitle} numberOfLines={2}>{a.title}</Text>
                <Text style={styles.artMin}>{a.read_min} min read</Text>
              </View>
              <ArrowRight color={colors.textTertiary} size={16} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Floating CTA */}
      <TouchableOpacity testID="floating-consult" style={styles.fab} onPress={() => router.push("/consult")}>
        <MessageSquare color="#fff" size={16} />
        <Text style={styles.fabText}>Talk to Expert</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { paddingBottom: 100, maxWidth: 1080, width: "100%", alignSelf: "center" },
  header: {
    paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  brandGroup: { flexDirection: "row", alignItems: "center", gap: 12 },
  logoBox: {
    width: 42, height: 42, borderRadius: radius.md,
    backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentBorder,
    alignItems: "center", justifyContent: "center",
  },
  brandTitle: { fontSize: 22, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  brandSub: { fontSize: 12, color: colors.textSecondary, fontWeight: "500" },
  accountPill: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.accentBorder,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, ...shadow.sm,
  },
  accountPillText: { fontSize: 12, fontWeight: "700", color: colors.accentDark },
  signinPill: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 16, paddingVertical: 9, borderRadius: radius.pill, ...shadow.sm,
  },
  signinPillText: { fontSize: 13, fontWeight: "700", color: colors.primaryFg },
  hero: {
    marginHorizontal: spacing.lg, marginVertical: spacing.sm,
    backgroundColor: colors.primary, borderRadius: radius.xl, padding: spacing.lg,
    ...shadow.lg,
  },
  heroBadge: {
    alignSelf: "flex-start", backgroundColor: "rgba(16, 185, 129, 0.16)",
    borderWidth: 1, borderColor: "rgba(16, 185, 129, 0.35)",
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, marginBottom: spacing.sm,
  },
  heroBadgeText: { color: "#6EE7B7", fontSize: 10, fontWeight: "800", letterSpacing: 0.7 },
  heroTitle: { color: "#fff", fontSize: 26, fontWeight: "800", letterSpacing: -0.6, marginTop: 4, lineHeight: 32 },
  heroSubtitle: { color: "#CBD5E1", fontSize: 14, marginTop: 8, lineHeight: 20, maxWidth: 620 },
  heroCta: {
    flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing.md,
    backgroundColor: colors.accent, alignSelf: "flex-start",
    paddingHorizontal: 18, paddingVertical: 11, borderRadius: radius.md,
  },
  heroCtaText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  consultBanner: {
    flexDirection: "row", alignItems: "center",
    marginHorizontal: spacing.lg, marginTop: spacing.lg, marginBottom: spacing.sm, padding: spacing.md,
    backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    gap: spacing.md, ...shadow.sm,
  },
  consultIconBox: {
    width: 44, height: 44, borderRadius: radius.md,
    backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center",
  },
  consultTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
  consultSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  consultBtn: { backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.md },
  consultBtnText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  sectionTitle: {
    fontSize: 19, fontWeight: "800", color: colors.text, letterSpacing: -0.4,
    marginHorizontal: spacing.lg, marginTop: spacing.lg, marginBottom: spacing.md,
  },
  sectionHead: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingRight: spacing.lg,
  },
  seeAll: { color: colors.accent, fontSize: 13, fontWeight: "700", marginTop: spacing.md },
  categoryGrid: {
    flexDirection: "row", flexWrap: "wrap", gap: spacing.md, paddingHorizontal: spacing.lg,
  },
  catCard: {
    flex: 1, minWidth: 150, backgroundColor: colors.bg, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, padding: spacing.md, ...shadow.sm,
  },
  catIcon: {
    width: 40, height: 40, borderRadius: radius.md,
    alignItems: "center", justifyContent: "center", marginBottom: spacing.sm,
  },
  catName: { fontSize: 14, fontWeight: "700", color: colors.text },
  catCount: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  featuredCard: {
    width: 220, backgroundColor: colors.bg, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, padding: spacing.md, ...shadow.sm,
  },
  featuredIcon: {
    width: 40, height: 40, borderRadius: radius.md,
    alignItems: "center", justifyContent: "center", marginBottom: spacing.sm,
  },
  featuredCategory: { fontSize: 10, color: colors.accent, fontWeight: "800", letterSpacing: 0.6 },
  featuredName: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 4, minHeight: 40 },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: spacing.sm },
  price: { fontSize: 18, fontWeight: "800", color: colors.text },
  priceStrike: { fontSize: 12, color: colors.textTertiary, textDecorationLine: "line-through" },
  popularCard: {
    flexDirection: "row", alignItems: "center", gap: spacing.md,
    padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.bg, ...shadow.sm,
  },
  popularIcon: {
    width: 44, height: 44, borderRadius: radius.md,
    backgroundColor: colors.bgSubtle, alignItems: "center", justifyContent: "center",
  },
  popularCategory: { fontSize: 11, color: colors.textSecondary, fontWeight: "600" },
  popularName: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 2 },
  popularDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  popularPrice: { fontSize: 15, fontWeight: "800", color: colors.text, marginBottom: 4 },
  pkgCard: {
    width: 240, padding: spacing.md, backgroundColor: colors.bg,
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, ...shadow.sm,
  },
  pkgHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  pkgIconBox: { width: 34, height: 34, borderRadius: radius.sm, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
  pkgName: { fontSize: 16, fontWeight: "800", color: colors.text },
  pkgTagline: { fontSize: 12, color: colors.textSecondary, marginTop: 4, minHeight: 32 },
  pkgPrices: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: spacing.sm },
  pkgPrice: { fontSize: 18, fontWeight: "800", color: colors.text },
  pkgStrike: { fontSize: 12, color: colors.textTertiary, textDecorationLine: "line-through" },
  pkgSave: { backgroundColor: colors.accentSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm },
  pkgSaveText: { color: colors.accentDark, fontSize: 10, fontWeight: "800", letterSpacing: 0.4 },
  testCard: {
    width: 270, padding: spacing.md, backgroundColor: colors.bg,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, ...shadow.sm,
  },
  starsRow: { flexDirection: "row", gap: 3 },
  testText: { fontSize: 13, color: colors.text, marginTop: 8, lineHeight: 19 },
  testName: { fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginTop: 10 },
  testService: { backgroundColor: colors.bgSubtle, alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm, marginTop: 6 },
  testServiceText: { fontSize: 10, fontWeight: "700", color: colors.textSecondary },
  artCard: {
    flexDirection: "row", alignItems: "center", padding: spacing.md,
    backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, ...shadow.sm,
  },
  artCat: { fontSize: 10, fontWeight: "800", color: colors.accent, letterSpacing: 0.5 },
  artTitle: { fontSize: 14, fontWeight: "700", color: colors.text, marginTop: 2 },
  artMin: { fontSize: 11, color: colors.textTertiary, marginTop: 4 },
  trustBlock: {
    marginHorizontal: spacing.lg, marginTop: spacing.xl,
    backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.lg, ...shadow.sm,
  },
  trustTitle: { fontSize: 14, fontWeight: "700", color: colors.text, textAlign: "center" },
  trustRow: { flexDirection: "row", justifyContent: "space-around", marginTop: spacing.md },
  trustStat: { alignItems: "center" },
  trustStatNum: { fontSize: 20, fontWeight: "800", color: colors.text },
  trustStatLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  partnerRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, marginTop: spacing.md },
  partnerChip: {
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm,
    backgroundColor: colors.bgSubtle, borderWidth: 1, borderColor: colors.border,
  },
  partnerText: { fontSize: 11, fontWeight: "700", color: colors.textSecondary },
  fab: {
    position: "absolute", right: spacing.lg, bottom: spacing.lg,
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 12,
    borderRadius: radius.pill, ...shadow.lg,
  },
  fabText: { color: "#fff", fontSize: 13, fontWeight: "700" },
});
