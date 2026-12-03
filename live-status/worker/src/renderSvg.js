/**
 * Pure SVG renderer for xaiojie's live status card (420x120).
 * Shared by Cloudflare Worker and local preview / fallback generator.
 */

const STALE_MS = 12 * 60 * 1000; // 12 minutes without heartbeat => idle / last seen

function escapeXml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncateText(str = "", maxUnits = 26) {
  let units = 0;
  let out = "";
  for (const ch of String(str)) {
    const w = ch.charCodeAt(0) > 255 ? 1.85 : 1;
    if (units + w > maxUnits) {
      return out.trimEnd() + "…";
    }
    units += w;
    out += ch;
  }
  return out;
}

function formatAgo(updatedAt, now = Date.now()) {
  if (!updatedAt) return "just now";
  const diffSec = Math.max(0, Math.floor((now - Number(updatedAt)) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function renderArtworkBlock(mode, isLive, palette, artworkDataUrl) {
  if (artworkDataUrl && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(artworkDataUrl)) {
    return `
  <rect x="16" y="16" width="88" height="88" rx="14" fill="${palette.artBg}"/>
  <image x="16" y="16" width="88" height="88" clip-path="url(#art-clip)" preserveAspectRatio="xMidYMid slice" href="${escapeXml(artworkDataUrl)}"/>
  <rect x="16.5" y="16.5" width="87" height="87" rx="13.5" fill="none" stroke="${palette.artStroke}"/>`;
  }

  // Stylized PapaBot / Mode Icon inside the 88x88 glass tile
  let inner = "";
  if (mode === "music") {
    inner = `
    <circle cx="60" cy="60" r="26" fill="${palette.accent}" fill-opacity="0.14"/>
    <circle cx="60" cy="60" r="19" fill="none" stroke="${palette.accent}" stroke-width="2" stroke-opacity="0.65"/>
    <circle cx="60" cy="60" r="5" fill="${palette.accent}"/>
    <path d="M55 46 L70 43 L70 63" fill="none" stroke="${palette.title}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="52" cy="66" r="4.5" fill="${palette.title}"/>
    <circle cx="67" cy="63" r="4.5" fill="${palette.title}"/>`;
  } else if (mode === "coding") {
    // PapaBot-inspired focused screen eyes + code chevrons
    inner = `
    <rect x="28" y="31" width="64" height="44" rx="10" fill="${palette.screenBg}" stroke="${palette.accent}" stroke-opacity="0.5" stroke-width="1.4"/>
    <rect x="42" y="47" width="11" height="12" rx="4" fill="${palette.accent}">
      ${isLive ? '<animate attributeName="height" values="12;12;2;12;12" keyTimes="0;0.46;0.5;0.54;1" dur="4.2s" repeatCount="indefinite"/><animate attributeName="y" values="47;47;52;47;47" keyTimes="0;0.46;0.5;0.54;1" dur="4.2s" repeatCount="indefinite"/>' : ""}
    </rect>
    <rect x="67" y="47" width="11" height="12" rx="4" fill="${palette.accent}">
      ${isLive ? '<animate attributeName="height" values="12;12;2;12;12" keyTimes="0;0.46;0.5;0.54;1" dur="4.2s" repeatCount="indefinite"/><animate attributeName="y" values="47;47;52;47;47" keyTimes="0;0.46;0.5;0.54;1" dur="4.2s" repeatCount="indefinite"/>' : ""}
    </rect>
    <path d="M52 65 Q60 69 68 65" fill="none" stroke="${palette.accent}" stroke-width="2" stroke-linecap="round" opacity="0.8"/>
    <text x="60" y="92" text-anchor="middle" fill="${palette.muted}" font-size="9.5" font-weight="600" letter-spacing="0.8">PAPABOT</text>`;
  } else if (mode === "custom") {
    inner = `
    <rect x="28" y="31" width="64" height="44" rx="10" fill="${palette.screenBg}" stroke="${palette.accent}" stroke-opacity="0.55" stroke-width="1.4"/>
    <path d="M41 53 Q47 46 53 53" fill="none" stroke="${palette.accent}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M67 53 Q73 46 79 53" fill="none" stroke="${palette.accent}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M52 63 Q60 69 68 63" fill="none" stroke="${palette.accent}" stroke-width="2.2" stroke-linecap="round"/>
    <text x="60" y="92" text-anchor="middle" fill="${palette.muted}" font-size="9.5" font-weight="600" letter-spacing="0.8">STATUS</text>`;
  } else {
    // Idle / Sleeping PapaBot eyes
    inner = `
    <rect x="28" y="31" width="64" height="44" rx="10" fill="${palette.screenBg}" stroke="${palette.artStroke}" stroke-width="1.4"/>
    <line x1="41" y1="53" x2="53" y2="53" stroke="${palette.muted}" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="67" y1="53" x2="79" y2="53" stroke="${palette.muted}" stroke-width="2.4" stroke-linecap="round"/>
    <text x="76" y="44" fill="${palette.muted}" font-size="10" font-weight="700">z</text>
    <text x="83" y="38" fill="${palette.muted}" font-size="8" font-weight="700" opacity="0.7">z</text>
    <text x="60" y="92" text-anchor="middle" fill="${palette.muted}" font-size="9.5" font-weight="600" letter-spacing="0.8">STANDBY</text>`;
  }

  return `
  <rect x="16" y="16" width="88" height="88" rx="14" fill="url(#art-grad)"/>
  <rect x="16.5" y="16.5" width="87" height="87" rx="13.5" fill="none" stroke="${palette.artStroke}"/>
  ${inner}`;
}

function renderStatusIndicator(mode, isLive, palette) {
  if (mode === "music" && isLive) {
    return `
  <rect x="120" y="21" width="3" height="10" rx="1.5" fill="${palette.accent}">
    <animate attributeName="height" values="4;11;5;10;4" dur="1.1s" repeatCount="indefinite"/>
    <animate attributeName="y" values="27;20;26;21;27" dur="1.1s" repeatCount="indefinite"/>
  </rect>
  <rect x="126" y="19" width="3" height="12" rx="1.5" fill="${palette.accent}">
    <animate attributeName="height" values="11;5;12;4;11" dur="0.95s" repeatCount="indefinite"/>
    <animate attributeName="y" values="20;26;19;27;20" dur="0.95s" repeatCount="indefinite"/>
  </rect>
  <rect x="132" y="22" width="3" height="9" rx="1.5" fill="${palette.accent}">
    <animate attributeName="height" values="6;11;4;9;6" dur="1.25s" repeatCount="indefinite"/>
    <animate attributeName="y" values="25;20;27;22;25" dur="1.25s" repeatCount="indefinite"/>
  </rect>`;
  }

  if (isLive) {
    return `
  <circle cx="125" cy="25" r="7" fill="${palette.accent}" opacity="0.22">
    <animate attributeName="r" values="4.5;8;4.5" dur="2.2s" repeatCount="indefinite"/>
    <animate attributeName="opacity" values="0.35;0.06;0.35" dur="2.2s" repeatCount="indefinite"/>
  </circle>
  <circle cx="125" cy="25" r="4" fill="${palette.accent}"/>`;
  }

  return `
  <circle cx="125" cy="25" r="4" fill="${palette.muted}" opacity="0.65"/>`;
}

export function renderStatusSvg(state = {}, options = {}) {
  const theme = options.theme === "light" ? "light" : "dark";
  const now = options.now ?? Date.now();
  const updatedAt = state.updatedAt ? Number(state.updatedAt) : null;
  const stale = updatedAt ? now - updatedAt > STALE_MS : Boolean(state.idle);
  const rawMode = state.mode || "coding";
  const isLive = !stale && rawMode !== "idle" && state.playing !== false;
  const effectiveMode = isLive ? rawMode : rawMode === "music" ? "music" : "idle";

  const accentMap = {
    music: theme === "dark" ? "#fb7185" : "#e11d48",
    coding: theme === "dark" ? "#34d399" : "#059669",
    custom: theme === "dark" ? "#60a5fa" : "#2563eb",
    idle: theme === "dark" ? "#8b949e" : "#6e7781",
  };
  const accent = state.accent || accentMap[effectiveMode] || accentMap.coding;

  const palette =
    theme === "dark"
      ? {
          bgStart: "#161b22",
          bgEnd: "#0d1117",
          border: "#30363d",
          artBg: "#1c2128",
          artStart: "#1f2630",
          artEnd: "#141920",
          artStroke: "rgba(240,246,252,0.1)",
          screenBg: "#0b0f14",
          title: "#f0f6fc",
          subtitle: "#b1bac4",
          muted: "#8b949e",
          trackBg: "#21262d",
          accent,
        }
      : {
          bgStart: "#ffffff",
          bgEnd: "#f6f8fa",
          border: "#d0d7de",
          artBg: "#eaeef2",
          artStart: "#f3f6f9",
          artEnd: "#e8edf3",
          artStroke: "rgba(31,35,40,0.09)",
          screenBg: "#ffffff",
          title: "#1f2328",
          subtitle: "#59636e",
          muted: "#6e7781",
          trackBg: "#e6ebf1",
          accent,
        };

  let statusLabel = "LIVE ON MAC";
  if (effectiveMode === "music") {
    statusLabel = isLive
      ? `NOW PLAYING${state.app ? ` · ${state.app.toUpperCase()}` : ""}`
      : "LAST PLAYED";
  } else if (effectiveMode === "coding") {
    statusLabel = `LIVE ON MAC${state.app ? ` · ${state.app.toUpperCase()}` : ""}`;
  } else if (effectiveMode === "custom") {
    statusLabel = "LIVE STATUS";
  } else {
    statusLabel = "LAST ACTIVE ON MAC";
  }

  const title = truncateText(state.title || "lengchuang-ai", 24);
  const subtitle = truncateText(
    state.subtitle || (effectiveMode === "idle" ? "Taking a break · Shanghai" : "Building on macOS"),
    34
  );
  const timeTag = isLive ? "LIVE" : formatAgo(updatedAt, now);

  // Progress bar calculation
  const barWidth = 284;
  let fillWidth = 72;
  if (
    effectiveMode === "music" &&
    typeof state.progress === "number" &&
    typeof state.duration === "number" &&
    state.duration > 0
  ) {
    const ratio = Math.min(1, Math.max(0.03, state.progress / state.duration));
    fillWidth = Math.round(barWidth * ratio);
  } else if (isLive) {
    fillWidth = 176;
  } else {
    fillWidth = 42;
  }

  const labelX = effectiveMode === "music" && isLive ? 142 : 136;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="120" viewBox="0 0 420 120" role="img" aria-label="${escapeXml(statusLabel)}: ${escapeXml(title)}" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif">
  <defs>
    <clipPath id="art-clip"><rect x="16" y="16" width="88" height="88" rx="14"/></clipPath>
    <linearGradient id="card-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.bgStart}"/>
      <stop offset="100%" stop-color="${palette.bgEnd}"/>
    </linearGradient>
    <linearGradient id="art-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.artStart}"/>
      <stop offset="100%" stop-color="${palette.artEnd}"/>
    </linearGradient>
    <linearGradient id="bar-grad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.75"/>
      <stop offset="100%" stop-color="${palette.accent}"/>
    </linearGradient>
  </defs>

  <rect width="420" height="120" rx="18" fill="url(#card-bg)"/>
  <rect x="0.5" y="0.5" width="419" height="119" rx="17.5" fill="none" stroke="${palette.border}"/>

  ${renderArtworkBlock(effectiveMode, isLive, palette, state.artwork)}
  ${renderStatusIndicator(effectiveMode, isLive, palette)}

  <text x="${labelX}" y="29" fill="${isLive ? palette.accent : palette.muted}" font-size="11" font-weight="700" letter-spacing="0.6">${escapeXml(truncateText(statusLabel, 24))}</text>
  <text x="404" y="29" text-anchor="end" fill="${palette.muted}" font-size="10.5" font-weight="600">${escapeXml(timeTag)}</text>

  <text x="120" y="61" fill="${palette.title}" font-size="16.5" font-weight="700">${escapeXml(title)}</text>
  <text x="120" y="83" fill="${palette.subtitle}" font-size="12.5">${escapeXml(subtitle)}</text>

  <rect x="120" y="99" width="${barWidth}" height="5" rx="2.5" fill="${palette.trackBg}"/>
  <rect x="120" y="99" width="${fillWidth}" height="5" rx="2.5" fill="url(#bar-grad)">
    ${isLive && effectiveMode !== "music" ? `<animate attributeName="width" values="96;210;140;248;96" dur="6s" repeatCount="indefinite"/>` : ""}
  </rect>
</svg>`;
}
