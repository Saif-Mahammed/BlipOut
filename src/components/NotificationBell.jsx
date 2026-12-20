import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Bell, BellRing, Package, Flame, MessageCircle, Star, Info, Sparkles, XCircle, PhoneIncoming, MapPin } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/context/AuthContext";
import { useShop } from "@/context/ShopContext";
import { api, asList, errorMessage } from "@/lib/api";
import { toNote } from "@/lib/normalize";
import { enablePushNotifications, syncPushNotifications } from "@/lib/push";
import { openBlipOutDialer, playBeep, startRingtone, unlockVoiceAudio } from "@/lib/voiceCall";
import { when } from "@/components/Dash";

const ICON = {
  refund: Sparkles,
  cancel: XCircle,
  ai: Sparkles,
  order: Package,
  special: Flame,
  community: MessageCircle,
  review: Star,
  thela_call: PhoneIncoming,
  direct_call: PhoneIncoming,
  thela_message: MessageCircle,
  thela_stop_request: MapPin,
  thela_nearby: MapPin,
};
const canPush = typeof window !== "undefined" && "Notification" in window;

async function showSystemNotification(n, { requireInteraction = false, tag } = {}) {
  if (!canPush || Notification.permission !== "granted") return;
  const title = n?.title || "BlipOut update";
  const options = {
    body: n?.body || undefined,
    icon: "/blipout-logo.png",
    badge: "/blipout-logo.png",
    tag: tag || n?.id || undefined,
    renotify: true,
    requireInteraction,
  };
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.showNotification) {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch { /* fall back to Notification constructor */ }
  try {
    new Notification(title, options);
  } catch { /* ignore on Android WebView without SW */ }
}

