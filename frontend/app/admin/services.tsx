import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  Modal, Pressable, TextInput, Alert, Switch, Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, Plus, X, Edit2, Trash2, FileText } from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth, isStaffRole } from "../../src/auth";
import { safeBack } from "../../src/nav";
import { colors, spacing, radius, shadow, formatINR } from "../../src/theme";

const CATS = ["Tax Filing", "GST", "Company Registration", "Licenses", "Intellectual Property"];

const empty = {
  slug: "", category: "Tax Filing", name: "", short_desc: "", description: "",
  price: 0, original_price: 0, timeline: "", icon: "FileText", image_url: "",
  inclusions: [] as string[], documents_required: [] as string[],
  faqs: [] as any[], featured: false, popular: false,
};

export default function AdminServicesScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({ ...empty });
  // raw textarea inputs for arrays
  const [inclText, setInclText] = useState("");
  const [docsText, setDocsText] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try { setItems(await api.services() as any); } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!authLoading && (!user || !isStaffRole(user.role))) {
      router.replace(user ? "/(tabs)/home" : "/(auth)/login");
      return;
    }
    if (!authLoading && user && isStaffRole(user.role)) {
      load();
    }
  }, [authLoading, user, load, router]);

  const open = (s?: any) => {
    if (s) {
      setEditing(s);
      setForm({ ...s });
      setInclText((s.inclusions || []).join("\n"));
      setDocsText((s.documents_required || []).join("\n"));
    } else {
      setEditing(null);
      setForm({ ...empty });
      setInclText("");
      setDocsText("");
    }
    setShowForm(true);
  };

  const save = async () => {
    if (!form.slug || !form.name || !form.category) return Alert.alert("Required", "Slug, name, and category are required");
    const payload = {
      ...form,
      price: Number(form.price) || 0,
      original_price: Number(form.original_price) || Number(form.price) || 0,
      inclusions: inclText.split("\n").map((s) => s.trim()).filter(Boolean),
      documents_required: docsText.split("\n").map((s) => s.trim()).filter(Boolean),
      faqs: form.faqs || [],
    };
    try {
      if (editing) await api.adminUpdateService(editing.slug, payload);
      else await api.adminCreateService(payload);
      setShowForm(false);
      load();
    } catch (e: any) { Alert.alert("Error", e.message); }
  };

  const remove = (slug: string) => {
    Alert.alert("Delete service?", `Remove "${slug}" permanently?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive", onPress: async () => {
          try { await api.adminDeleteService(slug); load(); } catch (e: any) { Alert.alert("Error", e.message); }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="admin-services">
      <View style={styles.topHeader}>
        <View style={[styles.container, styles.topBar]}>
          <TouchableOpacity onPress={() => safeBack(router, "/admin")} style={styles.backBtn}>
            <ArrowLeft color="#FFFFFF" size={17} />
            <Text style={styles.backText}>Admin Console</Text>
          </TouchableOpacity>
          <Text style={styles.topTitle}>Services Catalog</Text>
          <TouchableOpacity testID="add-service" onPress={() => open()} style={styles.addBtn}>
            <Plus color="#fff" size={16} />
            <Text style={styles.addBtnText}>Add Service</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading || authLoading ? <View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View> : (
        <ScrollView contentContainerStyle={[styles.container, { padding: spacing.lg, gap: spacing.md }]}>
          <Text style={styles.count}>{items.length} services · Tap to edit</Text>
          {items.map((s) => (
            <View key={s.slug} style={styles.card} testID={`service-${s.slug}`}>
              <View style={styles.cardLeft}>
                <View style={styles.icon}><FileText color={colors.text} size={16} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cat}>{s.category.toUpperCase()}</Text>
                  <Text style={styles.name}>{s.name}</Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.price}>{formatINR(s.price)}</Text>
                    <Text style={styles.strike}>{formatINR(s.original_price)}</Text>
                    {s.featured ? <Text style={styles.tag}>FEATURED</Text> : null}
                    {s.popular ? <Text style={styles.tagPop}>POPULAR</Text> : null}
                  </View>
                </View>
              </View>
              <View style={styles.actions}>
                <TouchableOpacity testID={`edit-${s.slug}`} onPress={() => open(s)} style={styles.act}><Edit2 color={colors.text} size={14} /></TouchableOpacity>
                <TouchableOpacity testID={`del-${s.slug}`} onPress={() => remove(s.slug)} style={styles.act}><Trash2 color={colors.error} size={14} /></TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      <Modal visible={showForm} animationType="slide" transparent onRequestClose={() => setShowForm(false)}>
        <Pressable style={styles.overlay} onPress={() => setShowForm(false)}>
          <Pressable style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{editing ? `Edit · ${editing.slug}` : "Add new service"}</Text>
              <TouchableOpacity onPress={() => setShowForm(false)}><X color={colors.text} size={20} /></TouchableOpacity>
            </View>
            <ScrollView>
              <Text style={styles.label}>Slug *  {editing ? "(read-only)" : ""}</Text>
              <TextInput testID="svc-slug" style={styles.input} value={form.slug} editable={!editing}
                onChangeText={(t) => setForm({ ...form, slug: t.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
                placeholder="itr-special" placeholderTextColor={colors.textTertiary} />

              <Text style={styles.label}>Name *</Text>
              <TextInput testID="svc-name" style={styles.input} value={form.name} onChangeText={(t) => setForm({ ...form, name: t })} placeholderTextColor={colors.textTertiary} />

              <Text style={styles.label}>Category</Text>
              <View style={styles.chips}>
                {CATS.map((c) => (
                  <TouchableOpacity key={c} testID={`cat-${c}`} style={[styles.chip, form.category === c && styles.chipActive]} onPress={() => setForm({ ...form, category: c })}>
                    <Text style={[styles.chipText, form.category === c && styles.chipTextActive]}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Short description *</Text>
              <TextInput testID="svc-short" style={styles.input} value={form.short_desc} onChangeText={(t) => setForm({ ...form, short_desc: t })} placeholderTextColor={colors.textTertiary} />

              <Text style={styles.label}>Description (long) *</Text>
              <TextInput testID="svc-desc" style={[styles.input, { height: 80 }]} value={form.description} onChangeText={(t) => setForm({ ...form, description: t })} multiline placeholderTextColor={colors.textTertiary} />

              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Price (₹) *</Text>
                  <TextInput testID="svc-price" style={styles.input} value={String(form.price || "")} onChangeText={(t) => setForm({ ...form, price: t.replace(/[^0-9]/g, "") })} keyboardType="number-pad" placeholderTextColor={colors.textTertiary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>MRP (₹)</Text>
                  <TextInput testID="svc-original" style={styles.input} value={String(form.original_price || "")} onChangeText={(t) => setForm({ ...form, original_price: t.replace(/[^0-9]/g, "") })} keyboardType="number-pad" placeholderTextColor={colors.textTertiary} />
                </View>
              </View>

              <Text style={styles.label}>Timeline</Text>
              <TextInput testID="svc-timeline" style={styles.input} value={form.timeline} onChangeText={(t) => setForm({ ...form, timeline: t })} placeholder="e.g. 3-5 business days" placeholderTextColor={colors.textTertiary} />

              <Text style={styles.label}>Inclusions (one per line)</Text>
              <TextInput testID="svc-incl" style={[styles.input, { height: 100 }]} value={inclText} onChangeText={setInclText} multiline placeholderTextColor={colors.textTertiary} placeholder="Expert filing&#10;Document prep&#10;Status tracking" />

              <Text style={styles.label}>Documents required (one per line)</Text>
              <TextInput testID="svc-docs" style={[styles.input, { height: 90 }]} value={docsText} onChangeText={setDocsText} multiline placeholderTextColor={colors.textTertiary} placeholder="PAN&#10;Aadhaar&#10;Form 16" />

              <Text style={styles.label}>Image URL (optional)</Text>
              <TextInput testID="svc-image" style={styles.input} value={form.image_url || ""} onChangeText={(t) => setForm({ ...form, image_url: t })} placeholder="https://..." placeholderTextColor={colors.textTertiary} autoCapitalize="none" />
              {form.image_url ? (
                <Image source={{ uri: form.image_url }} style={{ width: "100%", height: 120, borderRadius: radius.md, marginTop: 8, backgroundColor: colors.bgMuted }} resizeMode="cover" />
              ) : null}

              <Text style={styles.label}>Icon name (lucide)</Text>
              <TextInput testID="svc-icon" style={styles.input} value={form.icon} onChangeText={(t) => setForm({ ...form, icon: t })} placeholder="FileText / Receipt / Building2 etc" placeholderTextColor={colors.textTertiary} />

              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Featured on home</Text>
                <Switch value={!!form.featured} onValueChange={(v) => setForm({ ...form, featured: v })} trackColor={{ false: colors.border, true: colors.accent }} thumbColor="#fff" />
              </View>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Mark as popular</Text>
                <Switch value={!!form.popular} onValueChange={(v) => setForm({ ...form, popular: v })} trackColor={{ false: colors.border, true: colors.accent }} thumbColor="#fff" />
              </View>

              <TouchableOpacity testID="svc-save" style={styles.saveBtn} onPress={save}>
                <Text style={styles.saveText}>{editing ? "Update Service" : "Create Service"}</Text>
              </TouchableOpacity>
              <View style={{ height: 30 }} />
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  container: { width: "100%", maxWidth: 1180, alignSelf: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topHeader: { backgroundColor: colors.navy, paddingVertical: 14, paddingHorizontal: spacing.lg },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: "rgba(255,255,255,0.14)" },
  backText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  topTitle: { fontSize: 17, fontWeight: "800", color: "#FFFFFF" },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.primary },
  addBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  count: { fontSize: 12, color: colors.textSecondary, fontWeight: "700", letterSpacing: 0.3 },
  card: { flexDirection: "row", alignItems: "center", padding: spacing.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, ...shadow.sm },
  cardLeft: { flex: 1, flexDirection: "row", gap: spacing.sm },
  icon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.bgMuted, alignItems: "center", justifyContent: "center" },
  cat: { fontSize: 10, color: colors.primary, fontWeight: "800", letterSpacing: 0.5 },
  name: { fontSize: 14, fontWeight: "800", color: colors.navy, marginTop: 2 },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4, flexWrap: "wrap" },
  price: { fontSize: 13, fontWeight: "800", color: colors.text },
  strike: { fontSize: 11, color: colors.textTertiary, textDecorationLine: "line-through" },
  tag: { fontSize: 8, backgroundColor: colors.accentSoft, color: colors.accentDark, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, fontWeight: "800", letterSpacing: 0.3 },
  tagPop: { fontSize: 8, backgroundColor: colors.warningSoft, color: colors.warning, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, fontWeight: "800", letterSpacing: 0.3 },
  actions: { flexDirection: "row", gap: 6 },
  act: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bgMuted },
  overlay: { flex: 1, backgroundColor: "rgba(15, 43, 72, 0.55)", justifyContent: "center", padding: spacing.lg },
  sheet: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: spacing.lg, maxHeight: "90%", width: "100%", maxWidth: 640, alignSelf: "center", ...shadow.lg },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  label: { fontSize: 11, fontWeight: "800", color: colors.textSecondary, marginTop: spacing.sm, marginBottom: 4, letterSpacing: 0.4 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 12, fontSize: 14, color: colors.text, textAlignVertical: "top" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 11, fontWeight: "700", color: colors.textSecondary },
  chipTextActive: { color: "#fff" },
  toggleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border },
  toggleLabel: { fontSize: 14, fontWeight: "600", color: colors.text },
  saveBtn: { height: 54, backgroundColor: colors.accent, borderRadius: radius.md, alignItems: "center", justifyContent: "center", marginTop: spacing.lg },
  saveText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
