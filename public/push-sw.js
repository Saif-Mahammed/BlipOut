function getNotificationUrl(data) {
  const fallbackPath = data?.url
    || (data?.orderId ? `/orders/${data.orderId}` : null)
    || (data?.storeId ? `/s/${data.storeId}` : null)
    || (data?.thelaUserId ? `/s/${data.thelaUserId}` : null)
    || (data?.thelaId ? `/s/${data.thelaId}` : null)
    || (data?.customerId ? "/thela?tab=messages" : null)
    || (data?.event === "thela_stop_request" ? "/thela" : null)
    || "/";
  try {
    const candidate = new URL(fallbackPath, self.location.origin);
    return candidate.origin === self.location.origin ? candidate.href : "/";
  } catch {
    return "/";
  }
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() || {};
  } catch {
    payload = { body: event.data?.text() || "You have a new BlipOut update." };
  }

  const title = payload.title || "BlipOut update";
  const data = payload.data || {};
  const isCall = data.call === true
    || data.event === "dispute_seller_call_reminder"
    || data.event === "thela_call"
    || data.event === "store_call"
    || data.event === "direct_call"
    || data.type === "incoming_call";
  const targetUrl = data.event === "direct_call" && !data.url
    ? `/?openDialer=1${data.callId ? `&callId=${encodeURIComponent(data.callId)}` : ""}`
    : data.event === "store_call" && !data.url
      ? "/store?tab=messages"
      : data.event === "thela_call" && !data.url
        ? (data.customerId ? "/thela?tab=messages" : data.thelaId ? `/s/${data.thelaId}` : "/thela?tab=messages")
        : isCall && !data.url
          ? "/store?tab=settlements&answerCall=1"
          : getNotificationUrl(data);

  event.waitUntil((async () => {
    if (isCall) {
      const openClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const hasFocused = openClients.some((c) => {
        try {
          return new URL(c.url).origin === self.location.origin && c.visibilityState === "visible" && c.focused;
        } catch {
          return false;
        }
      });
      // When the user is already looking at BlipOut, IncomingCallBanner rings & shows the live Answer bar (avoid double alert)
      if (hasFocused) return;
    }
    await self.registration.showNotification(title, {
      body: payload.body || "Open BlipOut to see the latest update.",
      icon: "/blipout-logo.png",
      badge: "/blipout-logo.png",
      tag: isCall ? `call-${data.callId || data.disputeId || data.orderId || data.customerId || "blip"}` : (data.orderId ? `order-${data.orderId}` : data.event || title),
      requireInteraction: isCall,
      renotify: isCall,
      vibrate: isCall ? [400, 150, 400, 150, 400, 150, 400] : [200, 100, 200],
      actions: isCall ? [{ action: "answer", title: "Answer Call" }, { action: "dismiss", title: "Dismiss" }] : [],
      data: { url: targetUrl },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "dismiss") return;
  const targetUrl = getNotificationUrl(event.notification.data);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existingClient = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (existingClient) {
        return existingClient.navigate(targetUrl).then((client) => client?.focus());
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
