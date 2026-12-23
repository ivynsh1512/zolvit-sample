import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { onIdTokenChanged, type User as FirebaseUser } from "firebase/auth";
import { api } from "../api";
import type { User } from "../types";
import {
  registerWithEmail,
  sendFirebasePasswordReset,
  sendFirebaseVerification,
  signInWithEmail,
  signInWithGoogle,
  signOutFirebase,
} from "./authService";
import type { AuthState } from "./authTypes";
import { firebaseAuth, initWebAnalyticsIfSupported } from "./firebase";

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void initWebAnalyticsIfSupported();

    const unsub = onIdTokenChanged(firebaseAuth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const synced = await api.syncFirebaseUser({});
        setUser(synced);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    await signInWithEmail(email, password);
    const synced = await api.syncFirebaseUser({});
    setUser(synced);
    return synced;
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<User> => {
    const cred = await signInWithGoogle();
    const synced = await api.syncFirebaseUser({
      name: cred.user.displayName || undefined,
    });
    setUser(synced);
    return synced;
  }, []);

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      phone?: string,
      referral_code?: string
    ): Promise<User> => {
      const cred = await registerWithEmail(name, email, password);
      const synced = await api.syncFirebaseUser({
        name: name.trim(),
        phone: phone?.trim() || "",
        referral_code: referral_code?.trim() || undefined,
      });
      setUser(synced);
      await sendFirebaseVerification(cred.user);
      return synced;
    },
    []
  );

  const refreshUser = useCallback(async (): Promise<void> => {
    if (!firebaseAuth.currentUser) {
      setUser(null);
      return;
    }
    try {
      await firebaseAuth.currentUser.reload();
      await firebaseAuth.currentUser.getIdToken(true);
      const synced = await api.syncFirebaseUser({});
      setUser(synced);
    } catch {
      await signOutFirebase();
      setUser(null);
    }
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    await signOutFirebase();
    setUser(null);
  }, []);

  const sendPasswordReset = useCallback(async (email: string): Promise<void> => {
    await sendFirebasePasswordReset(email);
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<void> => {
    if (firebaseAuth.currentUser) {
      await firebaseAuth.currentUser.reload();
      await sendFirebaseVerification(firebaseAuth.currentUser);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        loading,
        login,
        loginWithGoogle,
        register,
        logout,
        refreshUser,
        sendPasswordReset,
        resendVerificationEmail,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
