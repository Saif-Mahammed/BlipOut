import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/index.css";
import App from "@/App";
import { reportFrontendError } from "@/lib/api";

// Keep React stable when Google Translate rewrites text nodes
const rm = Node.prototype.removeChild;
Node.prototype.removeChild = function (c) { return c.parentNode === this ? rm.call(this, c) : c; };
const ins = Node.prototype.insertBefore;
Node.prototype.insertBefore = function (n, r) { return r && r.parentNode !== this ? ins.call(this, n, null) : ins.call(this, n, r); };

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  },
});

const root = ReactDOM.createRoot(document.getElementById("root"));
window.addEventListener("error", (event) => {
  reportFrontendError({ message: event.message, stack: event.error?.stack, source: "window-error" });
});
window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason;
  reportFrontendError({ message: reason?.message || String(reason || "Unhandled promise rejection"),
    stack: reason?.stack, source: "unhandled-rejection" });
});

class AppErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error) {
    reportFrontendError({ message: error?.message || "React render failed", stack: error?.stack,
      source: "react-error-boundary", severity: "critical" });
  }

  render() {
    if (this.state.failed) return <main role="alert" className="mx-auto max-w-xl px-6 py-20 text-center text-[#353B3E]">
      <h1 className="text-xl font-semibold">We hit a snag</h1>
      <p className="mt-2 text-sm">The issue has been reported. Reload the page to try again.</p>
      <button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-full bg-[#22252A] px-4 py-2 text-sm font-semibold text-[#F7F8F7]">Reload</button>
    </main>;
    return this.props.children;
  }
}

root.render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AppErrorBoundary><App /></AppErrorBoundary>
    </QueryClientProvider>
  </React.StrictMode>,
);
