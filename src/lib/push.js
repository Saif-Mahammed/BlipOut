import { env } from "@/lib/env";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

export async function requestPushPermission(api, role = "customer") {
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return false;
  }

  const vapidConfig = await api("/api/v1/public/push/vapid-key");
  const vapidPublicKey = vapidConfig?.data?.key || env.vapidPublicKey;
  if (!vapidPublicKey) {
    throw new Error("Notifications are not configured yet. Please try again later.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return false;
  }

  const registration = await navigator.serviceWorker.register("/push-sw.js", {
    scope: "/push/",
  });
  if (!registration.active) {
    const worker = registration.installing || registration.waiting;
    if (!worker) {
      throw new Error("Push service worker did not start.");
    }
    await new Promise((resolve, reject) => {
      worker.addEventListener("statechange", () => {
        if (worker.state === "activated") resolve();
        if (worker.state === "redundant") reject(new Error("Push service worker failed to activate."));
      });
    });
  }
  const subscription =
    (await registration.pushManager.getSubscription()) ||
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    }));

  await api("/api/v1/push/subscribe", {
    method: "POST",
    body: { subscription },
    role,
  });

  return true;
}
