import React, { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert, TextInput, Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Check, FileText, Clock, ChevronDown, ChevronUp, ShieldCheck } from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { colors, spacing, radius, shadow, formatINR } from "../../src/theme";
import { safeBack } from "../../src/nav";

export default function ServiceDetailScreen() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { user } = useAuth();
  const [service, setService] = useState<any>(null);
  const [notes, setNotes] = useState("");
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
      const order: any = await api.createOrder({
        service_id: service.id,
        notes: notes.trim() || undefined,
      });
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

  const pctOff = service.original_price > service.price
    ? Math.round(((service.original_price - service.price) / service.original_price) * 100)
    : 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="service-detail">
      <View style={styles.topBarWrap}>
        <View style={styles.topBar}>
          <TouchableOpacity testID="back-button" onPress={() => safeBack(router, "/(tabs)/services")} style={styles.iconBtn}>
            <ArrowLeft color={colors.text} size={20} />
          </TouchableOpacity>
          <Text style={styles.topTitle} numberOfLines={1}>{service.category}</Text>
          <View style={{ width: 40 }} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {service.image_url ? (
          <Image source={{ uri: service.image_url }} style={styles.coverImage} resizeMode="cover" />
        ) : null}

        <View style={styles.heroCard}>
          <Text style={styles.category}>{service.category.toUpperCase()}</Text>
          <Text style={styles.name}>{service.name}</Text>
          <Text style={styles.desc}>{service.description}</Text>

          <View style={styles.priceBlock}>
            <Text style={styles.price}>{formatINR(service.price)}</Text>
            {service.original_price > service.price ? (
              <Text style={styles.priceStrike}>{formatINR(service.original_price)}</Text>
            ) : null}
            {pctOff > 0 ? (
              <View style={styles.discount}>
                <Text style={styles.discountText}>{pctOff}% OFF</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Clock color={colors.textSecondary} size={14} />
              <Text style={styles.metaText}>{service.timeline}</Text>
            </View>
            <View style={styles.metaItem}>
              <ShieldCheck color={colors.accent} size={14} />
              <Text style={styles.metaText}>CA-Verified Workflow</Text>
            </View>
          </View>
        </View>

        <Section title="What's Included">
          {service.inclusions.map((i: string, idx: number) => (
            <View key={idx} style={styles.bullet}>
              <View style={styles.checkCircle}><Check color={colors.accent} size={12} strokeWidth={3} /></View>
              <Text style={styles.bulletText}>{i}</Text>
            </View>
          ))}
        </Section>

        <Section title="Documents Required">
          {service.documents_required.map((d: string, idx: number) => (
            <View key={idx} style={styles.bullet}>
              <View style={styles.docCircle}><FileText color={colors.info} size={12} /></View>
              <Text style={styles.bulletText}>{d}</Text>
            </View>
          ))}
        </Section>

        <Section title="Order Notes (Optional)">
          <TextInput
            testID="order-notes-input"
            style={styles.notesInput}
            value={notes}
            onChangeText={setNotes}
            placeholder="Add any specific instructions, GSTIN/PAN details, or questions for our CA..."
            placeholderTextColor={colors.textTertiary}
            multiline
          />
        </Section>

        {service.faqs?.length ? (
          <Section title="Frequently Asked Questions">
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
        ) : null}
      </ScrollView>

      <View style={styles.footerWrap}>
        <View style={styles.footer}>
          <View>
            <Text style={styles.footerPriceLabel}>Total Fee</Text>
            <Text style={styles.footerPrice}>{formatINR(service.price)}</Text>
          </View>
          <TouchableOpacity
            testID="book-now-button"
            style={[styles.bookBtn, booking && { opacity: 0.6 }]}
            onPress={onBook}
            disabled={booking}
          >
            {booking ? <ActivityIndicator color="#fff" /> : <Text style={styles.bookBtnText}>Proceed to Documents</Text>}
          </TouchableOpacity>
        </View>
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
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBarWrap: { backgroundColor: colors.bg, borderBottomWidth: 1, borderColor: colors.border },
  topBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    maxWidth: 880, width: "100%", alignSelf: "center",
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 15, fontWeight: "700", color: colors.text, flex: 1, textAlign: "center" },
  scrollContent: {
    padding: spacing.lg, paddingBottom: 120, gap: spacing.md,
    maxWidth: 880, width: "100%", alignSelf: "center",
  },
  coverImage: { width: "100%", height: 220, borderRadius: radius.xl, backgroundColor: colors.bgSubtle },
  heroCard: {
    backgroundColor: colors.bg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border,
    padding: spacing.lg, ...shadow.sm,
  },
  category: { fontSize: 11, color: colors.accent, fontWeight: "800", letterSpacing: 0.6 },
  name: { fontSize: 26, fontWeight: "800", color: colors.text, marginTop: 6, letterSpacing: -0.5 },
  desc: { fontSize: 14, color: colors.textSecondary, marginTop: spacing.sm, lineHeight: 21 },
  priceBlock: { flexDirection: "row", alignItems: "center", marginTop: spacing.md, gap: spacing.sm },
  price: { fontSize: 28, fontWeight: "800", color: colors.text },
  priceStrike: { fontSize: 15, color: colors.textTertiary, textDecorationLine: "line-through" },
  discount: { backgroundColor: colors.accentSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm },
  discountText: { fontSize: 11, fontWeight: "800", color: colors.accentDark },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderColor: colors.border },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
  section: {
    backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.lg, ...shadow.sm,
  },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: colors.text, marginBottom: spacing.md },
  bullet: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  checkCircle: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
  docCircle: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.infoSoft, alignItems: "center", justifyContent: "center" },
  bulletText: { fontSize: 14, color: colors.text, flex: 1 },
  notesInput: {
    borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md,
    backgroundColor: colors.bgMuted, padding: 12, minHeight: 88, fontSize: 14, color: colors.text,
    textAlignVertical: "top",
  },
  faq: { paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border },
  faqHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  faqQ: { fontSize: 14, fontWeight: "700", color: colors.text, flex: 1 },
  faqA: { fontSize: 13, color: colors.textSecondary, marginTop: 8, lineHeight: 19 },
  footerWrap: {
    position: "absolute", left: 0, right: 0, bottom: 0,
    backgroundColor: colors.bg, borderTopWidth: 1, borderColor: colors.border, ...shadow.md,
  },
  footer: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    maxWidth: 880, width: "100%", alignSelf: "center",
  },
  footerPriceLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: "600" },
  footerPrice: { fontSize: 22, fontWeight: "800", color: colors.text },
  bookBtn: {
    backgroundColor: colors.primary, paddingHorizontal: 24, paddingVertical: 14, borderRadius: radius.md,
  },
  bookBtnText: { color: "#fff", fontSize: 14, fontWeight: "700" },
});
