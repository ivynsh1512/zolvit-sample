import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, useRouter } from "expo-router";
import { User, Mail, Lock, Phone, ShieldCheck, Gift } from "lucide-react-native";
import { useAuth } from "../../src/auth";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius } from "../../src/theme";

export default function SignupScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [showRef, setShowRef] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = async () => {
    setError("");
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();
    if (!name.trim() || !normalizedEmail || !password) return setError("Name, email, and password are required");
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) return setError("Enter a valid email address");
    if (normalizedPhone && !/^\d{10}$/.test(normalizedPhone)) return setError("Enter a valid 10-digit phone number");
    if (password.length < 8) return setError("Password must be at least 8 characters");
    setLoading(true);
    try {
      await register(name.trim(), normalizedEmail, password, normalizedPhone, referralCode.trim() || undefined);
      router.replace("/(tabs)/home");
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Signup failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} testID="signup-screen">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.brandBlock}>
            <View style={styles.logoBox}>
              <ShieldCheck color={colors.accent} size={28} strokeWidth={2.5} />
            </View>
            <Text style={styles.title}>Create account</Text>
            <Text style={styles.subtitle}>Start filing taxes & registering your business</Text>
          </View>

          <View style={styles.inputWrap}>
            <User color={colors.textSecondary} size={18} />
            <TextInput testID="signup-name-input" placeholder="Full name" placeholderTextColor={colors.textTertiary}
              style={styles.input} value={name} onChangeText={setName} />
          </View>
          <View style={styles.inputWrap}>
            <Mail color={colors.textSecondary} size={18} />
            <TextInput testID="signup-email-input" placeholder="Email" placeholderTextColor={colors.textTertiary}
              style={styles.input} autoCapitalize="none" keyboardType="email-address"
              value={email} onChangeText={setEmail} />
          </View>
          <View style={styles.inputWrap}>
            <Phone color={colors.textSecondary} size={18} />
            <TextInput testID="signup-phone-input" placeholder="Phone (optional)" placeholderTextColor={colors.textTertiary}
              style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          </View>
          <View style={styles.inputWrap}>
            <Lock color={colors.textSecondary} size={18} />
            <TextInput testID="signup-password-input" placeholder="Password (6+ chars)" placeholderTextColor={colors.textTertiary}
              style={styles.input} secureTextEntry value={password} onChangeText={setPassword} />
          </View>

          {showRef ? (
            <View style={styles.inputWrap}>
              <Gift color={colors.accent} size={18} />
              <TextInput
                testID="signup-referral-input"
                placeholder="Referral code (optional)"
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
                autoCapitalize="characters"
                value={referralCode}
                onChangeText={(t) => setReferralCode(t.toUpperCase())}
              />
            </View>
          ) : (
            <TouchableOpacity testID="toggle-referral" onPress={() => setShowRef(true)} style={styles.refToggle}>
              <Gift color={colors.accent} size={14} />
              <Text style={styles.refToggleText}>Have a referral code? Get ₹50 instant credit</Text>
            </TouchableOpacity>
          )}

          {error ? <Text style={styles.error} testID="signup-error">{error}</Text> : null}

          <TouchableOpacity testID="signup-submit-button" style={[styles.btn, loading && { opacity: 0.6 }]}
            onPress={onSubmit} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Create account</Text>}
          </TouchableOpacity>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <Link href="/(auth)/login" asChild>
              <TouchableOpacity testID="go-to-login">
                <Text style={styles.linkText}>Sign in</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.lg, paddingTop: spacing.lg },
  brandBlock: { marginBottom: spacing.lg },
  logoBox: {
    width: 56, height: 56, borderRadius: radius.lg,
    backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center",
    marginBottom: spacing.md,
  },
  title: { fontSize: 32, fontWeight: "800", color: colors.text, letterSpacing: -0.8 },
  subtitle: { fontSize: 15, color: colors.textSecondary, marginTop: 6 },
  inputWrap: {
    flexDirection: "row", alignItems: "center",
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.md, marginBottom: spacing.md, gap: spacing.sm, height: 56,
  },
  input: { flex: 1, fontSize: 15, color: colors.text, height: "100%" },
  refToggle: {
    flexDirection: "row", alignItems: "center", gap: 6, padding: spacing.sm,
    backgroundColor: colors.accentSoft, borderRadius: radius.md, marginBottom: spacing.md,
    alignSelf: "flex-start",
  },
  refToggleText: { fontSize: 12, fontWeight: "700", color: colors.accentDark },
  btn: {
    height: 56, borderRadius: radius.md, backgroundColor: colors.accent,
    alignItems: "center", justifyContent: "center", marginTop: spacing.sm,
  },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: spacing.lg },
  footerText: { color: colors.textSecondary, fontSize: 14 },
  linkText: { color: colors.accent, fontSize: 14, fontWeight: "700" },
  error: {
    color: colors.error, backgroundColor: colors.errorSoft,
    padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md, fontSize: 13,
  },
});
