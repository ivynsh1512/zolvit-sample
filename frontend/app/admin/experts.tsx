import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  Modal, Pressable, TextInput, Alert, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, Plus, X, Edit2, Trash2, Award } from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth, isStaffRole } from "../../src/auth";
import { safeBack } from "../../src/nav";
import { colors, spacing, radius, shadow } from "../../src/theme";

const ROLES = ["CA", "Lawyer", "CS"];

type ExpertItem = {
  id: string;
  name: string;
  role: string;
  specialization: string;
  email?: string;
  phone?: string;
  bio?: string;
};

export default function AdminExpertsScreen() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;

  const [items, setItems] = useState<ExpertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ExpertItem | null>(null);
  const [form, setForm] = useState({ name: "", role: "CA", specialization: "", email: "", phone: "", bio: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminExperts();
      setItems(Array.isArray(res) ? (res as ExpertItem[]) : []);
    } finally {
      setLoading(false);
    }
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

  const open = (e?: ExpertItem) => {
    if (e) {
      setEditing(e);
      setForm({ name: e.name, role: e.role, specialization: e.specialization, email: e.email || "", phone: e.phone || "", bio: e.bio || "" });
    } else {
      setEditing(null);
      setForm({ name: "", role: "CA", specialization: "", email: "", phone: "", bio: "" });
    }
    setShowForm(true);
  };

  const save = async () => {
    if (!form.name.trim() || !form.specialization.trim()) {
      return Alert.alert("Required", "Name and specialization are required");
    }
    try {
      if (editing) await api.adminUpdateExpert(editing.id, form);
      else await api.adminCreateExpert(form);
      setShowForm(false);
      load();
    } catch (e: unknown) {
      Alert.alert("Error", e instanceof Error ? e.message : "Failed to save expert");
    }
  };

  const remove = async (id: string) => {
    try {
      await api.adminDeleteExpert(id);
      load();
    } catch (e: unknown) {
      Alert.alert("Error", e instanceof Error ? e.message : "Failed to delete expert");
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="admin-experts">
      <View style={styles.topHeader}>
        <View style={[styles.container, styles.topBar]}>
          <TouchableOpacity onPress={() => safeBack(router, "/admin")} style={styles.backBtn}>
            <ArrowLeft color="#FFFFFF" size={17} />
            <Text style={styles.backText}>Admin Console</Text>
          </TouchableOpacity>
          <Text style={styles.topTitle}>Experts Directory</Text>
          <TouchableOpacity testID="add-expert" onPress={() => open()} style={styles.addBtn}>
            <Plus color="#FFFFFF" size={16} />
            <Text style={styles.addBtnText}>Add Expert</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading || authLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.container, styles.scroll]}>
          {items.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No external experts added yet</Text>
              <Text style={styles.emptySub}>Add Chartered Accountants, Lawyers, or Company Secretaries to assign orders.</Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {items.map((e) => (
                <View key={e.id} style={[styles.card, isDesktop && { width: "48.8%" }]} testID={`expert-${e.id}`}>
                  <View style={styles.cardLeft}>
                    <View style={styles.avatar}>
                      <Award color={colors.primary} size={20} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name}>
                        {e.name} <Text style={styles.role}>· {e.role}</Text>
                      </Text>
                      <Text style={styles.spec}>{e.specialization}</Text>
                      <Text style={styles.contact}>
                        {e.email || "No email"}
                        {e.phone ? ` · ${e.phone}` : ""}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.cardRight}>
                    <TouchableOpacity onPress={() => open(e)} style={styles.act}>
                      <Edit2 color={colors.navy} size={15} />
                    </TouchableOpacity>
                    <TouchableOpacity testID={`delete-${e.id}`} onPress={() => remove(e.id)} style={styles.actDanger}>
                      <Trash2 color={colors.error} size={15} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}

      <Modal visible={showForm} animationType="fade" transparent onRequestClose={() => setShowForm(false)}>
        <Pressable style={styles.overlay} onPress={() => setShowForm(false)}>
          <Pressable style={styles.modalCard} onPress={(ev) => ev.stopPropagation()}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{editing ? "Edit Expert" : "Add Expert"}</Text>
              <TouchableOpacity onPress={() => setShowForm(false)} style={styles.closeBtn}>
                <X color={colors.text} size={18} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 520 }}>
              <Text style={styles.label}>Name *</Text>
              <TextInput
                style={styles.input}
                value={form.name}
                onChangeText={(t) => setForm({ ...form, name: t })}
                placeholder="CA Rohit Sharma"
                placeholderTextColor={colors.textTertiary}
                testID="form-name"
              />
              <Text style={styles.label}>Role</Text>
              <View style={styles.chips}>
                {ROLES.map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.chip, form.role === r && styles.chipActive]}
                    onPress={() => setForm({ ...form, role: r })}
                  >
                    <Text style={[styles.chipText, form.role === r && styles.chipTextActive]}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>Specialization *</Text>
              <TextInput
                style={styles.input}
                value={form.specialization}
                onChangeText={(t) => setForm({ ...form, specialization: t })}
                placeholder="ITR, GST, Statutory Audit"
                placeholderTextColor={colors.textTertiary}
              />
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={form.email}
                onChangeText={(t) => setForm({ ...form, email: t })}
                placeholder="rohit@wadhwaniassociates.in"
                placeholderTextColor={colors.textTertiary}
                autoCapitalize="none"
              />
              <Text style={styles.label}>Phone</Text>
              <TextInput
                style={styles.input}
                value={form.phone}
                onChangeText={(t) => setForm({ ...form, phone: t })}
                placeholder="+91 98765 43210"
                placeholderTextColor={colors.textTertiary}
              />
              <Text style={styles.label}>Bio</Text>
              <TextInput
                style={[styles.input, { minHeight: 84, textAlignVertical: "top", paddingTop: 10 }]}
                value={form.bio}
                onChangeText={(t) => setForm({ ...form, bio: t })}
                multiline
                placeholder="Experience & credentials..."
                placeholderTextColor={colors.textTertiary}
              />
              <TouchableOpacity testID="save-expert" style={styles.saveBtn} onPress={save}>
                <Text style={styles.saveText}>{editing ? "Save Changes" : "Add Expert"}</Text>
              </TouchableOpacity>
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
  scroll: { padding: spacing.lg },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  emptyCard: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 32, borderWidth: 1, borderColor: colors.border, alignItems: "center", gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: "800", color: colors.navy },
  emptySub: { fontSize: 13, color: colors.textSecondary, textAlign: "center" },
  card: { width: "100%", flexDirection: "row", alignItems: "center", backgroundColor: colors.bg, borderRadius: radius.md, padding: 16, borderWidth: 1, borderColor: colors.border, ...shadow.sm },
  cardLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  avatar: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" },
  name: { fontSize: 15, fontWeight: "800", color: colors.navy },
  role: { color: colors.primary, fontWeight: "700" },
  spec: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  contact: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
  cardRight: { flexDirection: "row", gap: 8 },
  act: { width: 34, height: 34, borderRadius: 8, backgroundColor: colors.bgMuted, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  actDanger: { width: 34, height: 34, borderRadius: 8, backgroundColor: colors.errorSoft, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FECACA" },
  overlay: { flex: 1, backgroundColor: "rgba(15, 43, 72, 0.55)", justifyContent: "center", padding: spacing.lg },
  modalCard: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: spacing.lg, width: "100%", maxWidth: 540, alignSelf: "center", ...shadow.lg },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: colors.navy },
  closeBtn: { width: 32, height: 32, borderRadius: 8, backgroundColor: colors.bgMuted, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 12, fontWeight: "700", color: colors.navy, marginTop: 12, marginBottom: 6 },
  input: { backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 12, minHeight: 42, fontSize: 14, color: colors.text },
  chips: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.bgMuted, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  chipTextActive: { color: "#FFFFFF" },
  saveBtn: { backgroundColor: colors.primary, borderRadius: radius.sm, height: 46, alignItems: "center", justifyContent: "center", marginTop: 20 },
  saveText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});
