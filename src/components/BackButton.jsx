import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function BackButton({ fallback = "/shop", label = "Back", testid = "back-btn" }) {
  const nav = useNavigate();
  const go = () => (window.history.state?.idx > 0 ? nav(-1) : nav(fallback, { replace: true }));
  return (
    <button type="button" data-testid={testid} onClick={go}
      className="inline-flex h-10 items-center gap-1.5 rounded-xl pr-3 text-sm font-semibold text-[#353B3E] transition-colors hover:text-[#22252A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900">
      <ArrowLeft className="h-4 w-4" />{label}
    </button>
  );
}
