import axios, { type AxiosRequestConfig } from "axios";
import { toast } from "react-toastify";

const AUTH_SESSION_KEY = "proteinbay-authenticated";
const PENDING_AUTH_ACTION_KEY = "proteinbay-pending-auth-action";
const API_URL = process.env.NEXT_PUBLIC_API_URL;
let refreshPromise: Promise<boolean> | null = null;
let authCheckPromise: Promise<boolean> | null = null;
let interceptorInstalled = false;
export type AuthStatus = "initializing" | "authenticated" | "unauthenticated";
let authStatus: AuthStatus = "initializing";

type RetriableRequestConfig = AxiosRequestConfig & { _authRetry?: boolean };

export type PendingAuthAction =
  | {
      kind: "cart";
      productVariantId: string;
      quantity: number;
      mode: "add" | "set";
      cartItemId?: string;
      returnTo: string;
    }
  | {
      kind: "wishlist";
      subProductId: string;
      returnTo: string;
    }
  | {
      kind: "navigate";
      returnTo: string;
    };

type ClientRouter = {
  push: (href: string) => void;
};

export const hasAuthSession = () =>
  typeof window !== "undefined" &&
  window.localStorage.getItem(AUTH_SESSION_KEY) === "true";

export const getAuthStatus = () => authStatus;

const setAuthStatus = (status: AuthStatus, notify = false) => {
  const changed = authStatus !== status;
  authStatus = status;
  if (notify && changed && typeof window !== "undefined") {
    window.dispatchEvent(new Event("authChanged"));
  }
};

export const markAuthenticated = () => {
  setAuthStatus("authenticated", true);
  window.localStorage.setItem(AUTH_SESSION_KEY, "true");
};

export const clearAuthSession = () => {
  setAuthStatus("unauthenticated", true);
  window.localStorage.removeItem(AUTH_SESSION_KEY);
};

const setUnauthenticatedSilently = () => {
  setAuthStatus("unauthenticated");
  if (typeof window !== "undefined") window.localStorage.removeItem(AUTH_SESSION_KEY);
};

export const refreshAuthSession = async (): Promise<boolean> => {
  if (refreshPromise) return refreshPromise;
  refreshPromise = axios
    .post(`${API_URL}/auth/refresh`, {}, { withCredentials: true })
    .then((response) => Boolean(response.data?.success))
    .catch(() => false)
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
};

const isAuthenticationEndpoint = (url?: string) =>
  Boolean(url && /\/auth\/(customer|admin|exists|refresh|logout|profile)/.test(url));

const isProtectedEndpoint = (url?: string) =>
  Boolean(url && /\/(address|cart|wishlist|orders|referrals)(\/|$)/.test(url));

const installRefreshInterceptor = () => {
  if (interceptorInstalled) return;
  interceptorInstalled = true;
  axios.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      if (!axios.isAxiosError(error) || error.response?.status !== 401) {
        return Promise.reject(error);
      }
      const config = error.config as RetriableRequestConfig | undefined;
      if (!config || config._authRetry || isAuthenticationEndpoint(config.url) || !isProtectedEndpoint(config.url)) {
        return Promise.reject(error);
      }
      if (!(await refreshAuthSession())) {
        clearAuthSession();
        return Promise.reject(error);
      }
      config._authRetry = true;
      return axios(config);
    },
  );
};

export const checkAuthSession = async () => {
  if (authCheckPromise) return authCheckPromise;
  authCheckPromise = (async () => {
    setAuthStatus("initializing");
    try {
      await axios.get(`${API_URL}/auth/profile`, { withCredentials: true });
      setAuthStatus("authenticated");
      if (typeof window !== "undefined") window.localStorage.setItem(AUTH_SESSION_KEY, "true");
      return true;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        if (await refreshAuthSession()) {
          try {
            await axios.get(`${API_URL}/auth/profile`, { withCredentials: true });
            setAuthStatus("authenticated");
            if (typeof window !== "undefined") window.localStorage.setItem(AUTH_SESSION_KEY, "true");
            return true;
          } catch {
            // The refresh session may have been revoked between requests.
          }
        }
        setUnauthenticatedSilently();
        return false;
      }
      throw error;
    }
  })().finally(() => {
    authCheckPromise = null;
  });
  return authCheckPromise;
};

installRefreshInterceptor();

export const currentReturnPath = () =>
  `${window.location.pathname}${window.location.search}`;

export const requireAuthentication = async (
  router: ClientRouter,
  action: PendingAuthAction,
  onVerificationError?: () => void,
): Promise<boolean> => {
  try {
    if (await checkAuthSession()) {
      return true;
    }
  } catch {
    onVerificationError?.();
    toast.error("Unable to verify your login. Please try again.");
    return false;
  }

  window.sessionStorage.setItem(
    PENDING_AUTH_ACTION_KEY,
    JSON.stringify(action),
  );
  router.push("/auth/login");
  return false;
};

export const redirectToLogin = (
  router: ClientRouter,
  action: PendingAuthAction,
) => {
  clearAuthSession();
  window.sessionStorage.setItem(
    PENDING_AUTH_ACTION_KEY,
    JSON.stringify(action),
  );
  router.push("/auth/login");
};

export const consumePendingAuthAction = (): PendingAuthAction | null => {
  const serializedAction = window.sessionStorage.getItem(
    PENDING_AUTH_ACTION_KEY,
  );
  window.sessionStorage.removeItem(PENDING_AUTH_ACTION_KEY);

  if (!serializedAction) {
    return null;
  }

  const action: unknown = JSON.parse(serializedAction);
  if (!action || typeof action !== "object") {
    throw new Error("Saved login action is invalid.");
  }

  const pendingAction = action as Partial<PendingAuthAction>;
  if (
    pendingAction.kind === "cart" &&
    typeof pendingAction.productVariantId === "string" &&
    typeof pendingAction.quantity === "number" &&
    (pendingAction.mode === "add" || pendingAction.mode === "set") &&
    (pendingAction.cartItemId === undefined ||
      typeof pendingAction.cartItemId === "string") &&
    typeof pendingAction.returnTo === "string"
  ) {
    return pendingAction as PendingAuthAction;
  }

  if (
    pendingAction.kind === "wishlist" &&
    typeof pendingAction.subProductId === "string" &&
    typeof pendingAction.returnTo === "string"
  ) {
    return pendingAction as PendingAuthAction;
  }

  if (
    pendingAction.kind === "navigate" &&
    typeof pendingAction.returnTo === "string" &&
    pendingAction.returnTo.startsWith("/") &&
    !pendingAction.returnTo.startsWith("//")
  ) {
    return pendingAction as PendingAuthAction;
  }

  throw new Error("Saved login action is invalid.");
};

export const getSafeReturnPath = (path: string | undefined) => {
  if (!path || !path.startsWith("/") || path.startsWith("//")) {
    return "/home";
  }

  const pathname = path.split(/[?#]/, 1)[0];
  return pathname === "/auth/login" || pathname === "/auth/signup" ? "/home" : path;
};
