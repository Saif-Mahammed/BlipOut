import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { ToastContext } from "@/components/toast-context";
import { STORAGE_KEYS, getCurrentProductRole, normalizeRole } from "@/lib/app-config";
import { getFriendlyErrorMessage } from "@/lib/error-utils";

function iconForType(type) {
  if (type === "success") return CheckCircle2;
  if (type === "error") return AlertCircle;
  return Info;
}

function toneForType(type) {
  if (type === "success") {
    return "border-emerald-200 bg-emerald-50 text-emerald-900";
  }

  if (type === "error") {
    return "border-rose-200 bg-rose-50 text-rose-900";
  }

  return "border-[#d8dcf0] bg-white text-[#131b2e]";
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const sourceIdRef = useRef(`${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const appRole = getCurrentProductRole() || normalizeRole(safeLocalStorageGet(STORAGE_KEYS.USER_ROLE));
  const notificationChannel = `blipout:${appRole}:notifications`;
  const broadcastRef = useRef(null);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(({ message, type = "info", id }) => {
    const toastId = id || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setToasts((current) => [
      ...current,
      { id: toastId, message: getFriendlyErrorMessage(message, "Please try again."), type, appRole },
    ]);
    window.setTimeout(() => dismissToast(toastId), 4000);
    return toastId;
  }, [appRole, dismissToast]);

  useEffect(() => {
    if (typeof window === "undefined" || !("BroadcastChannel" in window)) {
      return undefined;
    }

    const channel = new BroadcastChannel(notificationChannel);
    broadcastRef.current = channel;
    channel.onmessage = (event) => {
      const payload = event.data || {};
      if (payload.sourceId === sourceIdRef.current || payload.channel !== notificationChannel) return;
      addToast(payload);
    };

    return () => {
      channel.close();
      if (broadcastRef.current === channel) {
        broadcastRef.current = null;
      }
    };
  }, [addToast, notificationChannel]);

  const showToast = useCallback(({ message, type = "info" }) => {
    const id = addToast({ message, type });
    broadcastRef.current?.postMessage({
      id,
      message,
      type,
      appRole,
      channel: notificationChannel,
      sourceId: sourceIdRef.current,
    });
  }, [addToast, appRole, notificationChannel]);

  const value = useMemo(
    () => ({ showToast, dismissToast, appRole, notificationChannel }),
    [appRole, dismissToast, notificationChannel, showToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
}

function safeLocalStorageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function ToastContainer({ toasts, onDismiss }) {
  return (
    <div className="pointer-events-none fixed left-1/2 top-4 z-[120] flex w-[min(360px,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-3 sm:bottom-4 sm:left-auto sm:right-4 sm:top-auto sm:translate-x-0">
      {toasts.map((toast) => {
        const Icon = iconForType(toast.type);
        return (
          <button
            key={toast.id}
            type="button"
            onClick={() => onDismiss(toast.id)}
            className={`pointer-events-auto flex items-start gap-3 rounded-[22px] border px-4 py-3 text-left shadow-[0_18px_42px_rgba(30,22,51,0.12)] ${toneForType(toast.type)}`}
          >
            <Icon size={18} className="mt-0.5 flex-shrink-0" />
            <span className="text-sm font-medium leading-6">{toast.message}</span>
          </button>
        );
      })}
    </div>
  );
}
