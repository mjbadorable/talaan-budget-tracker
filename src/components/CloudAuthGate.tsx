"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { api } from "../../convex/_generated/api";
import { LandingPage } from "./LandingPage";

const PERSISTENT_SESSION_KEY = "talaan_persistent_session_v1";

interface GoogleJwtPayload {
  email?: string;
  name?: string;
  picture?: string;
}

interface StoredSession {
  sessionToken: string;
  email: string | null;
  name: string | null;
  picture: string | null;
}

export interface AuthSession {
  mode: "cloud" | "local";
  sessionToken: string | null;
  email: string | null;
  name: string | null;
  picture: string | null;
  signOut: () => void;
}

const AuthContext = createContext<AuthSession>({
  mode: "local",
  sessionToken: null,
  email: null,
  name: null,
  picture: null,
  signOut: () => {},
});

export function useAuthSession(): AuthSession {
  return useContext(AuthContext);
}

function decodeJwtPayload(token: string): GoogleJwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(base64);
    return JSON.parse(json) as GoogleJwtPayload;
  } catch {
    return null;
  }
}

const sessionListeners = new Set<() => void>();
let cachedSession: StoredSession | null | undefined;

function getStoredSession(): StoredSession | null {
  if (typeof window === "undefined") return null;
  if (cachedSession !== undefined) return cachedSession;
  try {
    const raw = window.localStorage.getItem(PERSISTENT_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredSession>;
      if (parsed && typeof parsed.sessionToken === "string" && parsed.sessionToken.length >= 32) {
        cachedSession = {
          sessionToken: parsed.sessionToken,
          email: typeof parsed.email === "string" ? parsed.email : null,
          name: typeof parsed.name === "string" ? parsed.name : null,
          picture: typeof parsed.picture === "string" ? parsed.picture : null,
        };
        return cachedSession;
      }
      window.localStorage.removeItem(PERSISTENT_SESSION_KEY);
    }
  } catch {
    // Ignore storage read errors
  }
  cachedSession = null;
  return null;
}

function setStoredSession(session: StoredSession | null): void {
  cachedSession = session;
  if (typeof window !== "undefined") {
    try {
      if (session) {
        window.localStorage.setItem(PERSISTENT_SESSION_KEY, JSON.stringify(session));
      } else {
        window.localStorage.removeItem(PERSISTENT_SESSION_KEY);
      }
    } catch {
      // Ignore storage write errors
    }
  }
  sessionListeners.forEach((fn) => fn());
}

function subscribeSession(listener: () => void): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

function getServerSession(): StoredSession | null {
  return null;
}

let convexClientSingleton: ConvexReactClient | null = null;
function getConvexClient(url: string): ConvexReactClient {
  if (!convexClientSingleton) {
    convexClientSingleton = new ConvexReactClient(url);
  }
  return convexClientSingleton;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    auto_select?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: "outline" | "filled_black" | "filled_blue";
      size?: "large" | "medium" | "small";
      width?: number;
      text?: "signin_with" | "continue_with";
      shape?: "rectangular" | "pill";
      locale?: string;
    }
  ) => void;
  disableAutoSelect?: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

