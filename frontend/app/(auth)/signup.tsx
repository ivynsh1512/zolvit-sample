import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, useRouter } from "expo-router";
import { User, Mail, Lock, Phone, ShieldCheck, Gift, CheckCircle2 } from "lucide-react-native";
import { useAuth } from "../../src/auth";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius } from "../../src/theme";

export default function SignupScreen() {
  const router = useRouter();
  const { register, loginWithGoogle, resendVerificationEmail, refreshUser } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [showRef, setShowRef] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");

  const onSubmit = async () => {
    setError("");
    setInfo("");
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();
    if (!name.trim() || !normalizedEmail || !password) return setError("Name, email, and password are required");
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) return setError("Enter a valid email address");
    if (normalizedPhone && !/^\d{10}$/.test(normalizedPhone)) return setError("Enter a valid 10-digit phone number");
    if (password.length < 8) return setError("Password must be at least 8 characters");
    if (loading || googleLoading) return;
    setLoading(true);
    try {
      await register(name.trim(), normalizedEmail, password, normalizedPhone, referralCode.trim() || undefined);
      setVerificationSent(true);
      setInfo(`Verification email sent to ${normalizedEmail}. Please check your inbox.`);
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Signup failed"));
    } finally {
      setLoading(false);
    }
  };

  const onGoogleSignUp = async () => {
    setError("");
    if (loading || googleLoading) return;
    setGoogleLoading(true);
    try {
      const u = await loginWithGoogle();
      const isAdmin = u.role === "admin" || u.role === "super_admin";
      router.replace(isAdmin ? "/admin" : "/(tabs)/home");
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Google sign-up failed"));
    } finally {
      setGoogleLoading(false);
    }
  };

  const onResend = async () => {
    setError("");
    setInfo("");
    setLoading(true);
    try {
      await resendVerificationEmail();
      setInfo("Verification email re-sent. Please check your inbox and spam folder.");
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Could not resend verification email"));
    } finally {
      setLoading(false);
    }
  };

  const onContinueAfterVerify = async () => {
    setLoading(true);
    try {
      await refreshUser();
      router.replace("/(tabs)/home");
    } finally {
      setLoading(false);
    }
  };

  if (verificationSent) {
    return (
      <SafeAreaView style={styles.safe} testID="verify-email-screen">
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.card}>
            <View style={[styles.logoBox, { backgroundColor: colors.successSoft }]}>
              <CheckCircle2 color={colors.success} size={28} />
            </View>
            <Text style={styles.title}>Verify your email</Text>
            <Text style={styles.subtitle}>
              We sent a Firebase verification link to {email.trim().toLowerCase()}. Open the link to confirm your email address.
            </Text>
            {info ? <Text style={styles.info}>{info}</Text> : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}

            <TouchableOpacity style={styles.btn} onPress={onContinueAfterVerify} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Continue to Dashboard</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryBtn} onPress={onResend} disabled={loading}>
              <Text style={styles.secondaryBtnText}>Resend verification email</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} testID="signup-screen">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <View style={styles.brandBlock}>
              <View style={styles.logoBox}>
                <ShieldCheck color={colors.accent} size={28} strokeWidth={2.5} />
              </View>
              <Text style={styles.title}>Create account</Text>
              <Text style={styles.subtitle}>Start filing taxes & registering your business</Text>
            </View>

            <TouchableOpacity
              testID="google-signup-button"
              style={[styles.googleBtn, (loading || googleLoading) && { opacity: 0.6 }]}
              onPress={onGoogleSignUp}
              disabled={loading || googleLoading}
            >
              {googleLoading ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <>
                  <Text style={styles.googleIcon}>G</Text>
                  <Text style={styles.googleBtnText}>Continue with Google</Text>
                </>
              )}
            </TouchableOpacity>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR</Text>
              <View style={styles.dividerLine} />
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
              <TextInput testID="signup-password-input" placeholder="Password (8+ chars)" placeholderTextColor={colors.textTertiary}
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

            <TouchableOpacity testID="signup-submit-button" style={[styles.btn, (loading || googleLoading) && { opacity: 0.6 }]}
              onPress={onSubmit} disabled={loading || googleLoading}>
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
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing.md },
  card: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    backgroundColor: colors.bg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  brandBlock: { marginBottom: spacing.lg },
  logoBox: {
    width: 52, height: 52, borderRadius: radius.lg,
    backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center",
    marginBottom: spacing.sm,
  },
  title: { fontSize: 26, fontWeight: "800", color: colors.text, letterSpacing: -0.6 },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 4, lineHeight: 20 },
  googleBtn: {
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  googleIcon: { fontSize: 18, fontWeight: "800", color: "#4285F4" },
  googleBtnText: { fontSize: 15, fontWeight: "700", color: colors.text },
  dividerRow: { flexDirection: "row", alignItems: "center", marginVertical: spacing.md, gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: 11, fontWeight: "700", color: colors.textTertiary, letterSpacing: 0.8 },
  inputWrap: {
    flexDirection: "row", alignItems: "center",
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: spacing.md, marginBottom: spacing.md, gap: spacing.sm, height: 52,
  },
  input: { flex: 1, fontSize: 15, color: colors.text, height: "100%" },
  refToggle: {
    flexDirection: "row", alignItems: "center", gap: 6, padding: spacing.sm,
    backgroundColor: colors.accentSoft, borderRadius: radius.md, marginBottom: spacing.md,
    alignSelf: "flex-start",
  },
  refToggleText: { fontSize: 12, fontWeight: "700", color: colors.accentDark },
  btn: {
    height: 52, borderRadius: radius.md, backgroundColor: colors.accent,
    alignItems: "center", justifyContent: "center", marginTop: spacing.xs,
  },
  btnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  secondaryBtn: {
    height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    alignItems: "center", justifyContent: "center", marginTop: spacing.sm,
  },
  secondaryBtnText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: spacing.lg },
  footerText: { color: colors.textSecondary, fontSize: 14 },
  linkText: { color: colors.accent, fontSize: 14, fontWeight: "700" },
  error: {
    color: colors.error, backgroundColor: colors.errorSoft,
    padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md, fontSize: 13,
  },
  info: {
    color: colors.success, backgroundColor: colors.successSoft,
    padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md, fontSize: 13,
  },
});
