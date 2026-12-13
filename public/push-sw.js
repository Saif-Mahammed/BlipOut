function getNotificationUrl(data) {
  const fallbackPath = data?.url
    || (data?.orderId ? `/orders/${data.orderId}` : null)
    || (data?.storeId ? `/s/${data.storeId}` : null)
    || (data?.thelaUserId ? `/s/${data.thelaUserId}` : null)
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
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "Open BlipOut to see the latest update.",
      icon: "/blipout-logo.png",
      badge: "/blipout-logo.png",
      tag: data.orderId ? `order-${data.orderId}` : data.event || title,
      data: { url: getNotificationUrl(data) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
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