function GoogleSignInScreen({
  clientId,
  convexUrl,
}: {
  clientId: string;
  convexUrl: string;
}) {
  const buttonRef = useRef<HTMLDivElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      setErrorMsg(null);
      const payload = decodeJwtPayload(credential);
      if (!convexUrl) {
        // Local-only fallback session if no Convex URL is configured
        const fallbackToken = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`.padEnd(40, "0");
        setStoredSession({
          sessionToken: fallbackToken,
          email: payload?.email ?? null,
          name: payload?.name ?? null,
          picture: payload?.picture ?? null,
        });
        return;
      }

      setSigningIn(true);
      try {
        const client = getConvexClient(convexUrl);
        client.setAuth(async () => credential);
        const result = await client.mutation(api.ledger.createPersistentSession, {});
        client.clearAuth();
        setStoredSession({
          sessionToken: result.sessionToken,
          email: result.email ?? payload?.email ?? null,
          name: payload?.name ?? null,
          picture: payload?.picture ?? null,
        });
      } catch (err) {
        const msg =
          err instanceof Error && err.message.toLowerCase().includes("forbidden")
            ? "Access restricted: this Google account is not allowlisted for this Talaan ledger."
            : "Sign-in failed. Please try again.";
        setErrorMsg(msg);
      } finally {
        setSigningIn(false);
      }
    },
    [convexUrl]
  );

  useEffect(() => {
    if (!clientId) return;

    const initButton = () => {
      const gsi = window.google?.accounts?.id;
      if (!gsi || !buttonRef.current) return;
      gsi.initialize({
        client_id: clientId,
        callback: (res) => {
          if (res.credential) {
            void handleGoogleCredential(res.credential);
          }
        },
      });
      buttonRef.current.innerHTML = "";
      gsi.renderButton(buttonRef.current, {
        theme: "outline",
        size: "large",
        width: 280,
        text: "continue_with",
        shape: "rectangular",
        locale: "en",
      });
    };

    if (window.google?.accounts?.id) {
      initButton();
      return;
    }

    const scriptSrc = "https://accounts.google.com/gsi/client?hl=en";
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${scriptSrc}"]`
    );
    if (existingScript) {
      existingScript.addEventListener("load", initButton);
      return () => existingScript.removeEventListener("load", initButton);
    }

    const script = document.createElement("script");
    script.src = scriptSrc;
    script.async = true;
    script.defer = true;
    script.addEventListener("load", initButton);
    document.head.appendChild(script);
    return () => script.removeEventListener("load", initButton);
  }, [clientId, handleGoogleCredential]);

  return (
    <div className="relative">
      {signingIn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-xs font-medium shadow-lg">
            Signing you in &amp; activating persistent session...
          </div>
        </div>
      )}
      {errorMsg && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-sm rounded-xl border border-rose-500/40 bg-[var(--surface)] px-4 py-2.5 text-xs text-rose-600 dark:text-rose-400 shadow-lg">
          {errorMsg}
        </div>
      )}
      <LandingPage clientId={clientId} googleButtonRef={buttonRef} />
    </div>
  );
}

class CloudSessionErrorBoundary extends React.Component<
  { onSignOut: () => void; children: React.ReactNode },
  { errorMessage: string | null }
> {
  constructor(props: { onSignOut: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { errorMessage: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { errorMessage: error?.message || "Session error" };
  }

  render() {
    if (this.state.errorMessage) {
      const isForbidden = this.state.errorMessage.toLowerCase().includes("forbidden");
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--fg)] px-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4 shadow-xs">
            <h1 className="text-base font-semibold tracking-tight">
              {isForbidden ? "Private Ledger Access Restricted" : "Session Revoked"}
            </h1>
            <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
              {isForbidden
                ? "This Google account is not allowlisted for this Talaan ledger. Sign out and choose your authorized Google account."
                : "Your session was signed out or could not reach Convex Cloud. Sign in again to continue."}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ errorMessage: null });
                this.props.onSignOut();
              }}
              className="w-full rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] py-2.5 text-sm font-medium"
            >
              Sign in again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function CloudAuthGate({ children }: { children: React.ReactNode }) {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim() ?? "";
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";
  const session = useSyncExternalStore(
    subscribeSession,
    getStoredSession,
    getServerSession
  );

  const signOut = useCallback(() => {
    window.google?.accounts?.id?.disableAutoSelect?.();
    const current = getStoredSession();
    if (convexUrl && current?.sessionToken) {
      const client = getConvexClient(convexUrl);
      void client
        .mutation(api.ledger.revokePersistentSession, {
          sessionToken: current.sessionToken,
        })
        .catch(() => {});
    }
    setStoredSession(null);
  }, [convexUrl]);

  // Always show the Landing & Google Sign-In screen until signed in once
  if (!session) {
    return (
      <GoogleSignInScreen clientId={googleClientId} convexUrl={convexUrl} />
    );
  }

  if (!convexUrl) {
    return (
      <AuthContext.Provider
        value={{
          mode: "local",
          sessionToken: session.sessionToken,
          email: session.email,
          name: session.name,
          picture: session.picture,
          signOut,
        }}
      >
        {children}
      </AuthContext.Provider>
    );
  }

  const client = getConvexClient(convexUrl);

  return (
    <AuthContext.Provider
      value={{
        mode: "cloud",
        sessionToken: session.sessionToken,
        email: session.email,
        name: session.name,
        picture: session.picture,
        signOut,
      }}
    >
      <CloudSessionErrorBoundary onSignOut={signOut}>
        <ConvexProvider client={client}>{children}</ConvexProvider>
      </CloudSessionErrorBoundary>
    </AuthContext.Provider>
  );
}
