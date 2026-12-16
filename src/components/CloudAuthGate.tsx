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

const TOKEN_STORAGE_KEY = "talaan_google_id_token";

interface GoogleJwtPayload {
  email?: string;
  name?: string;
  exp?: number;
}

export interface AuthSession {
  mode: "cloud" | "local";
  email: string | null;
  name: string | null;
  signOut: () => void;
}

const AuthContext = createContext<AuthSession>({
  mode: "local",
  email: null,
  name: null,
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
      });
    };

    if (window.google?.accounts?.id) {
      initButton();
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existingScript) {
      existingScript.addEventListener("load", initButton);
      return () => existingScript.removeEventListener("load", initButton);
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.addEventListener("load", initButton);
    document.head.appendChild(script);
    return () => script.removeEventListener("load", initButton);
  }, [clientId]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--fg)] px-4">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center font-bold text-base">
            T
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight leading-none">
              Talaan
            </h1>
            <p className="text-xs text-[var(--fg-muted)] mt-1">
              Private Loan & Budget Ledger
            </p>
          </div>
        </div>

        <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
          Sign in with your allowlisted Google account to sync your loans,
          credit cards, and reports across phone and laptop via Convex Cloud.
        </p>

        {clientId ? (
          <div className="flex justify-center py-2">
            <div ref={buttonRef} />
          </div>
        ) : (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
            Missing <code>NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> in{" "}
            <code>.env.local</code>. Add it and restart the dev server.
          </div>
        )}

        <p className="text-[11px] text-[var(--fg-muted)] text-center truncate">
          Endpoint: {convexUrl.replace(/^https?:\/\//, "")}
        </p>
      </div>
    </div>
  );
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

  // No Convex URL configured -> run seamlessly in Local Mode
  if (!convexUrl) {
    return (
      <AuthContext.Provider
        value={{ mode: "local", email: null, name: null, signOut }}
      >
        {children}
      </AuthContext.Provider>
    );
  }

  if (!token) {
    return (
      <GoogleSignInScreen clientId={googleClientId} convexUrl={convexUrl} />
    );
  }

  const client = getConvexClient(convexUrl);

  return (
    <AuthContext.Provider
      value={{
        mode: "cloud",
        email: payload?.email ?? null,
        name: payload?.name ?? null,
        signOut,
      }}
    >
      <ConvexProviderWithAuth client={client} useAuth={useGoogleConvexAuth}>
        {children}
      </ConvexProviderWithAuth>
    </AuthContext.Provider>
  );
}
