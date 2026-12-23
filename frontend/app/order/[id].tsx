import React, { useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import {
  ArrowLeft, CheckCircle2, Circle, Clock, CreditCard,
  MessageSquare, FileText, Upload, Download,
} from "lucide-react-native";
import { api } from "../../src/api";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius, shadow, formatINR } from "../../src/theme";
import { safeBack } from "../../src/nav";

const STAGES = ["Order Placed", "Documents Received", "Under Process", "Filed / Submitted", "Completed"];

export default function OrderDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const o: any = await api.getOrder(String(id));
      setOrder(o);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onDownloadDoc = async (docId: string, filename: string) => {
    setDownloadingId(docId);
    try {
      const res = await api.getDocument(docId);
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const a = document.createElement("a");
        a.href = res.data_uri;
        a.download = res.filename || filename || "document";
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        Alert.alert("Document Ready", `${res.filename} (${Math.max(1, Math.round(res.file_size / 1024))} KB)`);
      }
    } catch (e: unknown) {
      Alert.alert("Error", toErrorMessage(e));
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading || !order) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>
      </SafeAreaView>
    );
  }

  const currentIdx = Math.max(0, STAGES.indexOf(order.status));
  const paid = order.payment_status === "paid";
  const docs = Array.isArray(order.documents) ? order.documents : [];

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="order-detail">
      <View style={styles.topBarWrap}>
        <View style={styles.topBar}>
          <TouchableOpacity testID="back-button" onPress={() => safeBack(router, "/(tabs)/orders")} style={styles.iconBtn}>
            <ArrowLeft color={colors.text} size={20} />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Order Tracking</Text>
          <View style={{ width: 40 }} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          <Text style={styles.orderId}>ORDER #{order.id.slice(0, 8).toUpperCase()}</Text>
          <Text style={styles.serviceName}>{order.service_name}</Text>
          {order.notes ? <Text style={styles.notesText}>Notes: {order.notes}</Text> : null}
          <View style={styles.row}>
            <Text style={styles.amount}>{formatINR(order.amount)}</Text>
            {paid ? (
              <View style={[styles.pill, { backgroundColor: colors.successSoft }]}>
                <CheckCircle2 color={colors.success} size={12} />
                <Text style={[styles.pillText, { color: colors.success }]}>PAID</Text>
              </View>
            ) : (
              <View style={[styles.pill, { backgroundColor: colors.warningSoft }]}>
                <Clock color={colors.warning} size={12} />
                <Text style={[styles.pillText, { color: colors.warning }]}>PAYMENT PENDING</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity testID="manage-documents" style={styles.actionBtn} onPress={() => router.push(`/upload/${order.id}`)}>
            <Upload color={colors.text} size={15} />
            <Text style={styles.actionText}>Upload Documents</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="open-chat" style={styles.actionBtn} onPress={() => router.push(`/chat/${order.id}`)}>
            <MessageSquare color={colors.text} size={15} />
            <Text style={styles.actionText}>Order Chat</Text>
          </TouchableOpacity>
          {paid ? (
            <TouchableOpacity testID="open-invoice" style={styles.actionBtn} onPress={() => router.push(`/invoice/${order.id}`)}>
              <FileText color={colors.text} size={15} />
              <Text style={styles.actionText}>Invoice</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {!paid ? (
          <TouchableOpacity testID="pay-now-button" style={styles.payCta} onPress={() => router.push(`/checkout/${order.id}`)}>
            <CreditCard color="#fff" size={18} />
            <Text style={styles.payCtaText}>Complete Payment · {formatINR(order.amount)}</Text>
          </TouchableOpacity>
        ) : null}

        {order.assigned_expert_name ? (
          <View style={styles.expertCard} testID="assigned-expert">
            <View style={styles.expertAvatar}><Text style={styles.expertInitial}>{order.assigned_expert_name[0]}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.expertLabel}>ASSIGNED EXPERT</Text>
              <Text style={styles.expertName}>{order.assigned_expert_name}</Text>
              <Text style={styles.expertRole}>{order.assigned_expert_role}</Text>
            </View>
          </View>
        ) : null}

        {/* Documents Section */}
        <View style={styles.panel}>
          <View style={styles.panelHead}>
            <Text style={styles.panelTitle}>Uploaded Documents ({docs.length})</Text>
            <TouchableOpacity onPress={() => router.push(`/upload/${order.id}`)}>
              <Text style={styles.panelLink}>Add / Edit</Text>
            </TouchableOpacity>
          </View>
          {docs.length === 0 ? (
            <Text style={styles.emptyDocText}>No documents uploaded yet. Tap Upload Documents to attach your files.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {docs.map((d: any, idx: number) => (
                <View key={d.id || idx} style={styles.docRow}>
                  <View style={styles.docIcon}>
                    <FileText color={colors.accent} size={16} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.docTitle}>{d.required_for || d.name}</Text>
                    <Text style={styles.docSub}>{d.name} {d.size ? `· ${Math.max(1, Math.round(d.size / 1024))} KB` : ""}</Text>
                  </View>
                  {d.id ? (
                    <TouchableOpacity
                      style={styles.dlBtn}
                      onPress={() => onDownloadDoc(d.id, d.name)}
                      disabled={downloadingId === d.id}
                    >
                      {downloadingId === d.id ? (
                        <ActivityIndicator size="small" color={colors.accent} />
                      ) : (
                        <Download color={colors.text} size={15} />
                      )}
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Progress Tracker */}
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>Order Progress</Text>
          <View style={{ marginTop: spacing.md }}>
            {STAGES.map((stage, idx) => {
              const done = idx <= currentIdx;
              const active = idx === currentIdx;
              return (
                <View key={stage} style={styles.stageRow}>
                  <View style={styles.stageIconWrap}>
                    {done ? (
                      <View style={[styles.stageDot, { backgroundColor: active ? colors.accent : colors.success }]}>
                        <CheckCircle2 color="#fff" size={14} />
                      </View>
                    ) : (
                      <View style={styles.stageDotEmpty}>
                        <Circle color={colors.textTertiary} size={14} />
                      </View>
                    )}
                    {idx < STAGES.length - 1 ? (
                      <View style={[styles.stageLine, { backgroundColor: idx < currentIdx ? colors.success : colors.border }]} />
                    ) : null}
                  </View>
                  <View style={{ flex: 1, paddingBottom: spacing.md }}>
                    <Text style={[styles.stageLabel, { color: done ? colors.text : colors.textTertiary, fontWeight: active ? "800" : "600" }]}>
                      {stage}
                    </Text>
                    {active ? <Text style={styles.stageNote}>Current stage</Text> : null}
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Activity Timeline */}
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>Activity Log</Text>
          <View style={{ marginTop: spacing.md, gap: 12 }}>
            {(order.timeline || []).map((t: any, idx: number) => (
              <View key={idx} style={styles.activityRow}>
                <View style={styles.activityDot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.activityStage}>{t.stage}</Text>
                  {t.note ? <Text style={styles.activityNote}>{t.note}</Text> : null}
                  <Text style={styles.activityTime}>{new Date(t.at).toLocaleString("en-IN")}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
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
  topTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  scrollContent: {
    padding: spacing.lg, paddingBottom: 120, gap: spacing.md,
    maxWidth: 880, width: "100%", alignSelf: "center",
  },
  card: {
    backgroundColor: colors.bg, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border,
    padding: spacing.lg, ...shadow.sm,
  },
  orderId: { fontSize: 11, color: colors.textSecondary, fontWeight: "800", letterSpacing: 0.6 },
  serviceName: { fontSize: 22, fontWeight: "800", color: colors.text, marginTop: 6 },
  notesText: { fontSize: 13, color: colors.textSecondary, marginTop: 6 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.md },
  amount: { fontSize: 22, fontWeight: "800", color: colors.text },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  pillText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  actionBtn: {
    flex: 1, minWidth: 130, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderStrong,
    borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 12, ...shadow.sm,
  },
  actionText: { fontSize: 13, fontWeight: "700", color: colors.text },
  payCta: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm,
    backgroundColor: colors.primary, borderRadius: radius.md, padding: spacing.md, ...shadow.sm,
  },
  payCtaText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  expertCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, ...shadow.sm,
  },
  expertAvatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentSoft,
    alignItems: "center", justifyContent: "center",
  },
  expertInitial: { fontSize: 18, fontWeight: "800", color: colors.accentDark },
  expertLabel: { fontSize: 10, fontWeight: "800", color: colors.accent, letterSpacing: 0.6 },
  expertName: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 2 },
  expertRole: { fontSize: 12, color: colors.textSecondary },
  panel: {
    backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.lg, ...shadow.sm,
  },
  panelHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm },
  panelTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  panelLink: { fontSize: 13, fontWeight: "700", color: colors.accent },
  emptyDocText: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  docRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    padding: 10, borderRadius: radius.md, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border,
  },
  docIcon: { width: 34, height: 34, borderRadius: radius.sm, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
  docTitle: { fontSize: 13, fontWeight: "700", color: colors.text },
  docSub: { fontSize: 11, color: colors.textSecondary, marginTop: 1 },
  dlBtn: {
    width: 34, height: 34, borderRadius: radius.sm, backgroundColor: colors.bg,
    borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center",
  },
  stageRow: { flexDirection: "row", gap: spacing.md },
  stageIconWrap: { alignItems: "center", width: 28 },
  stageDot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  stageDotEmpty: {
    width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center",
    borderWidth: 2, borderColor: colors.border, backgroundColor: colors.bg,
  },
  stageLine: { width: 2, flex: 1, marginVertical: 2 },
  stageLabel: { fontSize: 14 },
  stageNote: { fontSize: 12, color: colors.accent, fontWeight: "600", marginTop: 2 },
  activityRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  activityDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent, marginTop: 6 },
  activityStage: { fontSize: 14, fontWeight: "700", color: colors.text },
  activityNote: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  activityTime: { fontSize: 11, color: colors.textTertiary, marginTop: 2 },
});
