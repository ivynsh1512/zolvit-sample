import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, useRouter } from "expo-router";
import { ShieldCheck, Mail, Lock, ArrowRight, Eye, EyeOff } from "lucide-react-native";
import { useAuth } from "../../src/auth";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius, shadow } from "../../src/theme";

export default function LoginScreen() {
  const router = useRouter();
  const { login, loginWithGoogle, sendPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [focused, setFocused] = useState<"email" | "password" | null>(null);
  const [resetMode, setResetMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const routeAfterAuth = (role: string) => {
    const isAdmin = role === "admin" || role === "super_admin";
    router.replace(isAdmin ? "/admin" : "/(tabs)/home");
  };

  const onEmailLogin = async () => {
    setError("");
    setInfo("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) return setError("Email and password are required");
    if (loading || googleLoading) return;
    setLoading(true);
    try {
      const u = await login(normalizedEmail, password);
      routeAfterAuth(u.role);
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Sign in failed"));
    } finally {
      setLoading(false);
    }
  };

  const onGoogleSignIn = async () => {
    setError("");
    setInfo("");
    if (loading || googleLoading) return;
    setGoogleLoading(true);
    try {
      const u = await loginWithGoogle();
      routeAfterAuth(u.role);
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Google sign-in failed"));
    } finally {
      setGoogleLoading(false);
    }
  };

  const onPasswordReset = async () => {
    setError("");
    setInfo("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return setError("Enter a valid email address");
    }
    if (loading) return;
    setLoading(true);
    try {
      await sendPasswordReset(normalizedEmail);
      setInfo("Password reset link sent. Check your inbox (and spam folder).");
      setResetMode(false);
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Could not send password reset email"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} testID="login-screen">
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

            <Text style={styles.title}>{resetMode ? "Reset your password" : "Welcome back"}</Text>
            <Text style={styles.subtitle}>
              {resetMode
                ? "Enter your email to receive a secure Firebase reset link"
                : "Sign in to manage your filings, documents, and orders"}
            </Text>

            {!resetMode ? (
              <>
                <TouchableOpacity
                  testID="google-signin-button"
                  style={[styles.googleBtn, (loading || googleLoading) && { opacity: 0.6 }]}
                  onPress={onGoogleSignIn}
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
                  <Text style={styles.dividerText}>OR CONTINUE WITH EMAIL</Text>
                  <View style={styles.dividerLine} />
                </View>
              </>
            ) : null}

            <Text style={styles.fieldLabel}>Email address</Text>
            <View style={[styles.inputWrap, focused === "email" && styles.inputFocused]}>
              <Mail color={focused === "email" ? colors.accent : colors.textTertiary} size={18} />
              <TextInput
                testID="login-email-input"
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

            {!resetMode ? (
              <>
                <View style={styles.labelRow}>
                  <Text style={styles.fieldLabel}>Password</Text>
                  <TouchableOpacity
                    testID="toggle-password-reset"
                    onPress={() => {
                      setError("");
                      setInfo("");
                      setResetMode(true);
                    }}
                  >
                    <Text style={styles.forgotText}>Forgot password?</Text>
                  </TouchableOpacity>
                </View>
                <View style={[styles.inputWrap, focused === "password" && styles.inputFocused]}>
                  <Lock color={focused === "password" ? colors.accent : colors.textTertiary} size={18} />
                  <TextInput
                    testID="login-password-input"
                    placeholder="Enter your password"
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
              </>
            ) : null}

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}
            {info ? (
              <View style={styles.infoBox}>
                <Text style={styles.infoText}>{info}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              testID="login-submit-button"
              style={[styles.btn, (loading || googleLoading) && { opacity: 0.65 }]}
              onPress={resetMode ? onPasswordReset : onEmailLogin}
              disabled={loading || googleLoading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnText}>{resetMode ? "Send Reset Link" : "Sign In"}</Text>
              )}
            </TouchableOpacity>

            {resetMode ? (
              <TouchableOpacity
                onPress={() => {
                  setError("");
                  setInfo("");
                  setResetMode(false);
                }}
                style={{ alignSelf: "center", marginTop: spacing.md }}
              >
                <Text style={styles.linkText}>Back to sign in</Text>
              </TouchableOpacity>
            ) : null}

            <View style={styles.footer}>
              <Text style={styles.footerText}>New to Wadhwani LegalPro? </Text>
              <Link href="/(auth)/signup" asChild>
                <TouchableOpacity testID="go-to-signup">
                  <Text style={styles.linkText}>Create an account</Text>
                </TouchableOpacity>
              </Link>
            </View>

            <TouchableOpacity
              testID="browse-services-public"
              style={styles.browseBtn}
              onPress={() => router.push("/(tabs)/home")}
            >
              <Text style={styles.browseBtnText}>Explore services without signing in</Text>
              <ArrowRight size={15} color={colors.textSecondary} />
            </TouchableOpacity>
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
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: "center",
    justifyContent: "center",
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
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  googleIcon: { fontSize: 14, fontWeight: "800", color: "#2563EB" },
  googleBtnText: { fontSize: 14, fontWeight: "700", color: colors.text },
  dividerRow: { flexDirection: "row", alignItems: "center", marginVertical: spacing.md, gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: 10, fontWeight: "700", color: colors.textTertiary, letterSpacing: 0.8 },
  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: colors.text, marginBottom: 6 },
  forgotText: { fontSize: 12, fontWeight: "700", color: colors.accent, marginBottom: 6 },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.bgMuted,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    marginBottom: spacing.md,
    gap: 10,
    height: 48,
  },
  inputFocused: {
    borderColor: colors.accent,
    backgroundColor: colors.bg,
  },
  input: { flex: 1, fontSize: 14, color: colors.text, height: "100%" },
  btn: {
    height: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
    ...shadow.md,
  },
  btnText: { color: colors.primaryFg, fontSize: 15, fontWeight: "700", letterSpacing: 0.2 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: spacing.lg },
  footerText: { color: colors.textSecondary, fontSize: 13 },
  linkText: { color: colors.accent, fontSize: 13, fontWeight: "700" },
  errorBox: {
    backgroundColor: colors.errorSoft,
    borderWidth: 1,
    borderColor: "#FECACA",
    padding: 12,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  errorText: { color: colors.error, fontSize: 13, fontWeight: "600", lineHeight: 18 },
  infoBox: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    padding: 12,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  infoText: { color: colors.accentDark, fontSize: 13, fontWeight: "600", lineHeight: 18 },
  browseBtn: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  browseBtnText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
});