export default function NotificationBell({ dark = false }) {
  const { isAuthed, role } = useAuth();
  const { localNotes, markLocalRead } = useShop();
  const [server, setServer] = useState([]);
  const [serverError, setServerError] = useState(null);
  const [perm, setPerm] = useState(canPush ? Notification.permission : "denied");
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const seen = useRef(null);
  const serverLoaded = useRef(false);
  const nav = useNavigate();

  useEffect(() => {
    if (!isAuthed) {
      setServer([]);
      seen.current = null;
      serverLoaded.current = false;
      return undefined;
    }
    let live = true;
    const run = () => api.notifications()
      .then((d) => {
        if (!live) return;
        const notes = asList(d, "notifications").map(toNote);
        setServer(notes);
        setServerError(null);
        if (!serverLoaded.current) {
          serverLoaded.current = true;
          seen.current = new Set(notes.filter((n) => !n.read).map((n) => n.id));
        }
      })
      .catch((e) => { if (live) setServerError(errorMessage(e)); });
    run();
    const t = setInterval(run, 8000);
    const onFocus = () => run();
    window.addEventListener("focus", onFocus);
    return () => { live = false; clearInterval(t); window.removeEventListener("focus", onFocus); };
  }, [isAuthed]);

  useEffect(() => {
    if (!isAuthed || perm !== "granted" || !canPush) {
      setPushSubscribed(false);
      return undefined;
    }
    let active = true;
    syncPushNotifications(api)
      .then((subscribed) => { if (active) setPushSubscribed(subscribed); })
      .catch((error) => { if (active) setServerError(error?.message || errorMessage(error)); });
    return () => { active = false; };
  }, [isAuthed, perm]);

  const all = [...localNotes, ...server].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  const unread = all.filter((n) => !n.read);

  useEffect(() => {
    const ids = new Set(unread.map((n) => n.id));
    const isLiveCallNote = (n) => (
      n?.kind === "direct_call"
      || n?.type === "direct_call"
      || n?.kind === "thela_call"
      || n?.type === "thela_call"
      || n?.kind === "store_call"
      || n?.type === "store_call"
      || n?.data?.call === true
    );
    const newDisputeCall = seen.current
      ? unread.find((n) => !seen.current.has(n.id) && (n.type === "dispute_seller_call_reminder" || n.kind === "dispute_seller_call_reminder"))
      : null;
    if (newDisputeCall) {
      startRingtone();
      showSystemNotification(
        { ...newDisputeCall, title: newDisputeCall.title || "Incoming Call · Aria" },
        { requireInteraction: true, tag: `call-${newDisputeCall.id}` },
      );
    }
    if (serverLoaded.current && seen.current) {
      // Live calls are rung and shown exclusively by IncomingCallBanner (avoid double ring/toast)
      const fresh = unread.filter((n) => !seen.current.has(n.id) && !isLiveCallNote(n));
      if (fresh.length > 0 && !newDisputeCall) {
        playBeep(740, 180);
      }
      fresh.slice(0, 2).forEach((n) => {
        toast(n.title || "BlipOut update", {
          description: n.body || undefined,
          duration: 5000,
        });
      });
      if (perm === "granted") {
        fresh.slice(0, 3).forEach((n) => showSystemNotification(n));
      }
      seen.current = ids;
    } else if (serverLoaded.current) {
      seen.current = ids;
    }
  }, [unread.map((n) => n.id).join(), perm, pushSubscribed]); // eslint-disable-line react-hooks/exhaustive-deps

  const enablePush = async () => {
    if (!isAuthed || pushBusy) return;
    setPushBusy(true);
    setServerError(null);
    try {
      const result = await enablePushNotifications(api);
      setPerm(result.permission);
      setPushSubscribed(result.subscribed);
      if (result.permission === "denied") {
        setServerError("Notifications are blocked. Allow them in your browser or app settings, then try again.");
      }
    } catch (error) {
      setServerError(error?.message || errorMessage(error));
    } finally {
      setPushBusy(false);
    }
  };

  const [readAllBusy, setReadAllBusy] = useState(false);
  const markAllRead = async () => {
    if (!unread.length || readAllBusy) return;
    setReadAllBusy(true);
    markLocalRead();
    if (isAuthed && server.some((n) => !n.read)) {
      try {
        await api.readNotifications();
        setServer((s) => s.map((n) => ({ ...n, read: true })));
        setServerError(null);
      } catch (e) { setServerError(errorMessage(e)); }
    }
    setReadAllBusy(false);
  };

  const [isOpen, setIsOpen] = useState(false);
  const destination = (n) => {
    const home = { store_owner: "/store", thela_vendor: "/thela" }[role] || "/shop";
    const raw = String(n.link || "");
    const path = raw.startsWith("http") ? (() => { try { const u = new URL(raw); return u.origin === window.location.origin ? u.pathname + u.search : null; } catch { return null; } })() : raw;
    const known = ["/shop", "/s/", "/orders", "/community", "/account", "/store", "/thela"];
    if (path && known.some((k) => path === k || path.startsWith(k.endsWith("/") ? k : `${k}/`) || path.startsWith(`${k}?`))) return path;
    if (role === "store_owner") {
      if (n.kind === "store_inquiry" || n.kind.includes("inquiry")) return "/store?tab=messages";
      if (n.kind.includes("kyc") || n.kind.includes("store_approved") || n.kind.includes("store_rejected")) return "/store?tab=storefront";
      if (n.kind === "refund" || n.kind === "dispute") return "/store?tab=settlements";
      return "/store?tab=orders";
    }
    if (role === "thela_vendor") {
      if (n.kind.includes("message") || n.kind.includes("chat") || n.kind.includes("call")) return "/thela?tab=messages";
      if (n.kind.includes("stop")) return "/thela";
      return "/thela";
    }
    if (n.orderId) return `/orders/${n.orderId}`;
    if (n.storeId) return `/s/${n.storeId}`;
    if (n.thelaUserId) return `/s/${n.thelaUserId}`;
    if (["order", "refund", "cancel", "dispute"].includes(n.kind)) return "/orders";
    if (n.kind === "community") return "/community";
    if (raw.startsWith("/support")) return "/account";
    return home;
  };
  const openNotification = async (notification) => {
    setIsOpen(false);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(notification.id || ""));
    if (!notification.read) {
      if (!isUuid) {
        markLocalRead();
      } else if (isAuthed) {
        try {
          await api.markNotificationRead(notification.id);
          setServer((items) => items.map((item) => item.id === notification.id ? { ...item, read: true } : item));
        } catch (e) { setServerError(errorMessage(e)); }
      }
    }
    if (notification.kind === "direct_call" || notification.type === "direct_call") {
      openBlipOutDialer();
      return;
    }
    const to = destination(notification);
    if (to) nav(to);
  };

  return (
    <Popover open={isOpen} onOpenChange={(next) => { if (next) unlockVoiceAudio(); setIsOpen(next); }}>
      <PopoverTrigger data-testid="notif-bell" aria-label="Notifications"
        className={`relative grid h-11 w-11 place-items-center rounded-xl transition-colors ${dark ? "text-white hover:bg-white/10" : "text-[#1C1915] hover:bg-[#F3EEE6]"}`}>
        {unread.length ? <BellRing className="h-[18px] w-[18px] origin-top animate-[ring_1.2s_ease-in-out_2]" /> : <Bell className="h-[18px] w-[18px]" />}
        {unread.length > 0 && <span data-testid="notif-count" className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-[#FAF7F2]">{unread.length > 9 ? "9+" : unread.length}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] max-w-[calc(100vw-1.5rem)] rounded-2xl border-[#E5DDD0] bg-[#FAF7F2] p-0 shadow-card-hover">
        <div className="flex items-center justify-between gap-2 border-b border-[#EDE6DA] px-4 py-3">
          <p className="text-sm font-semibold text-[#1C1915]">Notifications</p>
          <div className="flex items-center gap-3">
            {unread.length > 0 && (
              <button
                type="button"
                data-testid="notif-mark-all-read"
                disabled={readAllBusy}
                onClick={markAllRead}
                className="min-h-8 text-xs font-semibold text-[#1C1915] hover:underline disabled:opacity-50"
              >
                {readAllBusy ? "Marking…" : "Mark all read"}
              </button>
            )}
            {isAuthed && canPush && (perm === "default" || (perm === "granted" && !pushSubscribed)) && (
              <button type="button" data-testid="notif-enable-push" disabled={pushBusy} onClick={enablePush} className="min-h-8 text-xs font-semibold text-[#7C5E3C] hover:underline disabled:opacity-60">{pushBusy ? "Enabling…" : "Turn on alerts"}</button>
            )}
          </div>
        </div>
        <div data-testid="notif-list" className="max-h-96 overflow-y-auto bg-white">
          {serverError && <p role="alert" className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-xs text-rose-700">{serverError}</p>}
          {!all.length ? (
            <div data-testid="notif-empty" className="px-6 py-10 text-center">
              <Bell className="mx-auto h-6 w-6 text-[#B7AA98]" />
              <p className="mt-2 text-sm font-medium text-[#1C1915]">All caught up</p>
              <p className="mt-1 text-xs text-[#6B6155]">Order updates, favourite street cart specials and replies show up here.</p>
            </div>
          ) : all.slice(0, 30).map((n) => {
            const Icon = ICON[n.kind] || Info;
            return (
              <button type="button" key={n.id} data-testid={`notif-${n.id}`} onClick={() => openNotification(n)}
                className={`flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FAF7F2] ${n.read ? "" : "bg-[#FFF6E8]/70"}`}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#1C1915] text-[#F09A2A]"><Icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-[#1C1915]">{n.title}</span>
                  {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-[#5C5347]">{n.body}</span>}
                  <span className="mt-1 block text-[11px] text-[#8F8476]">{when(n.createdAt)}</span>
                </span>
                {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose-500" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
