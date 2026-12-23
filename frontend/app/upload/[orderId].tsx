import React, { useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, Alert, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import {
  ArrowLeft, Camera, Image as ImageIcon, FileText, CheckCircle2, X, ShieldCheck, ArrowRight,
} from "lucide-react-native";
import { api } from "../../src/api";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius, shadow } from "../../src/theme";
import { safeBack } from "../../src/nav";
import type { Order, Service, UploadedDocument } from "../../src/types";

type Doc = UploadedDocument;

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_PREFIXES = ["image/"];
const ALLOWED_MIME_TYPES = ["application/pdf"];

function isAllowedMime(mime?: string): boolean {
  if (!mime) return false;
  return ALLOWED_MIME_TYPES.includes(mime) || ALLOWED_MIME_PREFIXES.some((p) => mime.startsWith(p));
}

function validatePickedFile(mime?: string, size?: number): string | null {
  if (!isAllowedMime(mime)) return "Only PDF and image files are allowed.";
  if (typeof size === "number" && size > MAX_FILE_BYTES) return "File size must be 5 MB or less.";
  return null;
}

export default function UploadScreen() {
  const router = useRouter();
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const o = await api.getOrder(String(orderId));
        setOrder(o);
        const svc: Service = await api.service(o.service_slug);
        const required = svc.documents_required || [];
        const existing: Doc[] = o.documents || [];
        const initial: Doc[] = required.map((name: string) => {
          const found = existing.find((d) => d.required_for === name);
          return found || { name, required_for: name };
        });
        setDocs(initial);
      } catch (e: unknown) {
        Alert.alert("Error", toErrorMessage(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [orderId]);

  const uploadToDatabase = async (idx: number, filename: string, dataUri: string) => {
    setUploadingIdx(idx);
    try {
      const saved = await api.uploadDocument({
        order_id: String(orderId),
        filename,
        required_for: docs[idx].required_for,
        data_uri: dataUri,
      });
      setDocs((prev) => prev.map((x, i) => (i === idx ? { ...x, ...saved } : x)));
    } catch (e: unknown) {
      Alert.alert("Upload failed", toErrorMessage(e));
    } finally {
      setUploadingIdx(null);
    }
  };

  const toDataUriFromUri = async (uri: string, fallbackMime: string): Promise<string> => {
    const resp = await fetch(uri);
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read selected file"));
      reader.readAsDataURL(blob.type ? blob : new Blob([blob], { type: fallbackMime }));
    });
  };

  const pickCamera = async (idx: number) => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission needed", "Camera access is required.");
    const res = await ImagePicker.launchCameraAsync({ quality: 0.7, base64: true });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const validation = validatePickedFile("image/jpeg", a.fileSize);
    if (validation) return Alert.alert("File not allowed", validation);
    const dataUri = a.base64
      ? `data:image/jpeg;base64,${a.base64}`
      : await toDataUriFromUri(a.uri, "image/jpeg");
    await uploadToDatabase(idx, a.fileName || `${docs[idx].required_for}.jpg`, dataUri);
  };

  const pickGallery = async (idx: number) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission needed", "Gallery access is required.");
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7, base64: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const mime = a.mimeType || "image/jpeg";
    const validation = validatePickedFile(mime, a.fileSize);
    if (validation) return Alert.alert("File not allowed", validation);
    const dataUri = a.base64
      ? `data:${mime};base64,${a.base64}`
      : await toDataUriFromUri(a.uri, mime);
    await uploadToDatabase(idx, a.fileName || `${docs[idx].required_for}.jpg`, dataUri);
  };

  const pickFile = async (idx: number) => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/*"], copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const mime = a.mimeType || "application/pdf";
    const validation = validatePickedFile(mime, a.size);
    if (validation) return Alert.alert("File not allowed", validation);
    const dataUri = a.uri.startsWith("data:") ? a.uri : await toDataUriFromUri(a.uri, mime);
    await uploadToDatabase(idx, a.name || `${docs[idx].required_for}.pdf`, dataUri);
  };

  const removeDoc = async (idx: number) => {
    const target = docs[idx];
    if (target.id) {
      try {
        await api.deleteDocument(target.id);
      } catch (e: unknown) {
        return Alert.alert("Delete failed", toErrorMessage(e));
      }
    }
    setDocs((prev) =>
      prev.map((x, i) => (i === idx ? { name: x.required_for, required_for: x.required_for } : x))
    );
  };

  if (loading || !order) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  const uploadedCount = docs.filter((d) => Boolean(d.id || d.uri)).length;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="upload-screen">
      <View style={styles.topBarWrap}>
        <View style={styles.topBar}>
          <TouchableOpacity testID="back-button" onPress={() => safeBack(router, "/(tabs)/orders")} style={styles.iconBtn}>
            <ArrowLeft color={colors.text} size={20} />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Upload Documents</Text>
          <View style={{ width: 40 }} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.h1}>{order.service_name}</Text>
        <Text style={styles.sub}>
          Order #{order.id.slice(0, 8).toUpperCase()} · Upload clear PDF or image files (max 5 MB each). Files are saved directly to your encrypted case record.
        </Text>

        <View style={styles.progressCard}>
          <View>
            <Text style={styles.progressLabel}>Documents Uploaded</Text>
            <Text style={styles.progressNum}>{uploadedCount} <Text style={styles.progressTotal}>/ {docs.length}</Text></Text>
          </View>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(uploadedCount / Math.max(1, docs.length)) * 100}%` }]} />
          </View>
        </View>

        {docs.map((d, idx) => {
          const isUploaded = Boolean(d.id || d.uri);
          const isUploading = uploadingIdx === idx;
          return (
            <View key={d.required_for} style={styles.docCard} testID={`doc-card-${idx}`}>
              <View style={styles.docHead}>
                <View style={[styles.docIcon, { backgroundColor: isUploaded ? colors.accentSoft : colors.bgSubtle }]}>
                  {isUploaded ? <CheckCircle2 color={colors.accent} size={18} /> : <FileText color={colors.textSecondary} size={18} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docName}>{d.required_for}</Text>
                  {isUploading ? (
                    <Text style={[styles.docMeta, { color: colors.info }]}>Uploading to secure database...</Text>
                  ) : isUploaded ? (
                    <Text style={styles.docMeta}>
                      {d.name} {d.size ? `· ${Math.max(1, Math.round(d.size / 1024))} KB` : ""} · Saved
                    </Text>
                  ) : (
                    <Text style={styles.docMetaSec}>Required · Not uploaded</Text>
                  )}
                </View>
                {isUploaded && !isUploading ? (
                  <TouchableOpacity testID={`remove-doc-${idx}`} onPress={() => removeDoc(idx)} style={styles.removeBtn}>
                    <X color={colors.error} size={16} />
                  </TouchableOpacity>
                ) : null}
              </View>

              {!isUploaded && !isUploading ? (
                <View style={styles.actions}>
                  {Platform.OS !== "web" ? (
                    <TouchableOpacity testID={`camera-${idx}`} style={styles.actionBtn} onPress={() => pickCamera(idx)}>
                      <Camera color={colors.text} size={15} />
                      <Text style={styles.actionText}>Camera</Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity testID={`gallery-${idx}`} style={styles.actionBtn} onPress={() => pickGallery(idx)}>
                    <ImageIcon color={colors.text} size={15} />
                    <Text style={styles.actionText}>Image</Text>
                  </TouchableOpacity>
                  <TouchableOpacity testID={`file-${idx}`} style={styles.actionBtn} onPress={() => pickFile(idx)}>
                    <FileText color={colors.text} size={15} />
                    <Text style={styles.actionText}>PDF / File</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          );
        })}

        <View style={styles.tipCard}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 }}>
            <ShieldCheck color={colors.accent} size={16} />
            <Text style={styles.tipTitle}>Document Security</Text>
          </View>
          <Text style={styles.tipText}>• Files are stored privately in your order record and accessible only to you and your assigned Wadhwani LegalPro CA.</Text>
          <Text style={styles.tipText}>• PDFs are recommended for multi-page statements and Form 16.</Text>
        </View>
      </ScrollView>

      <View style={styles.footerWrap}>
        <View style={styles.footer}>
          <TouchableOpacity testID="skip-upload" onPress={() => router.replace(`/order/${orderId}`)} style={styles.skipBtn}>
            <Text style={styles.skipBtnText}>Track Order</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="continue-upload"
            onPress={() => router.replace(`/order/${orderId}`)}
            disabled={uploadingIdx !== null}
            style={[styles.continueBtn, uploadingIdx !== null && { opacity: 0.6 }]}
          >
            <Text style={styles.continueBtnText}>Save & View Progress</Text>
            <ArrowRight color="#fff" size={16} />
          </TouchableOpacity>
        </View>
      </View>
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
    padding: spacing.lg, paddingBottom: 130, gap: spacing.md,
    maxWidth: 880, width: "100%", alignSelf: "center",
  },
  h1: { fontSize: 22, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  sub: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
  progressCard: {
    backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, ...shadow.sm,
  },
  progressLabel: { fontSize: 11, fontWeight: "700", color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 0.5 },
  progressNum: { fontSize: 22, fontWeight: "800", color: colors.text, marginTop: 2 },
  progressTotal: { fontSize: 14, color: colors.textTertiary, fontWeight: "600" },
  progressBar: { height: 6, backgroundColor: colors.bgSubtle, borderRadius: 3, marginTop: 10, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: colors.accent, borderRadius: 3 },
  docCard: {
    backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, ...shadow.sm,
  },
  docHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  docIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  docName: { fontSize: 15, fontWeight: "700", color: colors.text },
  docMeta: { fontSize: 12, color: colors.accentDark, fontWeight: "600", marginTop: 2 },
  docMetaSec: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
  removeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.errorSoft, alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  actionBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong,
    backgroundColor: colors.bgMuted,
  },
  actionText: { fontSize: 13, fontWeight: "700", color: colors.text },
  tipCard: {
    backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, ...shadow.sm,
  },
  tipTitle: { fontSize: 13, fontWeight: "800", color: colors.text },
  tipText: { fontSize: 12, color: colors.textSecondary, lineHeight: 18, marginTop: 2 },
  footerWrap: {
    position: "absolute", left: 0, right: 0, bottom: 0,
    backgroundColor: colors.bg, borderTopWidth: 1, borderColor: colors.border, ...shadow.md,
  },
  footer: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    maxWidth: 880, width: "100%", alignSelf: "center",
  },
  skipBtn: {
    paddingHorizontal: 16, paddingVertical: 13, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.borderStrong,
  },
  skipBtnText: { fontSize: 13, fontWeight: "700", color: colors.text },
  continueBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: colors.primary, paddingVertical: 13, borderRadius: radius.md,
  },
  continueBtnText: { color: "#fff", fontSize: 14, fontWeight: "700" },
});
