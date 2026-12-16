"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react";
import { LandingPage } from "./LandingPage";

const TOKEN_STORAGE_KEY = "talaan_google_id_token";

interface GoogleJwtPayload {
  email?: string;
  name?: string;
  picture?: string;
  exp?: number;
}

export interface AuthSession {
  mode: "cloud" | "local";
  email: string | null;
  name: string | null;
  picture: string | null;
  signOut: () => void;
}

const AuthContext = createContext<AuthSession>({
  mode: "local",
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

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return false;
  return payload.exp * 1000 > Date.now() + 30_000;
}

const tokenListeners = new Set<() => void>();
let cachedToken: string | null | undefined;

function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  if (cachedToken !== undefined) {
    if (cachedToken && !isTokenValid(cachedToken)) {
      cachedToken = null;
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    return cachedToken;
  }
  try {
    const raw = window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (raw && isTokenValid(raw)) {
      cachedToken = raw;
      return raw;
    }
    if (raw) {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
  cachedToken = null;
  return null;
}

function setStoredToken(token: string | null): void {
  cachedToken = token;
  if (typeof window !== "undefined") {
    try {
      if (token) {
        window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }
  tokenListeners.forEach((fn) => fn());
}

function subscribeToken(listener: () => void): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

function getServerToken(): string | null {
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
}: {
  clientId: string;
}) {
  const buttonRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!clientId) return;

    const initButton = () => {
      const gsi = window.google?.accounts?.id;
      if (!gsi || !buttonRef.current) return;
      gsi.initialize({
        client_id: clientId,
        callback: (res) => {
          if (res.credential) {
            setStoredToken(res.credential);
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
  }, [clientId]);

  return <LandingPage clientId={clientId} googleButtonRef={buttonRef} />;
}

function useGoogleConvexAuth() {
  const token = useSyncExternalStore(
    subscribeToken,
    getStoredToken,
    getServerToken
  );

  const fetchAccessToken = useCallback(async () => {
    const current = getStoredToken();
    return current ?? null;
  }, []);

  return useMemo(
    () => ({
      isLoading: false,
      isAuthenticated: Boolean(token),
      fetchAccessToken,
    }),
    [token, fetchAccessToken]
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
              {isForbidden ? "Private Ledger Access Restricted" : "Session Expired"}
            </h1>
            <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
              {isForbidden
                ? "This Google account is not allowlisted for this Talaan ledger. Sign out and choose your authorized Google account."
                : "Your Google session expired or could not reach Convex Cloud. Sign in again to continue."}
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
  const token = useSyncExternalStore(
    subscribeToken,
    getStoredToken,
    getServerToken
  );

  const signOut = useCallback(() => {
    window.google?.accounts?.id?.disableAutoSelect?.();
    setStoredToken(null);
  }, []);

  const payload = useMemo(() => (token ? decodeJwtPayload(token) : null), [token]);

  // Always show the Landing & Google Sign-In screen first by default
  if (!token) {
    return <GoogleSignInScreen clientId={googleClientId} />;
  }

  // If signed in with Google but NEXT_PUBLIC_CONVEX_URL is not configured, run in Local Mode
  if (!convexUrl) {
    return (
      <AuthContext.Provider
        value={{
          mode: "local",
          email: payload?.email ?? null,
          name: payload?.name ?? null,
          picture: payload?.picture ?? null,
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
        email: payload?.email ?? null,
        name: payload?.name ?? null,
        picture: payload?.picture ?? null,
        signOut,
      }}
    >
      <CloudSessionErrorBoundary onSignOut={signOut}>
        <ConvexProviderWithAuth client={client} useAuth={useGoogleConvexAuth}>
          {children}
        </ConvexProviderWithAuth>
      </CloudSessionErrorBoundary>
    </AuthContext.Provider>
  );
}
