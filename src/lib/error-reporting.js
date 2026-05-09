import { env } from "@/lib/env";
import { STORAGE_KEYS } from "@/lib/app-config";

const MAX_MESSAGE_LENGTH = 800;
const MAX_STACK_LENGTH = 4000;
const DEDUPE_WINDOW_MS = 10000;
const sentRecently = new Map();

function trim(value, maxLength) {
  return String(value || "").slice(0, maxLength);
}

function getRoute() {
  if (typeof window === "undefined") return "";
  return `${window.location.pathname}${window.location.search}`;
}

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function getUserAgent() {
  try {
    return navigator.userAgent;
  } catch {
    return "";
  }
}

function readStoredSnapshot() {
  try {
    const raw = safeStorageGet(STORAGE_KEYS.AUTH_SNAPSHOT);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function buildPayload(error, context = {}) {
  const snapshot = readStoredSnapshot();
  const message =
    error?.message ||
    context.message ||
    (typeof error === "string" ? error : "Frontend error");
  const stack = error?.stack || context.stack || "";

  return {
    source: context.source || "frontend",
    message: trim(message, MAX_MESSAGE_LENGTH),
    stack: trim(stack, MAX_STACK_LENGTH),
    route: context.route || getRoute(),
    componentStack: trim(context.componentStack || "", MAX_STACK_LENGTH),
    severity: context.severity || "medium",
    userRole: safeStorageGet(STORAGE_KEYS.USER_ROLE) || snapshot?.role || null,
    userId: snapshot?.id || null,
    metadata: {
      code: error?.code || context.code || null,
      status: error?.status || context.status || null,
      requestId: error?.requestId || context.requestId || null,
      userAgent: getUserAgent(),
    },
  };
}

export function reportFrontendError(error, context = {}) {
  if (typeof window === "undefined") return;

  const status = Number(error?.status || context.status || 0);
  if (context.source === "api_error" && status && status < 500) {
    return;
  }

  const payload = buildPayload(error, context);
  const key = `${payload.source}:${payload.message}:${payload.route}`;
  const now = Date.now();
  if (sentRecently.get(key) && now - sentRecently.get(key) < DEDUPE_WINDOW_MS) {
    return;
  }
  sentRecently.set(key, now);

  const body = JSON.stringify(payload);
  const url = `${env.apiUrl}/api/v1/public/error-report`;

  if (navigator.sendBeacon) {
    try {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(url, blob)) return;
    } catch {
      // Fall back to fetch below.
    }
  }

  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

export function installGlobalErrorReporting() {
  if (typeof window === "undefined" || window.__blipoutErrorReportingInstalled) {
    return;
  }

  window.__blipoutErrorReportingInstalled = true;

  window.addEventListener("error", (event) => {
    reportFrontendError(event.error || event.message, {
      source: "window_error",
      message: event.message,
      route: getRoute(),
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    reportFrontendError(reason instanceof Error ? reason : String(reason || "Unhandled promise rejection"), {
      source: "unhandled_rejection",
      route: getRoute(),
    });
  });
}
