import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Share } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ArrowLeft, Share2, FileText } from "lucide-react-native";
import { api } from "../../src/api";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius, formatINR } from "../../src/theme";
import { safeBack } from "../../src/nav";
import type { InvoiceData } from "../../src/types";

export default function InvoiceScreen() {
  const router = useRouter();
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const [inv, setInv] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .invoice(String(orderId))
      .then(setInv)
      .catch((e: unknown) => Alert.alert("Error", toErrorMessage(e)))
      .finally(() => setLoading(false));
  }, [orderId]);

  const onShare = async () => {
    if (!inv) return;
    try {
      await Share.share({
        message: `Invoice ${inv.invoice_no} from ${inv.company.name}\nService: ${inv.items[0]?.description || ""}\nAmount: ${formatINR(inv.total)}\nPayment ID: ${inv.razorpay_payment_id || "—"}`,
      });
    } catch {}
  };

  if (loading || !inv) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="invoice-screen">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => safeBack(router, "/(tabs)/orders")} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Invoice</Text>
        <TouchableOpacity testID="share-invoice" onPress={onShare} style={styles.iconBtn}>
          <Share2 color={colors.text} size={20} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100 }}>
        <View style={styles.card}>
          <View style={styles.head}>
            <View>
              <Text style={styles.brand}>Wadhwani LegalPro</Text>
              <Text style={styles.brandSub}>{inv.company.name}</Text>
            </View>
            <View style={styles.invoiceBadge}>
              <FileText color={colors.accent} size={14} />
              <Text style={styles.invoiceBadgeText}>{inv.invoice_no}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.label}>FROM</Text>
              <Text style={styles.bold}>{inv.company.name}</Text>
              {inv.company.address ? <Text style={styles.text}>{inv.company.address}</Text> : null}
              {inv.company.gstin ? <Text style={styles.text}>GSTIN: {inv.company.gstin}</Text> : null}
              <Text style={styles.text}>{inv.company.email}</Text>
            </View>
            <View style={styles.col}>
              <Text style={styles.label}>BILL TO</Text>
              <Text style={styles.bold}>{inv.customer.name}</Text>
              <Text style={styles.text}>{inv.customer.email}</Text>
              {inv.customer.phone ? <Text style={styles.text}>{inv.customer.phone}</Text> : null}
            </View>
          </View>

          <View style={styles.row}>
            <View style={styles.col}>
              <Text style={styles.label}>ISSUED</Text>
              <Text style={styles.text}>
                {new Date(inv.issued_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
              </Text>
            </View>
            <View style={styles.col}>
              <Text style={styles.label}>STATUS</Text>
              <View style={styles.paidPill}><Text style={styles.paidText}>PAID</Text></View>
            </View>
          </View>

          <View style={styles.divider} />

          <Text style={styles.label}>ITEMS</Text>
          {inv.items.map((it, i) => (
            <View key={i} style={styles.item}>
              <Text style={styles.itemDesc}>{it.description}</Text>
              <Text style={styles.itemAmt}>{formatINR(it.amount)}</Text>
            </View>
          ))}

          <View style={styles.divider} />

          <Row k="Subtotal" v={formatINR(inv.subtotal)} />
          {inv.cgst > 0 ? <Row k="CGST" v={formatINR(inv.cgst)} /> : null}
          {inv.sgst > 0 ? <Row k="SGST" v={formatINR(inv.sgst)} /> : null}
          {inv.credits_applied ? <Row k="Wallet credits" v={`−${formatINR(inv.credits_applied)}`} highlight /> : null}
          <View style={styles.divider} />
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Paid</Text>
            <Text style={styles.totalVal}>{formatINR(inv.total)}</Text>
          </View>

          <View style={styles.payInfo}>
            <Text style={styles.label}>PAYMENT</Text>
            <Text style={styles.text}>Method: {inv.payment_method}</Text>
            {inv.razorpay_payment_id ? <Text style={styles.text}>Reference: {inv.razorpay_payment_id}</Text> : null}
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>This is a computer-generated invoice. No signature required.</Text>
            <Text style={styles.footerText}>
              For queries: {inv.company.email}
              {inv.company.phone ? ` · ${inv.company.phone}` : ""}
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ k, v, highlight }: { k: string; v: string; highlight?: boolean }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvK}>{k}</Text>
      <Text style={[styles.kvV, highlight && { color: colors.success }]}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, backgroundColor: colors.bg, borderBottomWidth: 1, borderColor: colors.border },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  card: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  brand: { fontSize: 22, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  brandSub: { fontSize: 11, color: colors.textSecondary, fontWeight: "600" },
  invoiceBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.accentSoft, borderRadius: radius.pill },
  invoiceBadgeText: { fontSize: 11, fontWeight: "800", color: colors.accentDark, letterSpacing: 0.5 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  row: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.sm },
  col: { flex: 1 },
  label: { fontSize: 10, fontWeight: "800", color: colors.textSecondary, letterSpacing: 0.6, marginBottom: 4 },
  bold: { fontSize: 14, fontWeight: "800", color: colors.text },
  text: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  paidPill: { alignSelf: "flex-start", backgroundColor: colors.successSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm },
  paidText: { fontSize: 11, fontWeight: "800", color: colors.success, letterSpacing: 0.4 },
  item: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8 },
  itemDesc: { fontSize: 14, color: colors.text, fontWeight: "600" },
  itemAmt: { fontSize: 14, color: colors.text, fontWeight: "700" },
  kv: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  kvK: { fontSize: 13, color: colors.textSecondary },
  kvV: { fontSize: 13, color: colors.text, fontWeight: "700" },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 4 },
  totalLabel: { fontSize: 16, fontWeight: "800", color: colors.text },
  totalVal: { fontSize: 22, fontWeight: "800", color: colors.text },
  payInfo: { marginTop: spacing.md, padding: spacing.sm, backgroundColor: colors.bgMuted, borderRadius: radius.md },
  footer: { marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: colors.border },
  footerText: { fontSize: 10, color: colors.textTertiary, textAlign: "center", marginTop: 2 },
});
