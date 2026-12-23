import React, { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  ActivityIndicator, Alert, Switch, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ArrowLeft, Lock, CheckCircle2, CreditCard, Wallet, ExternalLink } from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius, formatINR } from "../../src/theme";
import { safeBack } from "../../src/nav";
import type { Order, PaymentOrder } from "../../src/types";

const BACKEND_URL =
  process.env.EXPO_PUBLIC_BACKEND_URL ||
  "https://zolvit-api.divyansh-shukla.workers.dev";

export default function CheckoutScreen() {
  const router = useRouter();
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { user, refreshUser } = useAuth();
  const [order, setOrder] = useState<Order>({} as Order);
  const [rzp, setRzp] = useState<PaymentOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [success, setSuccess] = useState(false);
  const [useCredits, setUseCredits] = useState(false);

  const walletBalance = user?.wallet_balance || 0;

  const fetchOrder = async () => {
    try {
      const o = await api.getOrder(String(orderId));
      setOrder(o);
      if (o.payment_status === "paid") {
        setSuccess(true);
      } else if (!rzp) {
        const r = await api.createPayment(o.id);
        setRzp(r);
      }
    } catch (e: unknown) {
      Alert.alert("Error", toErrorMessage(e));
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchOrder(); }, [orderId]);

  const creditsToApply = useCredits ? Math.min(walletBalance, order?.amount || 0) : 0;
  const finalAmount = (order?.amount || 0) - creditsToApply;

  const onPay = async () => {
    if (!order || paying) return;
    setPaying(true);
    try {
      let payOrderId = String(orderId);

      // Apply credits if toggled
      if (creditsToApply > 0) {
        const newOrder = await api.createOrder({
          service_id: order.service_slug, apply_credits: true,
          documents: order.documents || [],
        });
        if (newOrder.payment_status === "paid" && newOrder.amount === 0) {
          await refreshUser();
          setOrder(newOrder);
          setSuccess(true);
          setPaying(false);
          return;
        }
        payOrderId = newOrder.id;
        setOrder(newOrder);
        // Recreate payment for the new order
        await api.createPayment(payOrderId);
      }

      // Fetch one-time checkout token
      const t = await api.paymentCheckoutToken(payOrderId);
      const checkoutUrl = `${BACKEND_URL}/api/payments/checkout/${payOrderId}?t=${encodeURIComponent(t.token)}`;

      // Open Razorpay-hosted checkout in browser
      if (Platform.OS === "web") {
        const popup = window.open(checkoutUrl, "_blank", "width=420,height=720");
        // Poll order status every 3s
        const poll = setInterval(async () => {
          try {
            const o = await api.getOrder(payOrderId);
            if (o.payment_status === "paid") {
              clearInterval(poll);
              try { popup?.close?.(); } catch {}
              await refreshUser();
              setOrder(o);
              setSuccess(true);
              setPaying(false);
            }
          } catch {}
        }, 3000);
        // Stop polling after 5 mins
        setTimeout(() => clearInterval(poll), 5 * 60 * 1000);
      } else {
        await WebBrowser.openBrowserAsync(checkoutUrl);
        // On close, refresh order
        const o = await api.getOrder(payOrderId);
        if (o.payment_status === "paid") {
          await refreshUser();
          setOrder(o);
          setSuccess(true);
        } else {
          Alert.alert("Payment not completed", "You can retry from the order screen.");
        }
        setPaying(false);
      }
    } catch (e: unknown) {
      Alert.alert("Payment error", toErrorMessage(e));
      setPaying(false);
    }
  };

  if (loading) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  if (success && !order) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  if (success) {
    const creditsUsed = order?.credits_used ?? 0;
    const displayOrderId = order?.id || String(orderId);
    return (
      <SafeAreaView style={styles.safe} testID="payment-success">
        <View style={styles.successWrap}>
          <View style={styles.successIcon}>
            <CheckCircle2 color={colors.accent} size={64} strokeWidth={2} />
          </View>
          <Text style={styles.successTitle}>Payment Successful 🎉</Text>
          <Text style={styles.successDesc}>
            Your order for <Text style={{ fontWeight: "800", color: colors.text }}>{order?.service_name}</Text> has been confirmed.
          </Text>

          <View style={styles.receipt}>
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Amount paid</Text>
              <Text style={styles.receiptValue}>{formatINR(order?.amount || 0)}</Text>
            </View>
            {creditsUsed > 0 ? (
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Credits used</Text>
                <Text style={[styles.receiptValue, { color: colors.success }]}>−{formatINR(order.credits_used)}</Text>
              </View>
            ) : null}
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Order ID</Text>
              <Text style={styles.receiptValue}>#{displayOrderId.slice(0, 8).toUpperCase()}</Text>
            </View>
            {order?.razorpay_payment_id ? (
              <View style={styles.receiptRow}>
                <Text style={styles.receiptLabel}>Payment ID</Text>
                <Text style={[styles.receiptValue, { fontSize: 11 }]}>{order.razorpay_payment_id}</Text>
              </View>
            ) : null}
          </View>

          <TouchableOpacity testID="view-order-btn" style={styles.primaryBtn} onPress={() => router.replace(`/order/${order?.id || orderId}`)}>
            <Text style={styles.primaryBtnText}>Track Order</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="back-home-btn" style={styles.secondaryBtn} onPress={() => router.replace("/(tabs)/home")}>
            <Text style={styles.secondaryBtnText}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const isLive = rzp?.live;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="checkout-screen">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => safeBack(router, "/(tabs)/orders")} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Checkout</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        <Text style={styles.h1}>Order Summary</Text>

        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.sumLabel}>Service</Text>
            <Text style={styles.sumValueBold}>{order?.service_name}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.sumLabel}>Order ID</Text>
            <Text style={styles.sumValue}>#{String(orderId).slice(0, 8).toUpperCase()}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.summaryRow}>
            <Text style={styles.sumLabel}>Service fee</Text>
            <Text style={styles.sumValue}>{formatINR(order?.amount || 0)}</Text>
          </View>
          {creditsToApply > 0 ? (
            <View style={styles.summaryRow}>
              <Text style={[styles.sumLabel, { color: colors.success }]}>Wallet credits</Text>
              <Text style={[styles.sumValue, { color: colors.success }]}>−{formatINR(creditsToApply)}</Text>
            </View>
          ) : null}
          <View style={styles.divider} />
          <View style={styles.summaryRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{formatINR(finalAmount)}</Text>
          </View>
        </View>

        {walletBalance > 0 ? (
          <View style={styles.walletRow} testID="wallet-credits-row">
            <View style={styles.walletIcon}><Wallet color={colors.accent} size={18} /></View>
            <View style={{ flex: 1, marginLeft: spacing.sm }}>
              <Text style={styles.walletTitle}>Use wallet credits</Text>
              <Text style={styles.walletDesc}>You have {formatINR(walletBalance)} available</Text>
            </View>
            <Switch
              testID="apply-credits-switch"
              value={useCredits}
              onValueChange={setUseCredits}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor="#fff"
            />
          </View>
        ) : null}

        <View style={styles.payMethod}>
          <CreditCard color={colors.accent} size={20} />
          <View style={{ flex: 1, marginLeft: spacing.sm }}>
            <Text style={styles.payMethodTitle}>Pay via Razorpay</Text>
            <Text style={styles.payMethodDesc}>UPI · Cards · Netbanking · Wallets</Text>
          </View>
          <View style={[styles.mockBadge, isLive ? styles.liveBadge : null]}>
            <Text style={[styles.mockBadgeText, isLive ? { color: colors.success } : null]}>
              {isLive ? "TEST KEY · LIVE" : "MOCK MODE"}
            </Text>
          </View>
        </View>

        <View style={styles.trustRow}>
          <Lock color={colors.textSecondary} size={12} />
          <Text style={styles.trustText}>256-bit SSL · Razorpay Test Mode · Use card 4111 1111 1111 1111 to pay</Text>
        </View>

        <TouchableOpacity
          testID="pay-confirm-button"
          style={[styles.payBtn, paying && { opacity: 0.7 }]}
          onPress={onPay}
          disabled={paying}
        >
          {paying ? (
            <>
              <ActivityIndicator color="#fff" />
              <Text style={styles.payBtnText}>Opening Razorpay…</Text>
            </>
          ) : (
            <>
              <ExternalLink color="#fff" size={16} />
              <Text style={styles.payBtnText}>
                {finalAmount === 0 ? "Confirm with credits" : `Pay ${formatINR(finalAmount)}`}
              </Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.disclaimer}>
          Razorpay test mode. Test card: 4111 1111 1111 1111 · CVV: any · Expiry: any future date.
        </Text>
      </ScrollView>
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
  h1: { fontSize: 22, fontWeight: "800", color: colors.text, marginBottom: spacing.md, letterSpacing: -0.5 },
  summaryCard: { backgroundColor: colors.bgMuted, borderRadius: radius.lg, padding: spacing.md },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6 },
  sumLabel: { fontSize: 13, color: colors.textSecondary, fontWeight: "600" },
  sumValue: { fontSize: 13, color: colors.text, fontWeight: "700" },
  sumValueBold: { fontSize: 13, color: colors.text, fontWeight: "800", flex: 1, textAlign: "right", marginLeft: spacing.sm },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 6 },
  totalLabel: { fontSize: 15, color: colors.text, fontWeight: "800" },
  totalValue: { fontSize: 22, color: colors.text, fontWeight: "800" },
  walletRow: {
    flexDirection: "row", alignItems: "center", padding: spacing.md, marginTop: spacing.md,
    backgroundColor: colors.accentSoft, borderRadius: radius.lg,
  },
  walletIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  walletTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  walletDesc: { fontSize: 12, color: colors.accentDark, marginTop: 2, fontWeight: "600" },
  payMethod: {
    flexDirection: "row", alignItems: "center", padding: spacing.md,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, marginTop: spacing.md,
  },
  payMethodTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  payMethodDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  mockBadge: { backgroundColor: colors.warningSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm },
  liveBadge: { backgroundColor: colors.successSoft },
  mockBadgeText: { fontSize: 10, fontWeight: "800", color: colors.warning, letterSpacing: 0.5 },
  trustRow: { flexDirection: "row", alignItems: "center", gap: 4, justifyContent: "center", marginTop: spacing.md, paddingHorizontal: spacing.sm },
  trustText: { fontSize: 11, color: colors.textSecondary, textAlign: "center" },
  payBtn: {
    flexDirection: "row", gap: spacing.sm,
    height: 56, borderRadius: radius.md, backgroundColor: colors.accent,
    alignItems: "center", justifyContent: "center", marginTop: spacing.lg,
  },
  payBtnText: { color: "#fff", fontSize: 17, fontWeight: "800" },
  disclaimer: { fontSize: 11, color: colors.textTertiary, textAlign: "center", marginTop: spacing.md, lineHeight: 16 },
  successWrap: { flex: 1, padding: spacing.xl, alignItems: "center", justifyContent: "center" },
  successIcon: { width: 100, height: 100, borderRadius: 50, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: spacing.lg },
  successTitle: { fontSize: 26, fontWeight: "800", color: colors.text, textAlign: "center" },
  successDesc: { fontSize: 14, color: colors.textSecondary, textAlign: "center", marginTop: spacing.sm, lineHeight: 20 },
  receipt: { width: "100%", backgroundColor: colors.bgMuted, borderRadius: radius.lg, padding: spacing.md, marginTop: spacing.lg },
  receiptRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  receiptLabel: { fontSize: 13, color: colors.textSecondary, fontWeight: "600" },
  receiptValue: { fontSize: 13, color: colors.text, fontWeight: "800" },
  primaryBtn: { width: "100%", height: 54, backgroundColor: colors.primary, borderRadius: radius.md, alignItems: "center", justifyContent: "center", marginTop: spacing.lg },
  primaryBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  secondaryBtn: { width: "100%", height: 54, backgroundColor: colors.bg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", marginTop: spacing.sm },
  secondaryBtnText: { color: colors.text, fontWeight: "700", fontSize: 15 },
});
