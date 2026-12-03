import { renderStatusSvg } from "./renderSvg.js";

const KV_KEY = "xaiojie:live-status";

const DEFAULT_STATE = {
  mode: "coding",
  app: "macOS",
  title: "lengchuang-ai",
  subtitle: "Building AI apps & PapaBot · Shanghai",
  updatedAt: null,
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "authorization, content-type",
        },
      });
    }

    // POST /push — called by Mac collector daemon
    if (url.pathname === "/push" && request.method === "POST") {
      const auth = request.headers.get("authorization") || "";
      const token = auth.replace(/^Bearer\s+/i, "").trim();
      if (!env.PUSH_TOKEN || token !== env.PUSH_TOKEN) {
        return jsonResponse({ error: "unauthorized" }, 401);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "invalid json" }, 400);
      }

      const payload = {
        mode: ["music", "coding", "custom", "idle"].includes(body.mode)
          ? body.mode
          : "coding",
        app: typeof body.app === "string" ? body.app.slice(0, 40) : "",
        title: typeof body.title === "string" ? body.title.slice(0, 120) : "",
        subtitle:
          typeof body.subtitle === "string" ? body.subtitle.slice(0, 140) : "",
        progress: typeof body.progress === "number" ? body.progress : null,
        duration: typeof body.duration === "number" ? body.duration : null,
        playing: body.playing !== false,
        accent:
          typeof body.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(body.accent)
            ? body.accent
            : null,
        artwork:
          typeof body.artwork === "string" && body.artwork.length < 180_000
            ? body.artwork
            : null,
        updatedAt: Date.now(),
      };

      await env.STATUS_KV.put(KV_KEY, JSON.stringify(payload));
      return jsonResponse({ ok: true, updatedAt: payload.updatedAt });
    }

    // GET /status — raw JSON (also usable by PapaBot ESP32-S3 or web page!)
    if (url.pathname === "/status" && request.method === "GET") {
      const raw = await env.STATUS_KV.get(KV_KEY);
      const state = raw ? JSON.parse(raw) : DEFAULT_STATE;
      return jsonResponse(state);
    }

    // GET /badge — SVG card for GitHub README
    if (url.pathname === "/badge" || url.pathname === "/") {
      const theme = url.searchParams.get("theme") === "light" ? "light" : "dark";
      const raw = await env.STATUS_KV.get(KV_KEY);
      const state = raw ? JSON.parse(raw) : DEFAULT_STATE;
      const svg = renderStatusSvg(state, { theme });

      return new Response(svg, {
        headers: {
          "content-type": "image/svg+xml; charset=utf-8",
          "cache-control": "no-cache, no-store, must-revalidate, max-age=0",
          "pragma": "no-cache",
          "expires": "0",
        },
      });
    }

    return jsonResponse({ error: "not found" }, 404);
  },
};
