import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  RefreshControl, ActivityIndicator, Image, useWindowDimensions, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Search, ShieldCheck, ArrowRight, Bell, Star, Scale,
  Briefcase, BookOpen, Phone, CheckCircle2, BadgeCheck, Clock,
  Sparkles, FileCheck2, Globe2, CalendarCheck2, Building2, IndianRupee,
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

const ROTATING_SPECIALTIES = [
  { text: "Statutory Audit & Tax", bg: "#EFF6FF", border: "#BFDBFE", fg: "#1D4ED8" },
  { text: "Company Law & ROC", bg: "#EEF2FF", border: "#C7D2FE", fg: "#4338CA" },
  { text: "GST & Indirect Tax", bg: "#ECFDF5", border: "#A7F3D0", fg: "#047857" },
  { text: "Corporate Legal & IPR", bg: "#FFFBEB", border: "#FDE68A", fg: "#B45309" },
];

const WHY_CHOOSE = [
  {
    title: "Maker-Checker CA Review",
    desc: "Two-level verification before every GST, ITR, Audit, or ROC filing.",
    bg: "#EFF6FF",
    fg: "#2563EB",
    icon: "shield",
  },
  {
    title: "One Connected Practice Desk",
    desc: "Books, GST, TDS, ROC & notices stay aligned under one dedicated team.",
    bg: "#ECFDF5",
    fg: "#059669",
    icon: "file",
  },
  {
    title: "Kanpur HQ · Pan-India Digital",
    desc: "Onboard 100% digitally from any Indian city with real-time order tracking.",
    bg: "#EEF2FF",
    fg: "#4338CA",
    icon: "globe",
  },
  {
    title: "Transparent Fixed Fees",
    desc: "Upfront pricing and required document checklists before you place an order.",
    bg: "#FFFBEB",
    fg: "#D97706",
    icon: "rupee",
  },
] as const;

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
  const [rotIdx, setRotIdx] = useState(0);

  // Quick consultation callback form in hero
  const [leadName, setLeadName] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadService, setLeadService] = useState("GST / Income Tax");
  const [leadSending, setLeadSending] = useState(false);
  const [leadMsg, setLeadMsg] = useState("");

  useEffect(() => {
    const t = setInterval(() => setRotIdx((i) => (i + 1) % ROTATING_SPECIALTIES.length), 2600);
    return () => clearInterval(t);
  }, []);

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

  const submitQuickLead = async () => {
    if (!leadName.trim() || !leadPhone.trim()) {
      setLeadMsg("Please enter your name and phone number.");
      return;
    }
    setLeadSending(true);
    setLeadMsg("");
    try {
      await api.createConsultation({
        name: leadName.trim(),
        phone: leadPhone.trim(),
        service_interest: leadService,
        message: "Requested quick callback from Wadhwani LegalPro homepage",
      });
      setLeadName("");
      setLeadPhone("");
      setLeadMsg("Callback scheduled. Our CA desk will reach out shortly.");
    } catch {
      setLeadMsg("Could not submit right now. Please try again.");
    } finally {
      setLeadSending(false);
    }
  };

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

  const rot = ROTATING_SPECIALTIES[rotIdx];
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
            Wadhwani LegalPro · Chartered Accountants, Tax, Audit &amp; Corporate Legal Advisors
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
              <Scale color="#FFFFFF" size={19} strokeWidth={2.2} />
            </View>
            <View>
              <Text style={styles.brandName}>Wadhwani LegalPro</Text>
              <Text style={styles.brandSub}>CA, Tax &amp; Corporate Compliance</Text>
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
        {/* Bright Airy Hero Section (Wadhwani Associates Style) */}
        <View style={styles.heroShell}>
          <View style={[styles.container, isDesktop ? styles.heroGrid : styles.heroStack, { paddingHorizontal: containerPad }]}>
            {/* Left Hero Content */}
            <View style={{ flex: 1.08 }}>
              <View style={styles.heroTopPill}>
                <Sparkles color={colors.amber} size={14} />
                <Text style={styles.heroTopPillText}>Wadhwani LegalPro</Text>
                <Text style={{ color: "#CBD5E1" }}>·</Text>
                <Text style={[styles.heroTopPillText, { color: colors.accentDark }]}>Kanpur HQ · Pan-India</Text>
              </View>

              <Text style={[styles.heroTitle, isDesktop && { fontSize: 44, lineHeight: 52 }]}>
                Chartered Accountants &amp; Legal Advisory for
              </Text>

              <View style={[styles.rotPill, { backgroundColor: rot.bg, borderColor: rot.border }]}>
                <Building2 color={rot.fg} size={22} />
                <Text style={[styles.rotText, { color: rot.fg }]}>{rot.text}</Text>
              </View>

              <Text style={styles.heroDesc}>
                End-to-end CA filings, GST, Income Tax, Statutory Audits, ROC &amp; Legal compliance — 100% digital across India with transparent fixed pricing.
              </Text>

              {/* Feature Pills */}
              <View style={styles.featurePills}>
                <View style={[styles.fPill, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}>
                  <BadgeCheck color="#2563EB" size={14} />
                  <Text style={[styles.fPillText, { color: "#1E40AF" }]}>Maker-Checker CA Review</Text>
                </View>
                <View style={[styles.fPill, { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" }]}>
                  <CheckCircle2 color="#059669" size={14} />
                  <Text style={[styles.fPillText, { color: "#065F46" }]}>Dedicated Coordinator</Text>
                </View>
                <View style={[styles.fPill, { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" }]}>
                  <Star color="#F59E0B" fill="#F59E0B" size={14} />
                  <Text style={[styles.fPillText, { color: "#92400E" }]}>4.9 ★ Client Rated</Text>
                </View>
              </View>

              {/* Primary & Secondary CTAs */}
              <View style={styles.heroCtaRow}>
                <TouchableOpacity
                  style={styles.heroPrimaryBtn}
                  onPress={() => router.push("/consultation")}
                >
                  <CalendarCheck2 color="#FDE68A" size={17} />
                  <Text style={styles.heroPrimaryText}>Book a Free Consultation</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.heroSecondaryBtn}
                  onPress={() => router.push("/(tabs)/services")}
                >
                  <Text style={styles.heroSecondaryText}>Explore CA Services</Text>
                  <ArrowRight color={colors.brand} size={16} />
                </TouchableOpacity>
              </View>

              {/* 3 Visual Stat Cards */}
              <View style={styles.statsRow}>
                <View style={[styles.statCard, { borderColor: "#FDE68A" }]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Star color="#F59E0B" fill="#F59E0B" size={15} />
                    <Text style={styles.statVal}>4.9 / 5</Text>
                  </View>
                  <Text style={styles.statSub}>12,473+ verified ratings</Text>
                </View>
                <View style={[styles.statCard, { borderColor: "#BFDBFE" }]}>
                  <Text style={[styles.statVal, { color: "#1D4ED8" }]}>{Math.max(services.length, 25)}+ Services</Text>
                  <Text style={styles.statSub}>Fixed-fee CA &amp; Legal</Text>
                </View>
                <View style={[styles.statCard, { borderColor: "#A7F3D0" }]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Phone color="#047857" size={14} />
                    <Text style={[styles.statVal, { color: "#047857" }]}>Call Desk</Text>
                  </View>
                  <Text style={styles.statSub}>+91 96968 93625</Text>
                </View>
              </View>
            </View>

            {/* Right Hero Quick Callback Card */}
            <View style={[styles.heroLeadCard, isDesktop && { width: 420 }]}>
              <View style={styles.leadCardBadge}>
                <BadgeCheck color="#FFFFFF" size={15} />
                <Text style={styles.leadCardBadgeText}>INSTANT CA CALLBACK</Text>
              </View>
              <Text style={styles.leadCardTitle}>Talk to a Chartered Accountant</Text>
              <Text style={styles.leadCardSub}>
                Share your requirement and get a clear fee estimate &amp; document checklist.
              </Text>

              <View style={{ gap: 10, marginTop: 14 }}>
                <TextInput
                  style={styles.leadInput}
                  placeholder="Your Full Name"
                  placeholderTextColor={colors.textTertiary}
                  value={leadName}
                  onChangeText={setLeadName}
                />
                <TextInput
                  style={styles.leadInput}
                  placeholder="10-Digit Mobile Number"
                  placeholderTextColor={colors.textTertiary}
                  keyboardType="phone-pad"
                  value={leadPhone}
                  onChangeText={setLeadPhone}
                />
                <View style={styles.leadTopicRow}>
                  {["GST / Income Tax", "Company / ROC", "Trademark / Legal"].map((topic) => (
                    <TouchableOpacity
                      key={topic}
                      style={[styles.topicChip, leadService === topic && styles.topicChipActive]}
                      onPress={() => setLeadService(topic)}
                    >
                      <Text style={[styles.topicChipText, leadService === topic && styles.topicChipTextActive]}>
                        {topic}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {leadMsg ? <Text style={styles.leadMsgText}>{leadMsg}</Text> : null}

                <TouchableOpacity
                  disabled={leadSending}
                  style={styles.leadSubmitBtn}
                  onPress={submitQuickLead}
                >
                  {leadSending ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <>
                      <Text style={styles.leadSubmitText}>Request Free Callback</Text>
                      <ArrowRight color="#FFFFFF" size={16} />
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>

        {/* Logged-in Client Recent Orders Strip */}
        {user && (
          <View style={[styles.container, { paddingHorizontal: containerPad, marginTop: spacing.lg }]}>
            <View style={styles.trackerBanner}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.trackerEyebrow}>CLIENT PORTAL · {user.name.toUpperCase()}</Text>
                  <Text style={styles.trackerHeading}>
                    {recentOrders.length > 0 ? "Track Your Active & Past Orders" : "Welcome to Your Client Portal"}
                  </Text>
                </View>
                <TouchableOpacity style={styles.viewAllPill} onPress={() => router.push("/(tabs)/orders")}>
                  <Text style={styles.viewAllPillText}>All Orders →</Text>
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
                        <Text style={styles.orderMiniLink}>Track &amp; Docs →</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <Text style={styles.emptyTrackerText}>
                  Choose any service below to place an order, upload documents, and track filing progress.
                </Text>
              )}
            </View>
          </View>
        )}

        {/* Why Choose Wadhwani LegalPro Strip */}
        <View style={[styles.container, { paddingHorizontal: containerPad, marginTop: spacing.xl }]}>
          <View style={styles.whyGrid}>
            {WHY_CHOOSE.map((w) => (
              <View key={w.title} style={[styles.whyCard, isDesktop && { width: "23.8%" }, isTablet && { width: "48.5%" }]}>
                <View style={[styles.whyIcon, { backgroundColor: w.bg }]}>
                  {w.icon === "shield" && <ShieldCheck color={w.fg} size={20} />}
                  {w.icon === "file" && <FileCheck2 color={w.fg} size={20} />}
                  {w.icon === "globe" && <Globe2 color={w.fg} size={20} />}
                  {w.icon === "rupee" && <IndianRupee color={w.fg} size={20} />}
                </View>
                <Text style={styles.whyTitle}>{w.title}</Text>
                <Text style={styles.whyDesc}>{w.desc}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Service Catalog Section */}
        <View style={[styles.container, { paddingHorizontal: containerPad, marginTop: spacing.xl }]}>
          <View style={[styles.catalogHeader, isDesktop && styles.rowBetween]}>
            <View>
              <Text style={styles.sectionEyebrow}>FIXED-FEE SERVICE CATALOG</Text>
              <Text style={styles.sectionTitle}>Transparent Legal, Tax &amp; ROC Solutions</Text>
              <Text style={styles.sectionSub}>
                Browse all services and pricing publicly. Sign in when you are ready to place an order.
              </Text>
            </View>
            <View style={[styles.searchBox, isDesktop && { width: 340 }]}>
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
                      <Text style={styles.priceLabel}>Professional Fee</Text>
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
                        <Text style={styles.bookBtnText}>{user ? "Order" : "Sign in to Order"}</Text>
                        <ArrowRight color="#FFFFFF" size={14} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Annual Compliance Bundles */}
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
                  <Text style={styles.sectionTitle}>Legal &amp; Tax Guides</Text>
                  <TouchableOpacity onPress={() => router.push("/knowledge")}>
                    <Text style={styles.linkText}>All Guides →</Text>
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
                        <Text style={styles.guideMeta}>{String(a.category || "Compliance")} · {String(a.read_time || "4 min read")}</Text>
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
                  Chartered Accountants, Company Secretaries &amp; Legal Advisors delivering transparent business compliance across India.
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
              <Text style={styles.footerCopy}>support@wadhwaniassociates.in</Text>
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
  container: { width: "100%", maxWidth: 1260, alignSelf: "center" },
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
  logoBadge: { width: 40, height: 40, borderRadius: 11, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center" },
  brandName: { fontSize: 17, fontWeight: "800", color: colors.navy, letterSpacing: -0.3 },
  brandSub: { fontSize: 11, color: colors.textSecondary, fontWeight: "500" },
  navLinks: { flexDirection: "row", alignItems: "center", gap: 24 },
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
  primarySmBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radius.sm, backgroundColor: colors.brand },
  primarySmBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },

  // Bright Wadhwani Associates Hero Shell
  heroShell: {
    backgroundColor: "#F0F7FF",
    borderBottomWidth: 1,
    borderBottomColor: "#DBEAFE",
    paddingVertical: 44,
    ...(Platform.OS === "web"
      ? { backgroundImage: "linear-gradient(135deg, #EFF6FF 0%, #FFFFFF 55%, #ECFDF5 100%)" }
      : {}),
  },
  heroGrid: { flexDirection: "row", alignItems: "center", gap: 40 },
  heroStack: { gap: 24 },
  heroTopPill: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#BFDBFE", paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, marginBottom: 16, ...shadow.sm },
  heroTopPillText: { fontSize: 12, fontWeight: "700", color: "#1D4ED8" },
  heroTitle: { fontSize: 30, lineHeight: 38, fontWeight: "800", color: "#0F172A", letterSpacing: -0.6 },
  rotPill: { flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "flex-start", borderWidth: 1, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 16, marginTop: 12, ...shadow.sm },
  rotText: { fontSize: 22, fontWeight: "800", letterSpacing: -0.3 },
  heroDesc: { fontSize: 15, lineHeight: 24, color: "#475569", marginTop: 16, maxWidth: 580, fontWeight: "500" },

  featurePills: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 18 },
  fPill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1 },
  fPillText: { fontSize: 12, fontWeight: "700" },

  heroCtaRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 24 },
  heroPrimaryBtn: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.brand, paddingHorizontal: 22, paddingVertical: 14, borderRadius: radius.pill, ...shadow.md },
  heroPrimaryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  heroSecondaryBtn: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, paddingVertical: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: "#BFDBFE", backgroundColor: "#FFFFFF", ...shadow.sm },
  heroSecondaryText: { color: "#0F172A", fontSize: 14, fontWeight: "800" },

  statsRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 26 },
  statCard: { flex: 1, minWidth: 140, backgroundColor: "#FFFFFF", borderRadius: 16, padding: 14, borderWidth: 1, ...shadow.sm },
  statVal: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  statSub: { fontSize: 11, color: "#64748B", fontWeight: "600", marginTop: 3 },

  heroLeadCard: { backgroundColor: "#FFFFFF", borderRadius: 22, padding: 24, borderWidth: 1, borderColor: "#DBEAFE", ...shadow.lg },
  leadCardBadge: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: colors.brand, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, marginBottom: 10 },
  leadCardBadgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800", letterSpacing: 0.7 },
  leadCardTitle: { fontSize: 20, fontWeight: "800", color: colors.navy },
  leadCardSub: { fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 19 },
  leadInput: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 12, height: 42, fontSize: 14, color: colors.text },
  leadTopicRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  topicChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border },
  topicChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  topicChipText: { fontSize: 11, fontWeight: "700", color: colors.textSecondary },
  topicChipTextActive: { color: "#FFFFFF" },
  leadMsgText: { fontSize: 12, fontWeight: "700", color: colors.accentDark },
  leadSubmitBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.navy, borderRadius: radius.sm, height: 46, marginTop: 4 },
  leadSubmitText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },

  trackerBanner: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 20, borderWidth: 1, borderColor: "#BFDBFE", ...shadow.sm },
  trackerEyebrow: { fontSize: 11, fontWeight: "800", color: colors.accent, letterSpacing: 0.8 },
  trackerHeading: { fontSize: 18, fontWeight: "800", color: colors.navy, marginTop: 2 },
  viewAllPill: { backgroundColor: colors.brandSoft, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  viewAllPillText: { fontSize: 12, fontWeight: "800", color: colors.brand },
  orderStripGrid: { gap: 12, marginTop: 14 },
  orderMiniCard: { backgroundColor: colors.bgMuted, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 6 },
  orderMiniNum: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  statusChip: { backgroundColor: colors.brandSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  statusChipText: { color: colors.primary, fontSize: 11, fontWeight: "700" },
  orderMiniName: { fontSize: 15, fontWeight: "700", color: colors.navy },
  orderMiniPrice: { fontSize: 14, fontWeight: "800", color: colors.text },
  orderMiniLink: { fontSize: 12, fontWeight: "700", color: colors.primary },
  emptyTrackerText: { fontSize: 13, color: colors.textSecondary, marginTop: 8 },

  whyGrid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  whyCard: { width: "100%", backgroundColor: colors.bg, borderRadius: radius.lg, padding: 18, borderWidth: 1, borderColor: colors.border, gap: 8, ...shadow.sm },
  whyIcon: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  whyTitle: { fontSize: 15, fontWeight: "800", color: colors.navy },
  whyDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },

  catalogHeader: { gap: 14 },
  sectionEyebrow: { fontSize: 11, fontWeight: "800", color: colors.brand, letterSpacing: 0.9 },
  sectionTitle: { fontSize: 24, fontWeight: "800", color: colors.navy, marginTop: 2, letterSpacing: -0.4 },
  sectionSub: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 12, height: 44 },
  searchInput: { flex: 1, fontSize: 14, color: colors.text },
  catRow: { gap: 8, paddingVertical: 16 },
  catChip: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border },
  catChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  catChipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  catChipTextActive: { color: "#FFFFFF" },

  catalogGrid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  serviceCard: { backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden", ...shadow.sm },
  serviceImg: { width: "100%", height: 150, backgroundColor: colors.bgSubtle },
  serviceImgPlaceholder: { width: "100%", height: 108, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  serviceBody: { padding: 16, gap: 8, flex: 1, justifyContent: "space-between" },
  serviceCat: { fontSize: 11, fontWeight: "800", color: colors.brand, textTransform: "uppercase" },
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
  bookBtn: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.brand, paddingHorizontal: 13, paddingVertical: 8, borderRadius: radius.sm },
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

  linkText: { fontSize: 13, fontWeight: "700", color: colors.brand },
  footer: { backgroundColor: colors.navy, marginTop: spacing.xxl, paddingVertical: 36 },
  footerGrid: { flexDirection: "row", justifyContent: "space-between", gap: 32 },
  footerBrand: { fontSize: 18, fontWeight: "800", color: "#FFFFFF" },
  footerDesc: { fontSize: 13, color: "#CBD5E1", marginTop: 8, maxWidth: 420, lineHeight: 20 },
  footerLinks: { flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "center" },
  footerLink: { fontSize: 13, fontWeight: "600", color: "#E2E8F0" },
  footerBottom: { marginTop: 24, paddingTop: 18, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.12)", flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 12 },
  footerCopy: { fontSize: 12, color: "#94A3B8" },
});
