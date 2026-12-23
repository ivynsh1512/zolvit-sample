import type { User as FirebaseUser } from "firebase/auth";
import type { User } from "../types";

export type AuthState = {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  loginWithGoogle: () => Promise<User>;
  register: (
    name: string,
    email: string,
    password: string,
    phone?: string,
    referral_code?: string
  ) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
};
