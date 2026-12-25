import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/api";

export default function useLoad(fn, deps, enabled = true, pollMs = 0) {
  const [state, setState] = useState({ loading: enabled, error: null, data: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) { setState({ loading: false, error: null, data: null }); return; }
    let live = true;
    let pending = false;
    const run = (silent) => {
      if (pending) return;
      pending = true;
      if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
      fn().then((data) => live && setState({ loading: false, error: null, data }))
        .catch((e) => live && setState((s) => ({ loading: false, error: errorMessage(e), data: silent ? s.data : null })))
        .finally(() => { pending = false; });
    };
    run(false);
    const t = pollMs ? setInterval(() => run(true), pollMs) : null;
    return () => { live = false; if (t) clearInterval(t); };
  }, [...deps, tick, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: () => setTick((t) => t + 1), setData: (u) => setState((s) => ({ ...s, data: typeof u === "function" ? u(s.data) : u })) };
}
