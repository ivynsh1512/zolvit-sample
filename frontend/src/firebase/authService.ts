import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type UserCredential,
} from "firebase/auth";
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

export async function sendFirebaseVerification(): Promise<void> {
  if (firebaseAuth.currentUser && !firebaseAuth.currentUser.emailVerified) {
    await sendEmailVerification(firebaseAuth.currentUser);
  }
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(firebaseAuth, email.trim().toLowerCase());
}

export async function signOutFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}
