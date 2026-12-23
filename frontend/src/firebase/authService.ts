import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User as FirebaseUser,
  type UserCredential,
} from "firebase/auth";
import { Platform } from "react-native";
import { firebaseAuth } from "./firebase";

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  const current = firebaseAuth.currentUser;
  if (!current) return null;
  return current.getIdToken(forceRefresh);
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<UserCredential> {
  return signInWithEmailAndPassword(firebaseAuth, email.trim().toLowerCase(), password);
}

export async function signInWithGoogle(): Promise<UserCredential> {
  if (Platform.OS !== "web") {
    throw new Error("Google Sign-In is currently available on the web app. Please use email and password on mobile.");
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    return await signInWithPopup(firebaseAuth, provider);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "auth/popup-blocked") {
      await signInWithRedirect(firebaseAuth, provider);
      throw new Error("Redirecting to Google sign-in...");
    }
    throw err;
  }
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string
): Promise<UserCredential> {
  const cred = await createUserWithEmailAndPassword(
    firebaseAuth,
    email.trim().toLowerCase(),
    password
  );
  if (name.trim()) {
    await updateProfile(cred.user, { displayName: name.trim() });
  }
  return cred;
}

export async function sendFirebaseVerification(targetUser?: FirebaseUser | null): Promise<void> {
  const user = targetUser || firebaseAuth.currentUser;
  if (!user || user.emailVerified) return;
  if (Platform.OS === "web" && typeof window !== "undefined") {
    await sendEmailVerification(user, {
      url: `${window.location.origin}/login`,
      handleCodeInApp: false,
    });
  } else {
    await sendEmailVerification(user);
  }
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    await sendPasswordResetEmail(firebaseAuth, email.trim().toLowerCase(), {
      url: `${window.location.origin}/login`,
      handleCodeInApp: false,
    });
  } else {
    await sendPasswordResetEmail(firebaseAuth, email.trim().toLowerCase());
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}
