import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { auth, isFirebaseConfigured } from "./firebase";

const DEMO_EMAIL = import.meta.env.VITE_ADMIN_EMAIL ?? "admin001@bartending.local";
const DEMO_PASSWORD = import.meta.env.VITE_ADMIN_PASSWORD ?? "Pour@123";

// Keeps admin mode in sync with Firebase Auth so refreshes preserve a valid login.
export function watchAdminSession(callback) {
  if (!isFirebaseConfigured || !auth) {
    callback(null);
    return () => {};
  }

  return onAuthStateChanged(auth, (user) => {
    callback(user ? { email: user.email ?? "admin" } : null);
  });
}

// Signs admins in with Firebase email/password; falls back to demo credentials for local-only previews.
export async function signInAdmin(email, password) {
  if (!isFirebaseConfigured || !auth) {
    if (email.trim().toLowerCase() === DEMO_EMAIL.toLowerCase() && password === DEMO_PASSWORD) {
      return { email: DEMO_EMAIL };
    }

    throw new Error("Invalid demo admin credentials.");
  }

  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);

  return {
    email: credential.user.email ?? email.trim(),
  };
}

// Ends the Firebase Auth session and lets the UI return to employee-only browsing.
export async function signOutAdmin() {
  if (isFirebaseConfigured && auth) {
    await signOut(auth);
  }
}

export const demoAdminCredentials = {
  email: DEMO_EMAIL,
  password: DEMO_PASSWORD,
};
