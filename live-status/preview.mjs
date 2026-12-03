import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { renderStatusSvg } from "./worker/src/renderSvg.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const now = Date.now();

// 1. Default snapshot SVGs stored in assets/ (used in README before Worker deploy)
const defaultState = {
  mode: "coding",
  app: "macOS",
  title: "lengchuang-ai · PapaBot",
  subtitle: "Building AI apps & ESP32 robots · Shanghai",
  updatedAt: now,
  playing: true,
};

writeFileSync(
  resolve(rootDir, "assets/status-card.dark.svg"),
  renderStatusSvg(defaultState, { theme: "dark", now }),
  "utf8"
);
writeFileSync(
  resolve(rootDir, "assets/status-card.light.svg"),
  renderStatusSvg(defaultState, { theme: "light", now }),
  "utf8"
);

// 2. Interactive local preview HTML for all 4 states (Dark + Light)
const samples = [
  {
    label: "Coding Live (Default)",
    state: defaultState,
  },
  {
    label: "Music Playing",
    state: {
      mode: "music",
      app: "Apple Music",
      title: "晴天",
      subtitle: "周杰伦 · 叶惠美",
      progress: 142,
      duration: 269,
      updatedAt: now,
      playing: true,
    },
  },
  {
    label: "Custom Pinned Status",
    state: {
      mode: "custom",
      app: "macOS",
      title: "正在调试 PapaBot A5 四足步态",
      subtitle: "ESP32-S3 · PlatformIO · Shanghai",
      updatedAt: now,
      playing: true,
    },
  },
  {
    label: "Standby / Last Active",
    state: {
      mode: "idle",
      app: "macOS",
      title: "nobody-reborn",
      subtitle: "Away from keyboard · Shanghai",
      updatedAt: now - 38 * 60 * 1000,
      playing: false,
    },
  },
];

const rows = samples
  .map(
    ({ label, state }) => `
  <section class="row">
    <h2>${label}</h2>
    <div class="pair">
      <div class="box dark">${renderStatusSvg(state, { theme: "dark", now })}</div>
      <div class="box light">${renderStatusSvg(state, { theme: "light", now })}</div>
    </div>
  </section>`
  )
  .join("\n");

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>xaiojie Live Status Card Preview</title>
  <style>
    body { margin: 0; padding: 32px; background: #0b0f14; color: #e6edf3; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    h1 { font-size: 20px; margin: 0 0 24px; }
    h2 { font-size: 13px; color: #8b949e; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 12px; }
    .row { margin-bottom: 28px; }
    .pair { display: flex; flex-wrap: wrap; gap: 20px; }
    .box { padding: 20px; border-radius: 16px; display: inline-flex; }
    .box.dark { background: #0d1117; border: 1px solid #30363d; }
    .box.light { background: #ffffff; border: 1px solid #d0d7de; }
  </style>
</head>
<body>
  <h1>xaiojie · Live Status Card Preview (Dark &amp; Light)</h1>
  ${rows}
</body>
</html>`;

writeFileSync(resolve(__dirname, "preview.html"), html, "utf8");
console.log("Generated assets/status-card.{dark,light}.svg and live-status/preview.html");
