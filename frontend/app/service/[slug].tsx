import React, { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Check, FileText, Clock, ChevronDown, ChevronUp, ShieldCheck } from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { colors, spacing, radius, formatINR } from "../../src/theme";

export default function ServiceDetailScreen() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { user } = useAuth();
  const [service, setService] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  useEffect(() => {
    api.service(String(slug))
      .then(setService)
      .catch((e) => Alert.alert("Error", e.message))
      .finally(() => setLoading(false));
  }, [slug]);

  const onBook = async () => {
    if (!user) { router.push("/(auth)/login"); return; }
    setBooking(true);
    try {
      const order: any = await api.createOrder({ service_id: service.id });
      router.replace(`/upload/${order.id}`);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setBooking(false);
    }
  };

  if (loading || !service) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="service-detail">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.topTitle} numberOfLines={1}>{service.category}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={styles.hero}>
          <Text style={styles.category}>{service.category.toUpperCase()}</Text>
          <Text style={styles.name}>{service.name}</Text>
          <Text style={styles.desc}>{service.description}</Text>

          <View style={styles.priceBlock}>
            <Text style={styles.price}>{formatINR(service.price)}</Text>
            <Text style={styles.priceStrike}>{formatINR(service.original_price)}</Text>
            <View style={styles.discount}>
              <Text style={styles.discountText}>
                {Math.round(((service.original_price - service.price) / service.original_price) * 100)}% OFF
              </Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Clock color={colors.textSecondary} size={14} />
              <Text style={styles.metaText}>{service.timeline}</Text>
            </View>
            <View style={styles.metaItem}>
              <ShieldCheck color={colors.accent} size={14} />
              <Text style={styles.metaText}>100% Secure</Text>
            </View>
          </View>
        </View>

        <Section title="What's included">
          {service.inclusions.map((i: string, idx: number) => (
            <View key={idx} style={styles.bullet}>
              <View style={styles.checkCircle}><Check color={colors.accent} size={12} strokeWidth={3} /></View>
              <Text style={styles.bulletText}>{i}</Text>
            </View>
          ))}
        </Section>

        <Section title="Documents required">
          {service.documents_required.map((d: string, idx: number) => (
            <View key={idx} style={styles.bullet}>
              <View style={styles.docCircle}><FileText color={colors.info} size={12} /></View>
              <Text style={styles.bulletText}>{d}</Text>
            </View>
          ))}
        </Section>

        <Section title="FAQs">
          {service.faqs.map((f: any, idx: number) => (
            <TouchableOpacity key={idx} style={styles.faq} onPress={() => setOpenFaq(openFaq === idx ? null : idx)}>
              <View style={styles.faqHead}>
                <Text style={styles.faqQ}>{f.q}</Text>
                {openFaq === idx ? <ChevronUp color={colors.textSecondary} size={18} /> : <ChevronDown color={colors.textSecondary} size={18} />}
              </View>
              {openFaq === idx ? <Text style={styles.faqA}>{f.a}</Text> : null}
            </TouchableOpacity>
          ))}
        </Section>
      </ScrollView>

      <View style={styles.footer}>
        <View>
          <Text style={styles.footerPriceLabel}>Total</Text>
          <Text style={styles.footerPrice}>{formatINR(service.price)}</Text>
        </View>
        <TouchableOpacity
          testID="book-now-button"
          style={[styles.bookBtn, booking && { opacity: 0.6 }]}
          onPress={onBook}
          disabled={booking}
        >
          {booking ? <ActivityIndicator color="#fff" /> : <Text style={styles.bookBtnText}>Book now</Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function Section({ title, children }: any) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View>{children}</View>
    </View>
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
  topTitle: { fontSize: 14, fontWeight: "700", color: colors.text, flex: 1, textAlign: "center" },
  hero: { padding: spacing.lg },
  category: { fontSize: 11, color: colors.accent, fontWeight: "800", letterSpacing: 0.6 },
  name: { fontSize: 26, fontWeight: "800", color: colors.text, marginTop: 6, letterSpacing: -0.5 },
  desc: { fontSize: 14, color: colors.textSecondary, marginTop: spacing.sm, lineHeight: 20 },
  priceBlock: { flexDirection: "row", alignItems: "center", marginTop: spacing.md, gap: spacing.sm },
  price: { fontSize: 28, fontWeight: "800", color: colors.text },
  priceStrike: { fontSize: 15, color: colors.textTertiary, textDecorationLine: "line-through" },
  discount: { backgroundColor: colors.accentSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm },
  discountText: { fontSize: 11, fontWeight: "800", color: colors.accentDark },
  metaRow: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
  section: {
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    borderTopWidth: 1, borderColor: colors.border,
  },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: colors.text, marginBottom: spacing.md, letterSpacing: -0.3 },
  bullet: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, marginBottom: spacing.sm },
  checkCircle: {
    width: 20, height: 20, borderRadius: 10, backgroundColor: colors.accentSoft,
    alignItems: "center", justifyContent: "center", marginTop: 2,
  },
  docCircle: {
    width: 20, height: 20, borderRadius: 10, backgroundColor: colors.infoSoft,
    alignItems: "center", justifyContent: "center", marginTop: 2,
  },
  bulletText: { fontSize: 14, color: colors.text, flex: 1, lineHeight: 20 },
  faq: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderColor: colors.border },
  faqHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  faqQ: { fontSize: 14, fontWeight: "700", color: colors.text, flex: 1, paddingRight: spacing.sm },
  faqA: { fontSize: 13, color: colors.textSecondary, marginTop: 6, lineHeight: 19 },
  footer: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    padding: spacing.md, backgroundColor: colors.bg,
    borderTopWidth: 1, borderColor: colors.border, gap: spacing.md,
  },
  footerPriceLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: "700" },
  footerPrice: { fontSize: 22, fontWeight: "800", color: colors.text },
  bookBtn: {
    flex: 1, height: 54, borderRadius: radius.md, backgroundColor: colors.accent,
    alignItems: "center", justifyContent: "center",
  },
  bookBtnText: { color: "#fff", fontWeight: "800", fontSize: 16 },
});
