self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {
      title: "Dusk Industries",
      message: event.data ? event.data.text() : "",
    };
  }

  const title = data.title || "Dusk Industries";
  const options = {
    body: data.message || "",
    icon: "/icon-192.png",
    badge: "/badge-96.png",
    data: {
      url: data.url || "/dashboard/notifications",
      notificationId: data.notificationId || null,
      eventKey: data.eventKey || "system.generic",
    },
    tag: data.notificationId || data.eventKey || "dusk-notification",
    renotify: Boolean(data.urgent),
    requireInteraction: Boolean(data.urgent),
    actions: data.actionLabel
      ? [{ action: "open", title: data.actionLabel }]
      : [],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl =
    event.notification.data?.url || "/dashboard/notifications";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            client.navigate(targetUrl);
            return client.focus();
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      }),
  );
});

// Only the referee navigation has an offline shell. Never cache a private
// response, assignments, projector data, commands or acknowledgement receipts.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname !== "/donk-toss/referee") return;
  event.respondWith(fetch(request).catch(() => new Response(
    `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Referee offline</title><style>
    body{background:#120f20;color:#fff;font:18px/1.6 system-ui;padding:8vw;max-width:30rem;margin:auto}
    h1,a{color:#ffad70}a{display:block;padding:1rem;border:2px solid;border-radius:1rem}</style>
    <h1>Referee offline</h1><p>Scoring is locked. Keep this tab open. Reconnect to check the last confirmed score and any pending input before resuming.</p>
    <p>For paper play, ask Master Control to freeze the court. Record the confirmed revision and number each throw with a second official.</p>
    <a href="">Reconnect and check court</a></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  )));
});
