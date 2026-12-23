import React, {
  createContext,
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

  const login = async (email: string, password: string): Promise<User> => {
    await signInWithEmail(email, password);
    const synced = await api.syncFirebaseUser({});
    setUser(synced);
    return synced;
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    phone?: string,
    referral_code?: string
  ): Promise<User> => {
    await registerWithEmail(name, email, password);
    const synced = await api.syncFirebaseUser({
      name: name.trim(),
      phone: phone?.trim() || "",
      referral_code: referral_code?.trim() || undefined,
    });
    setUser(synced);
    try {
      await api.sendVerificationEmail();
    } catch {
      await sendFirebaseVerification();
    }
    return synced;
  };

  const refreshUser = async (): Promise<void> => {
    if (!firebaseAuth.currentUser) {
      setUser(null);
      return;
    }
    try {
      await firebaseAuth.currentUser.getIdToken(true);
      const me = await api.me();
      setUser(me);
    } catch {
      await signOutFirebase();
      setUser(null);
    }
  };

  const logout = async (): Promise<void> => {
    await signOutFirebase();
    setUser(null);
  };

  const sendPasswordReset = async (email: string): Promise<void> => {
    try {
      await api.requestPasswordReset(email);
    } catch {
      await sendFirebasePasswordReset(email);
    }
  };

  const resendVerificationEmail = async (): Promise<void> => {
    try {
      await api.sendVerificationEmail();
    } catch {
      await sendFirebaseVerification();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        loading,
        login,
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
