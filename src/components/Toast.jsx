import React, { useCallback, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { ToastContext } from "@/components/toast-context";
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

  return "border-[#d8dcf0] bg-white text-[#1e1633]";
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(({ message, type = "info" }) => {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setToasts((current) => [
      ...current,
      { id, message: getFriendlyErrorMessage(message, "Please try again."), type },
    ]);
    window.setTimeout(() => dismissToast(id), 4000);
  }, [dismissToast]);

  const value = useMemo(() => ({ showToast, dismissToast }), [dismissToast, showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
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
