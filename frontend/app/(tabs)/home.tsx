import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  RefreshControl, ActivityIndicator, Image, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Search, ShieldCheck, ArrowRight, Bell, Star, Scale,
  Briefcase, BookOpen, Phone, CheckCircle2, Lock, Package, Clock,
} from "lucide-react-native";
import { useAuth } from "../../src/auth";
import { api } from "../../src/api";
import { Service, Order } from "../../src/types";
import { colors, spacing, radius, shadow, formatINR } from "../../src/theme";

const STATUS_LABELS: Record<string, string> = {
  placed: "Order Placed",
  docs_pending: "Documents Pending",
  under_review: "Under Review",
  filed: "Filed with Govt",
  completed: "Completed",
  cancelled: "Cancelled",
};

export default function HomeScreen() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 640 && width < 1024;
  const containerPad = isDesktop ? spacing.xl : spacing.lg;

  const [services, setServices] = useState<Service[]>([]);
  const [packages, setPackages] = useState<Record<string, unknown>[]>([]);
  const [testimonials, setTestimonials] = useState<Record<string, unknown>[]>([]);
  const [articles, setArticles] = useState<Record<string, unknown>[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [unread, setUnread] = useState(0);
  const [search, setSearch] = useState("");
  const [selectedCat, setSelectedCat] = useState("All");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [svcs, pkgs, tests, arts] = await Promise.all([
        api.services().catch(() => [] as Service[]),
        api.packages().catch(() => []),
        api.testimonials().catch(() => []),
        api.knowledge().catch(() => []),
      ]);
      setServices(Array.isArray(svcs) ? svcs : []);
      setPackages(Array.isArray(pkgs) ? pkgs : []);
      setTestimonials(Array.isArray(tests) ? tests : []);
      setArticles(Array.isArray(arts) ? arts : []);

      if (user) {
        const [n, ords] = await Promise.all([
          api.notifications().catch(() => ({ unread: 0, items: [] })),
          api.myOrders().catch(() => [] as Order[]),
        ]);
        setUnread(n?.unread || 0);
        setRecentOrders(Array.isArray(ords) ? ords.slice(0, 3) : []);
      } else {
        setUnread(0);
        setRecentOrders([]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const categories = ["All", ...Array.from(new Set(services.map((s) => s.category).filter(Boolean)))];

  const filtered = services.filter((s) => {
    const matchesCat = selectedCat === "All" || s.category === selectedCat;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      (s.short_desc || "").toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  const handleBookService = (slug: string) => {
    if (!user) {
      router.push("/(auth)/login");
      return;
    }
    router.push(`/service/${slug}`);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const cardWidthStyle = isDesktop
    ? { width: "31.8%" as const }
    : isTablet
      ? { width: "48.2%" as const }
      : { width: "100%" as const };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="home-screen">
      {/* Top Corporate Announcement Bar */}
      <View style={styles.topBar}>
        <View style={[styles.container, styles.topBarInner, { paddingHorizontal: containerPad }]}>
          <Text style={styles.topBarText} numberOfLines={1}>
            Chartered Accountants & Legal Advisors • GST, Income Tax, ROC & Registrations
          </Text>
          {isDesktop && (
            <View style={styles.topBarRight}>
              <Phone size={13} color="#CBD5E1" />
              <Text style={styles.topBarPhone}>+91 96968 93625</Text>
              <Text style={styles.topBarDivider}>|</Text>
              <TouchableOpacity onPress={() => router.push(user ? "/(tabs)/orders" : "/(auth)/login")}>
                <Text style={styles.topBarLink}>{user ? "Client Portal" : "Portal Login"}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>

      {/* Sticky White Main Navbar */}
      <View style={styles.navbar}>
        <View style={[styles.container, styles.navInner, { paddingHorizontal: containerPad }]}>
          <TouchableOpacity style={styles.brandRow} onPress={() => router.push("/(tabs)/home")}>
            <View style={styles.logoBadge}>
              <Scale color="#FFFFFF" size={18} strokeWidth={2.2} />
            </View>
            <View>
              <Text style={styles.brandName}>Wadhwani LegalPro</Text>
              <Text style={styles.brandSub}>Tax & Corporate Compliance</Text>
            </View>
          </TouchableOpacity>

          {isDesktop && (
            <View style={styles.navLinks}>
              <TouchableOpacity onPress={() => router.push("/(tabs)/home")}>
                <Text style={[styles.navLink, styles.navLinkActive]}>Home</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push("/(tabs)/services")}>
                <Text style={styles.navLink}>Services</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push(user ? "/(tabs)/orders" : "/(auth)/login")}>
                <Text style={styles.navLink}>My Orders</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push("/consultation")}>
                <Text style={styles.navLink}>Consultations</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => router.push("/knowledge")}>
                <Text style={styles.navLink}>Guides</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.navActions}>
            {user ? (
              <>
                <TouchableOpacity
                  testID="notifications-btn"
                  style={styles.bellBtn}
                  onPress={() => router.push("/notifications")}
                >
                  <Bell color={colors.text} size={18} strokeWidth={2.1} />
                  {unread > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
                    </View>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.userPill}
                  onPress={() => router.push("/(tabs)/profile")}
                >
                  <Text style={styles.userPillText} numberOfLines={1}>
                    {user.name.split(" ")[0]}
                  </Text>
                </TouchableOpacity>
                {isDesktop && (
                  <TouchableOpacity style={styles.outlineSmBtn} onPress={logout}>
                    <Text style={styles.outlineSmBtnText}>Sign Out</Text>
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.outlineSmBtn}
                  onPress={() => router.push("/(auth)/login")}
                >
                  <Text style={styles.outlineSmBtnText}>Sign In</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.primarySmBtn}
                  onPress={() => router.push("/(auth)/signup")}
                >
                  <Text style={styles.primarySmBtnText}>Get Started</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      >
        {/* Corporate Hero Section */}
        <View style={styles.heroBand}>
          <View style={[styles.container, isDesktop ? styles.heroGrid : styles.heroStack, { paddingHorizontal: containerPad }]}>
            <View style={{ flex: 1 }}>
              <View style={styles.heroPill}>
                <ShieldCheck color="#60A5FA" size={14} />
                <Text style={styles.heroPillText}>Trusted Legal, Tax & ROC Compliance</Text>
              </View>
              <Text style={[styles.heroTitle, isDesktop && { fontSize: 40, lineHeight: 48 }]}>
                {user
                  ? `Welcome back, ${user.name.split(" ")[0]}.`
                  : "Corporate Legal, GST & Tax Compliance Made Effortless."}
              </Text>
              <Text style={styles.heroDesc}>
                {user
                  ? "Browse verified compliance services, upload documents securely, and track every filing milestone in real time."
                  : "Transparent fixed pricing, dedicated Chartered Accountants, and real-time online order tracking for Indian businesses and individuals."}
              </Text>

              <View style={styles.heroCtaRow}>
                <TouchableOpacity
                  style={styles.heroPrimaryBtn}
                  onPress={() => router.push("/(tabs)/services")}
                >
                  <Text style={styles.heroPrimaryText}>Browse Services</Text>
                  <ArrowRight color="#FFFFFF" size={16} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.heroSecondaryBtn}
                  onPress={() => router.push("/consultation")}
                >
                  <Text style={styles.heroSecondaryText}>Book Expert Consultation</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Right Hero Card */}
            <View style={[styles.heroCard, isDesktop && { width: 390 }]}>
              <Text style={styles.heroCardEyebrow}>WHY WADHWANI LEGALPRO</Text>
              <Text style={styles.heroCardTitle}>End-to-End Filing Guarantee</Text>
              <View style={styles.heroCardList}>
                <View style={styles.heroCardItem}>
                  <CheckCircle2 color={colors.accent} size={17} />
                  <Text style={styles.heroCardItemText}>Public catalog with transparent fixed fees</Text>
                </View>
                <View style={styles.heroCardItem}>
                  <CheckCircle2 color={colors.accent} size={17} />
                  <Text style={styles.heroCardItemText}>Secure encrypted document vault & tracking</Text>
                </View>
                <View style={styles.heroCardItem}>
                  <CheckCircle2 color={colors.accent} size={17} />
                  <Text style={styles.heroCardItemText}>Dedicated CA & Legal team assignment</Text>
                </View>
              </View>
              {!user && (
                <TouchableOpacity
                  style={styles.heroCardBtn}
                  onPress={() => router.push("/(auth)/login")}
                >
                  <Lock color={colors.primary} size={15} />
                  <Text style={styles.heroCardBtnText}>Sign in to place an order</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        {/* Logged-in Client Recent Orders Strip */}
        {user && (
          <View style={[styles.container, { paddingHorizontal: containerPad, marginTop: spacing.lg }]}>
            <View style={styles.trackerBanner}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.trackerEyebrow}>CLIENT PORTAL</Text>
                  <Text style={styles.trackerHeading}>
                    {recentOrders.length > 0 ? "Your Recent Orders" : "Ready to start your first filing?"}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => router.push("/(tabs)/orders")}>
                  <Text style={styles.linkText}>View All Orders</Text>
                </TouchableOpacity>
              </View>

              {recentOrders.length > 0 ? (
                <View style={[styles.orderStripGrid, isDesktop && { flexDirection: "row" }]}>
                  {recentOrders.map((ord) => (
                    <TouchableOpacity
                      key={ord.id}
                      style={[styles.orderMiniCard, isDesktop && { flex: 1 }]}
                      onPress={() => router.push(`/order/${ord.id}`)}
                    >
                      <View style={styles.rowBetween}>
                        <Text style={styles.orderMiniNum}>#{ord.id.slice(0, 8).toUpperCase()}</Text>
                        <View style={styles.statusChip}>
                          <Text style={styles.statusChipText}>{STATUS_LABELS[ord.status] || ord.status}</Text>
                        </View>
                      </View>
                      <Text style={styles.orderMiniName} numberOfLines={1}>{ord.service_name}</Text>
                      <View style={styles.rowBetween}>
                        <Text style={styles.orderMiniPrice}>{formatINR(ord.amount)}</Text>
                        <Text style={styles.orderMiniLink}>Track Progress →</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <Text style={styles.emptyTrackerText}>
                  Select any service below to place an order and upload your documents.
                </Text>
              )}
            </View>
          </View>
        )}

        {/* Service Catalog Section */}
        <View style={[styles.container, { paddingHorizontal: containerPad, marginTop: spacing.xl }]}>
          <View style={[styles.catalogHeader, isDesktop && styles.rowBetween]}>
            <View>
              <Text style={styles.sectionEyebrow}>SERVICE CATALOG</Text>
              <Text style={styles.sectionTitle}>Transparent Legal & Tax Solutions</Text>
              <Text style={styles.sectionSub}>
                Browse all services and pricing freely. Sign in when you are ready to place an order.
              </Text>
            </View>
            <View style={[styles.searchBox, isDesktop && { width: 320 }]}>
              <Search color={colors.textTertiary} size={17} />
              <TextInput
                testID="home-search-input"
                style={styles.searchInput}
                placeholder="Search GST, ITR, Company, Trademark..."
                placeholderTextColor={colors.textTertiary}
                value={search}
                onChangeText={setSearch}
              />
            </View>
          </View>

          {/* Category Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catRow}
          >
            {categories.map((cat) => {
              const active = selectedCat === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[styles.catChip, active && styles.catChipActive]}
                  onPress={() => setSelectedCat(cat)}
                >
                  <Text style={[styles.catChipText, active && styles.catChipTextActive]}>{cat}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Responsive Catalog Grid */}
          <View style={styles.catalogGrid}>
            {filtered.map((item) => (
              <View key={item.slug} style={[styles.serviceCard, cardWidthStyle]}>
                {item.image_url ? (
                  <Image source={{ uri: item.image_url }} style={styles.serviceImg} resizeMode="cover" />
                ) : (
                  <View style={styles.serviceImgPlaceholder}>
                    <Briefcase color={colors.primary} size={24} />
                  </View>
                )}

                <View style={styles.serviceBody}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.serviceCat}>{item.category}</Text>
                    {item.timeline && (
                      <View style={styles.timeRow}>
                        <Clock color={colors.textTertiary} size={12} />
                        <Text style={styles.timeText}>{item.timeline}</Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.serviceName} numberOfLines={2}>{item.name}</Text>
                  <Text style={styles.serviceDesc} numberOfLines={2}>{item.short_desc}</Text>

                  <View style={styles.serviceFooter}>
                    <View>
                      <Text style={styles.priceLabel}>Starting at</Text>
                      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                        <Text style={styles.price}>{formatINR(item.price)}</Text>
                        {item.original_price && item.original_price > item.price && (
                          <Text style={styles.origPrice}>{formatINR(item.original_price)}</Text>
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
                        style={styles.bookBtn}
                        onPress={() => handleBookService(item.slug)}
                      >
                        <Text style={styles.bookBtnText}>{user ? "Order" : "Buy"}</Text>
                        <ArrowRight color="#FFFFFF" size={14} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Compliance Bundles */}
        {packages.length > 0 && (
          <View style={[styles.container, { paddingHorizontal: containerPad, marginTop: spacing.xl }]}>
            <Text style={styles.sectionEyebrow}>ANNUAL RETAINERS</Text>
            <Text style={styles.sectionTitle}>Business Compliance Bundles</Text>
            <View style={[styles.catalogGrid, { marginTop: spacing.md }]}>
              {packages.map((p: Record<string, unknown>, idx) => (
                <View key={String(p.id || idx)} style={[styles.bundleCard, cardWidthStyle]}>
                  <View style={styles.bundleTop}>
                    <Text style={styles.bundleName}>{String(p.name || "")}</Text>
                    <View style={styles.saveBadge}>
                      <Text style={styles.saveBadgeText}>SAVE {String(p.savings_percent || 20)}%</Text>
                    </View>
                  </View>
                  <Text style={styles.bundleDesc}>{String(p.tagline || p.description || "")}</Text>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bundlePrice}>{formatINR(Number(p.price || 0))}</Text>
                    <TouchableOpacity
                      style={styles.bookBtn}
                      onPress={() => router.push(user ? "/(tabs)/services" : "/(auth)/login")}
                    >
                      <Text style={styles.bookBtnText}>{user ? "Explore" : "Login to Buy"}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Knowledge Guides & Reviews */}
        <View style={[styles.container, { paddingHorizontal: containerPad, marginTop: spacing.xl }]}>
          <View style={isDesktop ? styles.twoColRow : { gap: spacing.lg }}>
            {articles.length > 0 && (
              <View style={{ flex: 1 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionTitle}>Legal & Tax Guides</Text>
                  <TouchableOpacity onPress={() => router.push("/knowledge")}>
                    <Text style={styles.linkText}>All Guides</Text>
                  </TouchableOpacity>
                </View>
                <View style={{ gap: 10, marginTop: 12 }}>
                  {articles.slice(0, 3).map((a: Record<string, unknown>, idx) => (
                    <TouchableOpacity
                      key={String(a.id || idx)}
                      style={styles.guideCard}
                      onPress={() => router.push(`/knowledge?id=${a.id}`)}
                    >
                      <BookOpen color={colors.primary} size={18} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.guideTitle} numberOfLines={1}>{String(a.title || "")}</Text>
                        <Text style={styles.guideMeta}>{String(a.category || "Compliance")} • {String(a.read_time || "4 min read")}</Text>
                      </View>
                      <ArrowRight color={colors.textTertiary} size={16} />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {testimonials.length > 0 && (
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>Client Feedback</Text>
                <View style={{ gap: 10, marginTop: 12 }}>
                  {testimonials.slice(0, 2).map((t: Record<string, unknown>, idx) => (
                    <View key={String(t.id || idx)} style={styles.reviewCard}>
                      <View style={{ flexDirection: "row", gap: 3, marginBottom: 6 }}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star key={n} color={colors.amber} fill={colors.amber} size={13} />
                        ))}
                      </View>
                      <Text style={styles.reviewText}>&ldquo;{String(t.quote || t.text || "")}&rdquo;</Text>
                      <Text style={styles.reviewAuthor}>
                        {String(t.name || "")} — {String(t.company || t.role || "Verified Client")}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </View>
        </View>

        {/* Corporate Footer */}
        <View style={styles.footer}>
          <View style={[styles.container, { paddingHorizontal: containerPad }]}>
            <View style={isDesktop ? styles.footerGrid : { gap: 16 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.footerBrand}>Wadhwani LegalPro</Text>
                <Text style={styles.footerDesc}>
                  Chartered Accountants, Company Secretaries & Legal Advisors delivering transparent business compliance across India.
                </Text>
              </View>
              <View style={styles.footerLinks}>
                <TouchableOpacity onPress={() => router.push("/(tabs)/services")}>
                  <Text style={styles.footerLink}>Services</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.push("/consultation")}>
                  <Text style={styles.footerLink}>Consultations</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.push("/knowledge")}>
                  <Text style={styles.footerLink}>Knowledge Hub</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.push(user ? "/(tabs)/orders" : "/(auth)/login")}>
                  <Text style={styles.footerLink}>{user ? "My Orders" : "Client Login"}</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.footerBottom}>
              <Text style={styles.footerCopy}>© {new Date().getFullYear()} Wadhwani LegalPro. All rights reserved.</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Package color="#94A3B8" size={14} />
                <Text style={styles.footerCopy}>support@wadhwaniassociates.in</Text>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { width: "100%", maxWidth: 1240, alignSelf: "center" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },

  topBar: { backgroundColor: colors.navy, paddingVertical: 8 },
  topBarInner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  topBarText: { color: "#E2E8F0", fontSize: 12, fontWeight: "500", flex: 1 },
  topBarRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  topBarPhone: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
  topBarDivider: { color: "#475569", fontSize: 12 },
  topBarLink: { color: "#93C5FD", fontSize: 12, fontWeight: "700" },

  navbar: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border },
  navInner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 14, gap: 16 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  logoBadge: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center" },
  brandName: { fontSize: 17, fontWeight: "800", color: colors.navy, letterSpacing: -0.3 },
  brandSub: { fontSize: 11, color: colors.textSecondary, fontWeight: "500" },
  navLinks: { flexDirection: "row", alignItems: "center", gap: 22 },
  navLink: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
  navLinkActive: { color: colors.primary, fontWeight: "700" },
  navActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  bellBtn: { width: 38, height: 38, borderRadius: 10, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", position: "relative" },
  badge: { position: "absolute", top: -4, right: -4, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: colors.error, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  badgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  userPill: { backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: "#BFDBFE", paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill },
  userPillText: { color: colors.navy, fontSize: 13, fontWeight: "700" },
  outlineSmBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.bg },
  outlineSmBtnText: { color: colors.navy, fontSize: 13, fontWeight: "700" },
  primarySmBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radius.sm, backgroundColor: colors.primary },
  primarySmBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },

  heroBand: { backgroundColor: colors.navy, paddingVertical: 40 },
  heroGrid: { flexDirection: "row", alignItems: "center", gap: 36 },
  heroStack: { gap: 24 },
  heroPill: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: "rgba(37, 99, 235, 0.22)", borderWidth: 1, borderColor: "rgba(96, 165, 250, 0.35)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, marginBottom: 14 },
  heroPillText: { color: "#BFDBFE", fontSize: 12, fontWeight: "700" },
  heroTitle: { fontSize: 28, lineHeight: 36, fontWeight: "800", color: "#FFFFFF", letterSpacing: -0.5 },
  heroDesc: { fontSize: 15, lineHeight: 23, color: "#CBD5E1", marginTop: 12, maxWidth: 600 },
  heroCtaRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 22 },
  heroPrimaryBtn: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.primary, paddingHorizontal: 20, paddingVertical: 13, borderRadius: radius.sm },
  heroPrimaryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  heroSecondaryBtn: { paddingHorizontal: 18, paddingVertical: 13, borderRadius: radius.sm, borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", backgroundColor: "rgba(255,255,255,0.06)" },
  heroSecondaryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },

  heroCard: { backgroundColor: "#FFFFFF", borderRadius: radius.lg, padding: 22, ...shadow.lg },
  heroCardEyebrow: { fontSize: 11, fontWeight: "800", color: colors.primary, letterSpacing: 0.8 },
  heroCardTitle: { fontSize: 19, fontWeight: "800", color: colors.navy, marginTop: 4 },
  heroCardList: { gap: 12, marginTop: 16 },
  heroCardItem: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroCardItemText: { fontSize: 13, color: colors.text, fontWeight: "600", flex: 1 },
  heroCardBtn: { marginTop: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.brandSoft, borderWidth: 1, borderColor: "#BFDBFE", borderRadius: radius.sm, paddingVertical: 11 },
  heroCardBtnText: { color: colors.primary, fontSize: 13, fontWeight: "700" },

  trackerBanner: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 20, borderWidth: 1, borderColor: colors.border, ...shadow.sm },
  trackerEyebrow: { fontSize: 11, fontWeight: "800", color: colors.accent, letterSpacing: 0.8 },
  trackerHeading: { fontSize: 18, fontWeight: "800", color: colors.navy, marginTop: 2 },
  orderStripGrid: { gap: 12, marginTop: 14 },
  orderMiniCard: { backgroundColor: colors.bgMuted, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 6 },
  orderMiniNum: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  statusChip: { backgroundColor: colors.brandSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  statusChipText: { color: colors.primary, fontSize: 11, fontWeight: "700" },
  orderMiniName: { fontSize: 15, fontWeight: "700", color: colors.navy },
  orderMiniPrice: { fontSize: 14, fontWeight: "800", color: colors.text },
  orderMiniLink: { fontSize: 12, fontWeight: "700", color: colors.primary },
  emptyTrackerText: { fontSize: 13, color: colors.textSecondary, marginTop: 8 },

  catalogHeader: { gap: 14 },
  sectionEyebrow: { fontSize: 11, fontWeight: "800", color: colors.primary, letterSpacing: 0.9 },
  sectionTitle: { fontSize: 22, fontWeight: "800", color: colors.navy, marginTop: 2, letterSpacing: -0.3 },
  sectionSub: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 12, height: 44 },
  searchInput: { flex: 1, fontSize: 14, color: colors.text },
  catRow: { gap: 8, paddingVertical: 16 },
  catChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  catChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  catChipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  catChipTextActive: { color: "#FFFFFF" },

  catalogGrid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  serviceCard: { backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden", ...shadow.sm },
  serviceImg: { width: "100%", height: 148, backgroundColor: colors.bgSubtle },
  serviceImgPlaceholder: { width: "100%", height: 110, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  serviceBody: { padding: 16, gap: 8, flex: 1, justifyContent: "space-between" },
  serviceCat: { fontSize: 11, fontWeight: "800", color: colors.primary, textTransform: "uppercase" },
  timeRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  timeText: { fontSize: 11, color: colors.textSecondary, fontWeight: "600" },
  serviceName: { fontSize: 16, fontWeight: "800", color: colors.navy },
  serviceDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  serviceFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 12, marginTop: 4, borderTopWidth: 1, borderTopColor: colors.bgSubtle },
  priceLabel: { fontSize: 10, color: colors.textTertiary, fontWeight: "700", textTransform: "uppercase" },
  price: { fontSize: 18, fontWeight: "800", color: colors.navy },
  origPrice: { fontSize: 12, color: colors.textTertiary, textDecorationLine: "line-through" },
  detailsBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.borderStrong },
  detailsBtnText: { fontSize: 12, fontWeight: "700", color: colors.navy },
  bookBtn: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primary, paddingHorizontal: 13, paddingVertical: 8, borderRadius: radius.sm },
  bookBtnText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },

  bundleCard: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 18, borderWidth: 1, borderColor: colors.border, gap: 10, ...shadow.sm },
  bundleTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  bundleName: { fontSize: 16, fontWeight: "800", color: colors.navy, flex: 1 },
  saveBadge: { backgroundColor: colors.accentSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  saveBadgeText: { fontSize: 10, fontWeight: "800", color: colors.accentDark },
  bundleDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  bundlePrice: { fontSize: 18, fontWeight: "800", color: colors.navy },

  twoColRow: { flexDirection: "row", gap: 24 },
  guideCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.bg, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  guideTitle: { fontSize: 14, fontWeight: "700", color: colors.navy },
  guideMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  reviewCard: { backgroundColor: colors.bg, padding: 16, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  reviewText: { fontSize: 13, color: colors.text, lineHeight: 20, fontStyle: "italic" },
  reviewAuthor: { fontSize: 12, fontWeight: "700", color: colors.navy, marginTop: 8 },

  linkText: { fontSize: 13, fontWeight: "700", color: colors.primary },
  footer: { backgroundColor: colors.navy, marginTop: spacing.xxl, paddingVertical: 36 },
  footerGrid: { flexDirection: "row", justifyContent: "space-between", gap: 32 },
  footerBrand: { fontSize: 18, fontWeight: "800", color: "#FFFFFF" },
  footerDesc: { fontSize: 13, color: "#CBD5E1", marginTop: 8, maxWidth: 420, lineHeight: 20 },
  footerLinks: { flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "center" },
  footerLink: { fontSize: 13, fontWeight: "600", color: "#E2E8F0" },
  footerBottom: { marginTop: 24, paddingTop: 18, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.12)", flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 12 },
  footerCopy: { fontSize: 12, color: "#94A3B8" },
});
