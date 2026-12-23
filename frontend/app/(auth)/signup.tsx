import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, useRouter } from "expo-router";
import { User, Mail, Lock, Phone, ShieldCheck, Gift, CheckCircle2, Eye, EyeOff } from "lucide-react-native";
import { useAuth } from "../../src/auth";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius, shadow } from "../../src/theme";

export default function SignupScreen() {
  const router = useRouter();
  const { register, loginWithGoogle, resendVerificationEmail, refreshUser } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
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
            <View style={[styles.logoBox, { backgroundColor: colors.successSoft, borderColor: colors.accentBorder }]}>
              <CheckCircle2 color={colors.success} size={24} />
            </View>
            <Text style={styles.title}>Verify your email</Text>
            <Text style={styles.subtitle}>
              We sent a Firebase verification link to {email.trim().toLowerCase()}. Open the link to confirm your email address.
            </Text>
            {info ? (
              <View style={styles.infoBox}>
                <Text style={styles.infoText}>{info}</Text>
              </View>
            ) : null}
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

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
            <View style={styles.brandRow}>
              <View style={styles.logoBox}>
                <ShieldCheck color={colors.accent} size={24} strokeWidth={2.5} />
              </View>
              <View>
                <Text style={styles.brand}>Wadhwani LegalPro</Text>
                <Text style={styles.tagline}>Tax, GST & Legal Compliance</Text>
              </View>
            </View>

            <Text style={styles.title}>Create your account</Text>
            <Text style={styles.subtitle}>Start filing taxes & registering your business in minutes</Text>

            <TouchableOpacity
              testID="google-signup-button"
              style={[styles.googleBtn, (loading || googleLoading) && { opacity: 0.6 }]}
              onPress={onGoogleSignUp}
              disabled={loading || googleLoading}
              activeOpacity={0.8}
            >
              {googleLoading ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <>
                  <View style={styles.googleBadge}>
                    <Text style={styles.googleIcon}>G</Text>
                  </View>
                  <Text style={styles.googleBtnText}>Continue with Google</Text>
                </>
              )}
            </TouchableOpacity>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>OR SIGN UP WITH EMAIL</Text>
              <View style={styles.dividerLine} />
            </View>

            <Text style={styles.fieldLabel}>Full name</Text>
            <View style={[styles.inputWrap, focused === "name" && styles.inputFocused]}>
              <User color={focused === "name" ? colors.accent : colors.textTertiary} size={18} />
              <TextInput
                testID="signup-name-input"
                placeholder="Vikram Wadhwani"
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
                value={name}
                onChangeText={setName}
                onFocus={() => setFocused("name")}
                onBlur={() => setFocused(null)}
              />
            </View>

            <Text style={styles.fieldLabel}>Email address</Text>
            <View style={[styles.inputWrap, focused === "email" && styles.inputFocused]}>
              <Mail color={focused === "email" ? colors.accent : colors.textTertiary} size={18} />
              <TextInput
                testID="signup-email-input"
                placeholder="you@company.com"
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                onFocus={() => setFocused("email")}
                onBlur={() => setFocused(null)}
              />
            </View>

            <Text style={styles.fieldLabel}>Phone (optional)</Text>
            <View style={[styles.inputWrap, focused === "phone" && styles.inputFocused]}>
              <Phone color={focused === "phone" ? colors.accent : colors.textTertiary} size={18} />
              <TextInput
                testID="signup-phone-input"
                placeholder="10-digit mobile number"
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
                onFocus={() => setFocused("phone")}
                onBlur={() => setFocused(null)}
              />
            </View>

            <Text style={styles.fieldLabel}>Password</Text>
            <View style={[styles.inputWrap, focused === "password" && styles.inputFocused]}>
              <Lock color={focused === "password" ? colors.accent : colors.textTertiary} size={18} />
              <TextInput
                testID="signup-password-input"
                placeholder="At least 8 characters"
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
                secureTextEntry={!showPass}
                value={password}
                onChangeText={setPassword}
                onFocus={() => setFocused("password")}
                onBlur={() => setFocused(null)}
              />
              <TouchableOpacity onPress={() => setShowPass((v) => !v)} hitSlop={8}>
                {showPass ? (
                  <EyeOff color={colors.textTertiary} size={18} />
                ) : (
                  <Eye color={colors.textTertiary} size={18} />
                )}
              </TouchableOpacity>
            </View>

            {showRef ? (
              <View style={[styles.inputWrap, focused === "ref" && styles.inputFocused]}>
                <Gift color={colors.accent} size={18} />
                <TextInput
                  testID="signup-referral-input"
                  placeholder="Referral code (optional)"
                  placeholderTextColor={colors.textTertiary}
                  style={styles.input}
                  autoCapitalize="characters"
                  value={referralCode}
                  onChangeText={(t) => setReferralCode(t.toUpperCase())}
                  onFocus={() => setFocused("ref")}
                  onBlur={() => setFocused(null)}
                />
              </View>
            ) : (
              <TouchableOpacity testID="toggle-referral" onPress={() => setShowRef(true)} style={styles.refToggle}>
                <Gift color={colors.accent} size={14} />
                <Text style={styles.refToggleText}>Have a referral code? Get ₹50 instant credit</Text>
              </TouchableOpacity>
            )}

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText} testID="signup-error">{error}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              testID="signup-submit-button"
              style={[styles.btn, (loading || googleLoading) && { opacity: 0.65 }]}
              onPress={onSubmit}
              disabled={loading || googleLoading}
              activeOpacity={0.85}
            >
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
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing.md, paddingVertical: spacing.xl },
  card: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    backgroundColor: colors.bg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    ...shadow.lg,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: spacing.lg },
  logoBox: {
    width: 44, height: 44, borderRadius: radius.md,
    backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentBorder,
    alignItems: "center", justifyContent: "center",
  },
  brand: { fontSize: 20, fontWeight: "800", color: colors.text, letterSpacing: -0.4 },
  tagline: { fontSize: 12, color: colors.textSecondary, fontWeight: "500" },
  title: { fontSize: 24, fontWeight: "800", color: colors.text, letterSpacing: -0.6 },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 4, marginBottom: spacing.lg, lineHeight: 20 },
  googleBtn: {
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.bg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    ...shadow.sm,
  },
  googleBadge: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: "#EFF6FF", alignItems: "center", justifyContent: "center",
  },
  googleIcon: { fontSize: 14, fontWeight: "800", color: "#2563EB" },
  googleBtnText: { fontSize: 14, fontWeight: "700", color: colors.text },
  dividerRow: { flexDirection: "row", alignItems: "center", marginVertical: spacing.md, gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: 10, fontWeight: "700", color: colors.textTertiary, letterSpacing: 0.8 },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: colors.text, marginBottom: 6 },
  inputWrap: {
    flexDirection: "row", alignItems: "center",
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bgMuted,
    borderRadius: radius.md, paddingHorizontal: 14, marginBottom: spacing.md, gap: 10, height: 48,
  },
  inputFocused: { borderColor: colors.accent, backgroundColor: colors.bg },
  input: { flex: 1, fontSize: 14, color: colors.text, height: "100%" },
  refToggle: {
    flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8,
    backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentBorder,
    borderRadius: radius.md, marginBottom: spacing.md, alignSelf: "flex-start",
  },
  refToggleText: { fontSize: 12, fontWeight: "700", color: colors.accentDark },
  btn: {
    height: 50, borderRadius: radius.md, backgroundColor: colors.accent,
    alignItems: "center", justifyContent: "center", marginTop: spacing.xs, ...shadow.md,
  },
  btnText: { color: "#fff", fontSize: 15, fontWeight: "700", letterSpacing: 0.2 },
  secondaryBtn: {
    height: 46, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong,
    alignItems: "center", justifyContent: "center", marginTop: spacing.sm,
  },
  secondaryBtnText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: spacing.lg },
  footerText: { color: colors.textSecondary, fontSize: 13 },
  linkText: { color: colors.accent, fontSize: 13, fontWeight: "700" },
  errorBox: {
    backgroundColor: colors.errorSoft, borderWidth: 1, borderColor: "#FECACA",
    padding: 12, borderRadius: radius.md, marginBottom: spacing.md,
  },
  errorText: { color: colors.error, fontSize: 13, fontWeight: "600", lineHeight: 18 },
  infoBox: {
    backgroundColor: colors.successSoft, borderWidth: 1, borderColor: colors.accentBorder,
    padding: 12, borderRadius: radius.md, marginBottom: spacing.md,
  },
  infoText: { color: colors.accentDark, fontSize: 13, fontWeight: "600", lineHeight: 18 },
});
