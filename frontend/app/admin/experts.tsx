import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  Modal, Pressable, TextInput, Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { ArrowLeft, Plus, X, Edit2, Trash2, Award } from "lucide-react-native";
import { api } from "../../src/api";
import { colors, spacing, radius } from "../../src/theme";

const ROLES = ["CA", "Lawyer", "CS"];

export default function AdminExpertsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({ name: "", role: "CA", specialization: "", email: "", phone: "", bio: "" });

  const load = async () => {
    setLoading(true);
    try { setItems(await api.adminExperts() as any); } finally { setLoading(false); }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const open = (e?: any) => {
    if (e) { setEditing(e); setForm({ name: e.name, role: e.role, specialization: e.specialization, email: e.email || "", phone: e.phone || "", bio: e.bio || "" }); }
    else { setEditing(null); setForm({ name: "", role: "CA", specialization: "", email: "", phone: "", bio: "" }); }
    setShowForm(true);
  };

  const save = async () => {
    if (!form.name || !form.specialization) return Alert.alert("Required", "Name and specialization are required");
    try {
      if (editing) await api.adminUpdateExpert(editing.id, form);
      else await api.adminCreateExpert(form);
      setShowForm(false);
      load();
    } catch (e: any) { Alert.alert("Error", e.message); }
  };

  const remove = async (id: string) => {
    try { await api.adminDeleteExpert(id); load(); } catch (e: any) { Alert.alert("Error", e.message); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="admin-experts">
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><ArrowLeft color={colors.text} size={20} /></TouchableOpacity>
        <Text style={styles.topTitle}>Experts / Staff</Text>
        <TouchableOpacity testID="add-expert" onPress={() => open()} style={styles.addBtn}>
          <Plus color="#fff" size={18} />
        </TouchableOpacity>
      </View>
      {loading ? <View style={styles.center}><ActivityIndicator color={colors.accent} /></View> : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          {items.length === 0 ? <Text style={styles.empty}>No experts yet. Tap + to add one.</Text> : null}
          {items.map((e) => (
            <View key={e.id} style={styles.card} testID={`expert-${e.id}`}>
              <View style={styles.cardLeft}>
                <View style={styles.avatar}><Award color={colors.accent} size={18} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{e.name} <Text style={styles.role}>· {e.role}</Text></Text>
                  <Text style={styles.spec}>{e.specialization}</Text>
                  <Text style={styles.contact}>{e.email}{e.phone ? ` · ${e.phone}` : ""}</Text>
                </View>
              </View>
              <View style={styles.cardRight}>
                <TouchableOpacity onPress={() => open(e)} style={styles.act}><Edit2 color={colors.text} size={14} /></TouchableOpacity>
                <TouchableOpacity testID={`delete-${e.id}`} onPress={() => remove(e.id)} style={styles.act}><Trash2 color={colors.error} size={14} /></TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      <Modal visible={showForm} animationType="slide" transparent onRequestClose={() => setShowForm(false)}>
        <Pressable style={styles.overlay} onPress={() => setShowForm(false)}>
          <Pressable style={styles.sheet}>
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>{editing ? "Edit expert" : "Add expert"}</Text>
              <TouchableOpacity onPress={() => setShowForm(false)}><X color={colors.text} size={20} /></TouchableOpacity>
            </View>
            <ScrollView>
              <Text style={styles.label}>Name *</Text>
              <TextInput style={styles.input} value={form.name} onChangeText={(t) => setForm({ ...form, name: t })} placeholder="CA Rohit Sharma" placeholderTextColor={colors.textTertiary} testID="form-name" />
              <Text style={styles.label}>Role</Text>
              <View style={styles.chips}>
                {ROLES.map((r) => (
                  <TouchableOpacity key={r} style={[styles.chip, form.role === r && styles.chipActive]} onPress={() => setForm({ ...form, role: r })}>
                    <Text style={[styles.chipText, form.role === r && styles.chipTextActive]}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>Specialization *</Text>
              <TextInput style={styles.input} value={form.specialization} onChangeText={(t) => setForm({ ...form, specialization: t })} placeholder="ITR, GST, Audit" placeholderTextColor={colors.textTertiary} testID="form-spec" />
              <Text style={styles.label}>Email</Text>
              <TextInput style={styles.input} value={form.email} onChangeText={(t) => setForm({ ...form, email: t })} keyboardType="email-address" autoCapitalize="none" placeholderTextColor={colors.textTertiary} />
              <Text style={styles.label}>Phone</Text>
              <TextInput style={styles.input} value={form.phone} onChangeText={(t) => setForm({ ...form, phone: t })} keyboardType="phone-pad" placeholderTextColor={colors.textTertiary} />
              <Text style={styles.label}>Bio</Text>
              <TextInput style={[styles.input, { height: 80 }]} value={form.bio} onChangeText={(t) => setForm({ ...form, bio: t })} multiline placeholderTextColor={colors.textTertiary} />
              <TouchableOpacity testID="save-expert" style={styles.saveBtn} onPress={save}>
                <Text style={styles.saveText}>{editing ? "Update" : "Add Expert"}</Text>
              </TouchableOpacity>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, borderBottomWidth: 1, borderColor: colors.border },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  addBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  empty: { textAlign: "center", padding: spacing.xl, color: colors.textSecondary },
  card: { flexDirection: "row", alignItems: "center", padding: spacing.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  cardLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
  name: { fontSize: 14, fontWeight: "800", color: colors.text },
  role: { color: colors.accent, fontSize: 12 },
  spec: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  contact: { fontSize: 11, color: colors.textTertiary, marginTop: 2 },
  cardRight: { flexDirection: "row", gap: 6 },
  act: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, paddingBottom: spacing.xl, maxHeight: "85%" },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md },
  sheetTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  label: { fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginTop: spacing.sm, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 12, fontSize: 14, color: colors.text },
  chips: { flexDirection: "row", gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: "700", color: colors.textSecondary },
  chipTextActive: { color: "#fff" },
  saveBtn: { height: 52, backgroundColor: colors.accent, borderRadius: radius.md, alignItems: "center", justifyContent: "center", marginTop: spacing.lg },
  saveText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
