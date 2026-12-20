import { initializeApp, getApps } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

export const GOOGLE_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
] as const;

const firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_OAUTH_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: "select_account" });

let isSigningIn = false;
// Keep Google OAuth access token strictly in memory (never localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export interface GoogleAuthResult {
  user: User;
  accessToken: string;
}

export function subscribeGoogleAuth(
  onSignedIn: (user: User, accessToken: string) => void,
  onSignedOut: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onSignedIn(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onSignedOut();
      }
    } else {
      cachedAccessToken = null;
      onSignedOut();
    }
  });
}

export async function signInWithGooglePopup(): Promise<GoogleAuthResult> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("missing_access_token");
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutFromGoogle(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}
