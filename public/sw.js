self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open("blipout-offline-v1").then((cache) => cache.addAll(["/offline.html", "/favicon.jpg"]))
  );
  self.skipWaiting();
});

self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title || "BlipOut", {
      body: data.body || "There is a new update waiting for you.",
      icon: "/favicon.jpg",
      badge: "/favicon.jpg",
      data: data.data,
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/"));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const request = event.request;
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("/offline.html"))
    );
    return;
  }

  event.respondWith(
    fetch(request).catch(() => caches.match(request))
  );
});
