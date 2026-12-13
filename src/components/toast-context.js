import { createContext, useContext } from "react";
import { toast } from "sonner";

export const ToastContext = createContext(null);

const fallbackToast = {
  showToast: ({ message, type = "info" } = {}) => {
    if (!message) return;
    if (type === "error") toast.error(message);
    else if (type === "success") toast.success(message);
    else toast(message);
  },
};

export function useToast() {
  const context = useContext(ToastContext);
  return context || fallbackToast;
}
