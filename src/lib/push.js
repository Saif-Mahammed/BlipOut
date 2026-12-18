function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const raw = window.atob((base64String + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((character) => character.charCodeAt(0)));
}

async function persistPushSubscription(api) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    throw new Error("Push notifications are not supported by this browser.");
  }

  const { key } = await api.pushVapidKey();
  if (!key) throw new Error("Push notifications are not configured yet. Please try again later.");

  const registration = await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  const subscription = (await registration.pushManager.getSubscription())
    || await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    });
  await api.subscribePush(subscription.toJSON());
  return true;
}

export async function enablePushNotifications(api) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { permission, subscribed: false };
  return { permission, subscribed: await persistPushSubscription(api) };
}

export async function syncPushNotifications(api) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;
  return persistPushSubscription(api);
}
