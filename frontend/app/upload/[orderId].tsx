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
  ArrowLeft, Camera, Image as ImageIcon, FileText, CheckCircle2, X, Upload,
} from "lucide-react-native";
import { api } from "../../src/api";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius } from "../../src/theme";
import type { Order, Service, UploadedDocument } from "../../src/types";

type Doc = UploadedDocument;

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_PREFIXES = ["image/"];
const ALLOWED_MIME_TYPES = ["application/pdf"];

function isAllowedMime(mime?: string): boolean {
  if (!mime) return false;
  return ALLOWED_MIME_TYPES.includes(mime) || ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));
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
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const o = await api.getOrder(String(orderId));
        setOrder(o);
        const svc: Service = await api.service(o.service_slug);
        const required = svc.documents_required || [];
        // Initialize docs list, preserve any already uploaded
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

  const updateDoc = (idx: number, patch: Partial<Doc>) => {
    setDocs((d) => d.map((x, i) => (i === idx ? { ...x, ...patch } : x)));
  };

  const pickCamera = async (idx: number) => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission needed", "Camera access is required.");
    const res = await ImagePicker.launchCameraAsync({ quality: 0.6, base64: true });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const validation = validatePickedFile("image/jpeg", a.fileSize);
    if (validation) return Alert.alert("File not allowed", validation);
    const uri = a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri;
    updateDoc(idx, { uri, type: "image", mime: "image/jpeg", size: a.fileSize });
  };

  const pickGallery = async (idx: number) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert("Permission needed", "Gallery access is required.");
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.6, base64: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const validation = validatePickedFile("image/jpeg", a.fileSize);
    if (validation) return Alert.alert("File not allowed", validation);
    const uri = a.base64 ? `data:image/jpeg;base64,${a.base64}` : a.uri;
    updateDoc(idx, { uri, type: "image", mime: "image/jpeg", size: a.fileSize });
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
    let uri = a.uri;
    // Read and convert to base64 for non-image files (web returns blob URI)
    if (Platform.OS === "web" && a.uri.startsWith("blob:")) {
      try {
        const resp = await fetch(a.uri);
        const blob = await resp.blob();
        const reader = new FileReader();
        const base64: string = await new Promise((res, rej) => {
          reader.onloadend = () => res(reader.result as string);
          reader.onerror = rej;
          reader.readAsDataURL(blob);
        });
        uri = base64;
      } catch {}
    }
    updateDoc(idx, { uri, type: "file", mime, size: a.size, name: a.name || docs[idx].name });
  };

  const removeDoc = (idx: number) => updateDoc(idx, { uri: undefined, type: undefined });

  const onContinue = async () => {
    setUploading(true);
    try {
      await api.updateDocuments(String(orderId), docs);
      router.replace(`/checkout/${orderId}`);
    } catch (e: unknown) {
      Alert.alert("Error", toErrorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const onSkip = () => router.replace(`/checkout/${orderId}`);

  if (loading || !order) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  const uploadedCount = docs.filter((d) => d.uri).length;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="upload-screen">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Upload Documents</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 130 }}>
        <Text style={styles.h1}>{order.service_name}</Text>
        <Text style={styles.sub}>Upload required documents to proceed. You can also skip and upload later.</Text>

        <View style={styles.progressCard}>
          <View>
            <Text style={styles.progressLabel}>Uploaded</Text>
            <Text style={styles.progressNum}>{uploadedCount} <Text style={styles.progressTotal}>/ {docs.length}</Text></Text>
          </View>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(uploadedCount / Math.max(1, docs.length)) * 100}%` }]} />
          </View>
        </View>

        {docs.map((d, idx) => (
          <View key={d.required_for} style={styles.docCard} testID={`doc-card-${idx}`}>
            <View style={styles.docHead}>
              <View style={[styles.docIcon, { backgroundColor: d.uri ? colors.accentSoft : colors.bgMuted }]}>
                {d.uri ? <CheckCircle2 color={colors.accent} size={18} /> : <FileText color={colors.textSecondary} size={18} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.docName}>{d.required_for}</Text>
                {d.uri ? (
                  <Text style={styles.docMeta}>
                    {d.mime?.startsWith("image") ? "📷 Image" : "📄 File"} · uploaded
                  </Text>
                ) : (
                  <Text style={styles.docMetaSec}>Not uploaded</Text>
                )}
              </View>
              {d.uri ? (
                <TouchableOpacity testID={`remove-doc-${idx}`} onPress={() => removeDoc(idx)} style={styles.removeBtn}>
                  <X color={colors.error} size={16} />
                </TouchableOpacity>
              ) : null}
            </View>

            {!d.uri ? (
              <View style={styles.actions}>
                <TouchableOpacity testID={`camera-${idx}`} style={styles.actionBtn} onPress={() => pickCamera(idx)}>
                  <Camera color={colors.text} size={16} />
                  <Text style={styles.actionText}>Camera</Text>
                </TouchableOpacity>
                <TouchableOpacity testID={`gallery-${idx}`} style={styles.actionBtn} onPress={() => pickGallery(idx)}>
                  <ImageIcon color={colors.text} size={16} />
                  <Text style={styles.actionText}>Gallery</Text>
                </TouchableOpacity>
                <TouchableOpacity testID={`file-${idx}`} style={styles.actionBtn} onPress={() => pickFile(idx)}>
                  <FileText color={colors.text} size={16} />
                  <Text style={styles.actionText}>File</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ))}

        <View style={styles.tipCard}>
          <Text style={styles.tipTitle}>💡 Tips</Text>
          <Text style={styles.tipText}>• Make sure photos are clear and all text is readable.</Text>
          <Text style={styles.tipText}>• PDFs work best for multi-page documents.</Text>
          <Text style={styles.tipText}>• Your files are stored securely & shared only with your CA.</Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity testID="skip-upload" onPress={onSkip} style={styles.skipBtn}>
          <Text style={styles.skipBtnText}>Skip for now</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="continue-upload"
          onPress={onContinue}
          disabled={uploading}
          style={[styles.continueBtn, uploading && { opacity: 0.6 }]}
        >
          {uploading ? <ActivityIndicator color="#fff" /> : (
            <>
              <Upload color="#fff" size={16} />
              <Text style={styles.continueBtnText}>Continue to Pay</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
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
  h1: { fontSize: 22, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  sub: { fontSize: 13, color: colors.textSecondary, marginTop: 4, marginBottom: spacing.md },
  progressCard: {
    flexDirection: "row", alignItems: "center", gap: spacing.md,
    padding: spacing.md, backgroundColor: colors.bgMuted, borderRadius: radius.lg, marginBottom: spacing.md,
  },
  progressLabel: { fontSize: 11, color: colors.textSecondary, fontWeight: "700", letterSpacing: 0.5 },
  progressNum: { fontSize: 22, fontWeight: "800", color: colors.text },
  progressTotal: { fontSize: 14, color: colors.textSecondary, fontWeight: "700" },
  progressBar: { flex: 1, height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: colors.accent },
  docCard: {
    backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, marginBottom: spacing.sm,
  },
  docHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  docIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  docName: { fontSize: 14, fontWeight: "700", color: colors.text },
  docMeta: { fontSize: 11, color: colors.accent, fontWeight: "700", marginTop: 2 },
  docMetaSec: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  removeBtn: { padding: 6 },
  actions: { flexDirection: "row", gap: 6, marginTop: spacing.sm },
  actionBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
  },
  actionText: { fontSize: 12, fontWeight: "700", color: colors.text },
  tipCard: { padding: spacing.md, backgroundColor: colors.bgMuted, borderRadius: radius.lg, marginTop: spacing.md },
  tipTitle: { fontSize: 13, fontWeight: "800", color: colors.text, marginBottom: 4 },
  tipText: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  footer: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    flexDirection: "row", padding: spacing.md, gap: spacing.sm,
    backgroundColor: colors.bg, borderTopWidth: 1, borderColor: colors.border,
  },
  skipBtn: {
    flex: 1, height: 54, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    alignItems: "center", justifyContent: "center",
  },
  skipBtnText: { fontSize: 14, fontWeight: "700", color: colors.text },
  continueBtn: {
    flex: 2, height: 54, borderRadius: radius.md, backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6,
  },
  continueBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
