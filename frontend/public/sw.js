// BuildMate AI service worker: makes the app installable and shows a friendly
// page when there is no internet. It caches nothing, so updates show up right away.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const OFFLINE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>BuildMate AI – offline</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0d0f14;color:#e8eaf2;
font-family:system-ui,sans-serif;text-align:center;padding:24px}button{margin-top:16px;padding:10px 18px;
border-radius:10px;border:0;background:#ff9a45;color:#0d0f14;font-weight:600;cursor:pointer}</style></head>
<body><div><h1>You're offline</h1><p>BuildMate AI needs an internet connection.</p>
<button onclick="location.reload()">Try again</button></div></body></html>`;

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } }),
    ),
  );
});
