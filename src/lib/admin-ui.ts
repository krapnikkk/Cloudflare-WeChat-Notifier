import { escapeHtml, serializeForScript } from "./html";

export type AdminNavPage = "dashboard" | "qrcode" | "deliveries";

export const ICONS = {
  logo: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`,
  dashboard: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>`,
  qrcode: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M20 14h1v7h-7v-1"/><path d="M17 17h4"/></svg>`,
  logs: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/></svg>`,
  refresh: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`,
  send: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>`,
  bolt: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  copy: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  trash: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
  sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  moon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></svg>`,
  check: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`,
  close: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`
};

const SHARED_CSS = `
:root {
  color-scheme: light dark;

  --bg-light: #f4f6f9;
  --bg-dark: #020617;
  --surface-light: #ffffff;
  --surface-dark: #0f172a;
  --surface-muted-light: #f8fafc;
  --surface-muted-dark: #162032;
  --surface-hover-light: #f1f5f9;
  --surface-hover-dark: #1e293b;
  --border-light: #dbe3ee;
  --border-dark: #283548;
  --border-strong-light: #b8c5d6;
  --border-strong-dark: #3f506b;

  --text-light: #0f172a;
  --text-dark: #f8fafc;
  --muted-light: #475569;
  --muted-dark: #94a3b8;

  --brand-light: #0f766e;
  --brand-dark: #2dd4bf;
  --brand-soft-light: #dcfce7;
  --brand-soft-dark: #0d332d;
  --brand-ink-light: #ffffff;
  --brand-ink-dark: #042f2e;

  --btn-primary-bg-light: #0f172a;
  --btn-primary-bg-dark: #22c55e;
  --btn-primary-ink-light: #ffffff;
  --btn-primary-ink-dark: #052e16;
  --btn-primary-hover-light: #1e293b;
  --btn-primary-hover-dark: #4ade80;

  --info-bg-light: #e0f2fe;
  --info-bg-dark: #0c2b44;
  --info-ink-light: #075985;
  --info-ink-dark: #7dd3fc;

  --success-bg-light: #dcfce7;
  --success-bg-dark: #0b2e1b;
  --success-ink-light: #166534;
  --success-ink-dark: #86efac;
  --success-border-light: #bbf7d0;
  --success-border-dark: #14532d;

  --warning-bg-light: #fef3c7;
  --warning-bg-dark: #362409;
  --warning-ink-light: #92400e;
  --warning-ink-dark: #fcd34d;
  --warning-border-light: #fde68a;
  --warning-border-dark: #713f12;

  --danger-bg-light: #fee2e2;
  --danger-bg-dark: #3b1116;
  --danger-ink-light: #991b1b;
  --danger-ink-dark: #fca5a5;
  --danger-border-light: #fecaca;
  --danger-border-dark: #7f1d1d;
  --danger-solid-light: #dc2626;
  --danger-solid-dark: #ef4444;

  --code-bg-light: #eef2f7;
  --code-bg-dark: #1e293b;
  --shadow-light: 0 1px 2px rgba(15, 23, 42, 0.05), 0 10px 30px rgba(15, 23, 42, 0.06);
  --shadow-dark: 0 1px 2px rgba(0, 0, 0, 0.35), 0 14px 34px rgba(0, 0, 0, 0.45);
  --topbar-bg-light: rgba(255, 255, 255, 0.88);
  --topbar-bg-dark: rgba(15, 23, 42, 0.88);

  --scrollbar-track-light: #e2e8f0;
  --scrollbar-track-dark: #0f172a;
  --scrollbar-thumb-light: #94a3b8;
  --scrollbar-thumb-dark: #475569;

  --bg: var(--bg-light);
  --surface: var(--surface-light);
  --surface-muted: var(--surface-muted-light);
  --surface-hover: var(--surface-hover-light);
  --border: var(--border-light);
  --border-strong: var(--border-strong-light);
  --text: var(--text-light);
  --muted: var(--muted-light);
  --brand: var(--brand-light);
  --brand-soft: var(--brand-soft-light);
  --brand-ink: var(--brand-ink-light);
  --btn-primary-bg: var(--btn-primary-bg-light);
  --btn-primary-ink: var(--btn-primary-ink-light);
  --btn-primary-hover: var(--btn-primary-hover-light);
  --info-bg: var(--info-bg-light);
  --info-ink: var(--info-ink-light);
  --success-bg: var(--success-bg-light);
  --success-ink: var(--success-ink-light);
  --success-border: var(--success-border-light);
  --warning-bg: var(--warning-bg-light);
  --warning-ink: var(--warning-ink-light);
  --warning-border: var(--warning-border-light);
  --danger-bg: var(--danger-bg-light);
  --danger-ink: var(--danger-ink-light);
  --danger-border: var(--danger-border-light);
  --danger-solid: var(--danger-solid-light);
  --code-bg: var(--code-bg-light);
  --shadow: var(--shadow-light);
  --topbar-bg: var(--topbar-bg-light);
  --scrollbar-track: var(--scrollbar-track-light);
  --scrollbar-thumb: var(--scrollbar-thumb-light);

  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --font-sans: "Inter", "IBM Plex Sans", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
  --font-mono: "JetBrains Mono", "Cascadia Code", Consolas, "SFMono-Regular", ui-monospace, monospace;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: var(--bg-dark);
    --surface: var(--surface-dark);
    --surface-muted: var(--surface-muted-dark);
    --surface-hover: var(--surface-hover-dark);
    --border: var(--border-dark);
    --border-strong: var(--border-strong-dark);
    --text: var(--text-dark);
    --muted: var(--muted-dark);
    --brand: var(--brand-dark);
    --brand-soft: var(--brand-soft-dark);
    --brand-ink: var(--brand-ink-dark);
    --btn-primary-bg: var(--btn-primary-bg-dark);
    --btn-primary-ink: var(--btn-primary-ink-dark);
    --btn-primary-hover: var(--btn-primary-hover-dark);
    --info-bg: var(--info-bg-dark);
    --info-ink: var(--info-ink-dark);
    --success-bg: var(--success-bg-dark);
    --success-ink: var(--success-ink-dark);
    --success-border: var(--success-border-dark);
    --warning-bg: var(--warning-bg-dark);
    --warning-ink: var(--warning-ink-dark);
    --warning-border: var(--warning-border-dark);
    --danger-bg: var(--danger-bg-dark);
    --danger-ink: var(--danger-ink-dark);
    --danger-border: var(--danger-border-dark);
    --danger-solid: var(--danger-solid-dark);
    --code-bg: var(--code-bg-dark);
    --shadow: var(--shadow-dark);
    --topbar-bg: var(--topbar-bg-dark);
    --scrollbar-track: var(--scrollbar-track-dark);
    --scrollbar-thumb: var(--scrollbar-thumb-dark);
  }
}

@supports (color: light-dark(white, black)) {
  :root {
    --bg: light-dark(var(--bg-light), var(--bg-dark));
    --surface: light-dark(var(--surface-light), var(--surface-dark));
    --surface-muted: light-dark(var(--surface-muted-light), var(--surface-muted-dark));
    --surface-hover: light-dark(var(--surface-hover-light), var(--surface-hover-dark));
    --border: light-dark(var(--border-light), var(--border-dark));
    --border-strong: light-dark(var(--border-strong-light), var(--border-strong-dark));
    --text: light-dark(var(--text-light), var(--text-dark));
    --muted: light-dark(var(--muted-light), var(--muted-dark));
    --brand: light-dark(var(--brand-light), var(--brand-dark));
    --brand-soft: light-dark(var(--brand-soft-light), var(--brand-soft-dark));
    --brand-ink: light-dark(var(--brand-ink-light), var(--brand-ink-dark));
    --btn-primary-bg: light-dark(var(--btn-primary-bg-light), var(--btn-primary-bg-dark));
    --btn-primary-ink: light-dark(var(--btn-primary-ink-light), var(--btn-primary-ink-dark));
    --btn-primary-hover: light-dark(var(--btn-primary-hover-light), var(--btn-primary-hover-dark));
    --info-bg: light-dark(var(--info-bg-light), var(--info-bg-dark));
    --info-ink: light-dark(var(--info-ink-light), var(--info-ink-dark));
    --success-bg: light-dark(var(--success-bg-light), var(--success-bg-dark));
    --success-ink: light-dark(var(--success-ink-light), var(--success-ink-dark));
    --success-border: light-dark(var(--success-border-light), var(--success-border-dark));
    --warning-bg: light-dark(var(--warning-bg-light), var(--warning-bg-dark));
    --warning-ink: light-dark(var(--warning-ink-light), var(--warning-ink-dark));
    --warning-border: light-dark(var(--warning-border-light), var(--warning-border-dark));
    --danger-bg: light-dark(var(--danger-bg-light), var(--danger-bg-dark));
    --danger-ink: light-dark(var(--danger-ink-light), var(--danger-ink-dark));
    --danger-border: light-dark(var(--danger-border-light), var(--danger-border-dark));
    --danger-solid: light-dark(var(--danger-solid-light), var(--danger-solid-dark));
    --code-bg: light-dark(var(--code-bg-light), var(--code-bg-dark));
    --topbar-bg: light-dark(var(--topbar-bg-light), var(--topbar-bg-dark));
    --scrollbar-track: light-dark(var(--scrollbar-track-light), var(--scrollbar-track-dark));
    --scrollbar-thumb: light-dark(var(--scrollbar-thumb-light), var(--scrollbar-thumb-dark));
  }
}

:root:has(> head > meta[name="color-scheme"][content="dark"]) {
  color-scheme: dark;
  --shadow: var(--shadow-dark);
}
:root:has(> head > meta[name="color-scheme"][content="light"]) {
  color-scheme: light;
  --shadow: var(--shadow-light);
}

html {
  container-type: scroll-state;
  accent-color: var(--brand);
  scrollbar-color: var(--scrollbar-thumb) var(--scrollbar-track);
  overflow-x: clip;
}

@supports not (scrollbar-color: auto) {
  ::-webkit-scrollbar {
    width: 10px;
    height: 10px;
  }
  ::-webkit-scrollbar-thumb {
    background: var(--scrollbar-thumb);
    border-radius: 999px;
  }
  ::-webkit-scrollbar-track {
    background: var(--scrollbar-track);
  }
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  min-height: 100dvh;
  font-family: var(--font-sans);
  font-size: 14px;
  line-height: 1.55;
  color: var(--text);
  background: var(--bg);
  -webkit-font-smoothing: antialiased;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.topbar {
  position: sticky;
  inset-block-start: 0;
  z-index: 20;
  background: var(--topbar-bg);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
  transition: transform 180ms ease;
}

@container scroll-state((scrolled: bottom) and (scrollable: top)) {
  .topbar {
    transform: translateY(-100%);
  }
}

.topbar:focus-within {
  transform: none;
}

.topbar-inner {
  width: min(1320px, 100%);
  margin-inline: auto;
  padding: 10px clamp(14px, 2.5vw, 24px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  color: var(--text);
  font-weight: 700;
  font-size: 15px;
  letter-spacing: -0.01em;
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--brand);
  color: var(--brand-ink);
  flex-shrink: 0;
}

.brand-sub {
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
  margin-inline-start: 2px;
}

.nav-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.nav-list {
  display: flex;
  align-items: center;
  gap: 4px;
  list-style: none;
  margin: 0;
  padding: 0;
  flex-wrap: wrap;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 36px;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  color: var(--muted);
  text-decoration: none;
  font-weight: 600;
  font-size: 13.5px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;
}

.nav-link:hover {
  color: var(--text);
  background: var(--surface-hover);
}

.nav-link[aria-current="page"] {
  color: var(--text);
  background: var(--surface-muted);
  border-color: var(--border-strong);
  box-shadow: inset 0 -2px 0 var(--brand);
}

.theme-toggle {
  min-width: 38px;
  min-height: 38px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease;
}

.theme-toggle:hover {
  background: var(--surface-hover);
  border-color: var(--border-strong);
}

/* Pure CSS theme icon branching (no JS flicker when OS scheme changes) */
.theme-toggle .icon-to-light { display: none; }
.theme-toggle .icon-to-dark { display: inline-flex; }

@media (prefers-color-scheme: dark) {
  .theme-toggle .icon-to-light { display: inline-flex; }
  .theme-toggle .icon-to-dark { display: none; }
}

:root:has(> head > meta[name="color-scheme"][content="dark"]) .theme-toggle .icon-to-light { display: inline-flex; }
:root:has(> head > meta[name="color-scheme"][content="dark"]) .theme-toggle .icon-to-dark { display: none; }
:root:has(> head > meta[name="color-scheme"][content="light"]) .theme-toggle .icon-to-light { display: none; }
:root:has(> head > meta[name="color-scheme"][content="light"]) .theme-toggle .icon-to-dark { display: inline-flex; }

.shell {
  padding: clamp(16px, 2.2vw, 24px);
}

.stack {
  width: min(1320px, 100%);
  margin-inline: auto;
  display: grid;
  gap: 18px;
}

.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow);
  min-width: 0;
}

.page-head {
  padding: clamp(18px, 2.2vw, 24px);
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.page-head-copy {
  flex: 1 1 360px;
  min-width: 0;
}

h1 {
  margin: 0 0 6px;
  font-size: clamp(22px, 2.8vw, 28px);
  line-height: 1.2;
  letter-spacing: -0.02em;
}

h2 {
  margin: 0;
  font-size: 17px;
  line-height: 1.3;
  letter-spacing: -0.01em;
}

p {
  margin: 0;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.section {
  padding: clamp(16px, 2vw, 22px);
  display: grid;
  gap: 16px;
  min-width: 0;
}

.section-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.section-head > div:first-child {
  flex: 1 1 240px;
  min-width: 0;
}

.section-head p {
  font-size: 13px;
  margin-top: 3px;
}

.actions,
.section-actions,
.hero-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}

button,
a.button {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  padding: 8px 14px;
  min-height: 40px;
  background: var(--btn-primary-bg);
  color: var(--btn-primary-ink);
  text-decoration: none;
  cursor: pointer;
  font-family: inherit;
  font-weight: 600;
  font-size: 13.5px;
  line-height: 1.2;
  white-space: nowrap;
  max-width: 100%;
  touch-action: manipulation;
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, opacity 150ms ease;
}

button:not(:disabled):hover,
a.button:hover {
  background: var(--btn-primary-hover);
}

button.secondary,
a.secondary {
  background: var(--surface);
  color: var(--text);
  border-color: var(--border);
}

button.secondary:not(:disabled):hover,
a.secondary:hover {
  background: var(--surface-hover);
  border-color: var(--border-strong);
}

button.ghost,
a.ghost {
  background: transparent;
  color: var(--muted);
  border-color: transparent;
  min-height: 34px;
  padding: 6px 10px;
}

button.ghost:not(:disabled):hover,
a.ghost:hover {
  background: var(--surface-hover);
  color: var(--text);
}

button.danger {
  background: var(--danger-solid);
  color: #ffffff;
}

button.danger:not(:disabled):hover {
  opacity: 0.9;
}

button.sm {
  min-height: 34px;
  padding: 6px 11px;
  font-size: 12.5px;
}

button:disabled {
  cursor: not-allowed;
  opacity: 0.52;
}

button:focus-visible,
a:focus-visible,
input:focus-visible,
textarea:focus-visible,
select:focus-visible,
summary:focus-visible,
.table-wrap:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--info-bg);
  color: var(--info-ink);
  font-weight: 600;
  font-size: 13px;
}

.pill[data-tone="success"] {
  background: var(--success-bg);
  color: var(--success-ink);
}

.pill[data-tone="warning"] {
  background: var(--warning-bg);
  color: var(--warning-ink);
}

.pill[data-tone="error"] {
  background: var(--danger-bg);
  color: var(--danger-ink);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.01em;
  white-space: nowrap;
}

.badge::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.badge.queued { background: var(--info-bg); color: var(--info-ink); }
.badge.retrying { background: var(--warning-bg); color: var(--warning-ink); }
.badge.delivered { background: var(--success-bg); color: var(--success-ink); }
.badge.failed { background: var(--danger-bg); color: var(--danger-ink); }

.status-banner,
.message-box {
  padding: 13px 15px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--muted);
  font-size: 13.5px;
  overflow-wrap: anywhere;
}

.status-banner strong {
  display: block;
  margin-bottom: 4px;
  color: inherit;
}

.status-banner.success,
.message-box.success {
  background: var(--success-bg);
  color: var(--success-ink);
  border-color: var(--success-border);
}

.status-banner.warning,
.message-box.warning {
  background: var(--warning-bg);
  color: var(--warning-ink);
  border-color: var(--warning-border);
}

.status-banner.error,
.message-box.error {
  background: var(--danger-bg);
  color: var(--danger-ink);
  border-color: var(--danger-border);
}

label {
  display: grid;
  gap: 6px;
  font-size: 12.5px;
  color: var(--muted);
  font-weight: 600;
}

input:not([type="checkbox"]),
textarea,
select {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 9px 12px;
  min-height: 40px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 14px;
  min-width: 0;
  transition: border-color 150ms ease;
}

input:not([type="checkbox"]):hover,
textarea:hover,
select:hover {
  border-color: var(--border-strong);
}

textarea {
  min-height: 128px;
  resize: vertical;
}

.mono,
code {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

code {
  font-size: 12.5px;
  background: var(--code-bg);
  color: var(--text);
  border-radius: 6px;
  padding: 2px 6px;
  overflow-wrap: anywhere;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

.tiny {
  font-size: 12.5px;
  color: var(--muted);
}

.table-wrap {
  width: 100%;
  overflow: auto;
  max-block-size: min(640px, 72dvh);
  container-type: inline-size;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface);
}

table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
}

thead th {
  position: sticky;
  inset-block-start: 0;
  z-index: 2;
  background: var(--surface-muted);
  color: var(--muted);
  font-weight: 700;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  white-space: nowrap;
  padding: 11px 12px;
  text-align: left;
  border-bottom: 1px solid var(--border);
}

tbody td {
  padding: 12px;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
  font-size: 13.5px;
  overflow-wrap: anywhere;
}

tbody tr:last-child td {
  border-bottom: 0;
}

tbody tr {
  transition: background-color 140ms ease;
}

tbody tr:hover,
tbody tr.selected {
  background: var(--surface-hover);
}

dialog:modal {
  overscroll-behavior: contain;
}

dialog::backdrop {
  background: rgba(2, 6, 23, 0.62);
  backdrop-filter: blur(3px);
  overflow: hidden;
  overscroll-behavior: contain;
}

.detail-dialog,
.confirm-dialog {
  width: min(760px, calc(100dvw - 24px));
  max-height: min(84dvh, 860px);
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow);
}

.confirm-dialog {
  width: min(460px, calc(100dvw - 24px));
}

.dialog-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  padding: 18px 20px;
  border-bottom: 1px solid var(--border);
}

.dialog-body {
  padding: 18px 20px;
  overflow: auto;
  max-height: min(68dvh, 700px);
  display: grid;
  gap: 14px;
}

.dialog-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px 20px;
  border-top: 1px solid var(--border);
  background: var(--surface-muted);
}

pre.json-view {
  margin: 0;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  background: #0b1120;
  color: #e2e8f0;
  border: 1px solid #1e293b;
  color-scheme: dark;
  overflow: auto;
  min-height: 180px;
  max-height: min(46dvh, 520px);
  font-family: var(--font-mono);
  font-size: 12.5px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.toast-region {
  position: fixed;
  inset-block-end: 18px;
  inset-inline-end: 18px;
  z-index: 60;
  display: grid;
  gap: 8px;
  max-width: min(380px, calc(100dvw - 32px));
  pointer-events: none;
}

.toast {
  pointer-events: auto;
  padding: 11px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow);
  font-size: 13.5px;
  font-weight: 500;
}

.toast[data-tone="success"] {
  background: var(--success-bg);
  color: var(--success-ink);
  border-color: var(--success-border);
}

.toast[data-tone="error"] {
  background: var(--danger-bg);
  color: var(--danger-ink);
  border-color: var(--danger-border);
}

@media (max-width: 720px) {
  .topbar-inner {
    padding: 8px 14px;
  }
  .brand-sub {
    display: none;
  }
  .page-head {
    padding: 16px;
  }
  .section {
    padding: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    transition: none !important;
    animation: none !important;
  }
}

@media (forced-colors: active) {
  .nav-link[aria-current="page"] {
    outline: 2px solid Highlight;
  }
}
`;

export const SHARED_CLIENT_HELPERS = `
const THEME_STORAGE_KEY = "ilink-color-scheme";
const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
const themeToggleBtn = document.getElementById("theme-toggle-btn");
const toastRegion = document.getElementById("toast-region");

const getSystemScheme = () =>
  window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

const getStoredScheme = () => {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    return val === "light" || val === "dark" ? val : null;
  } catch {
    return null;
  }
};

const applySchemeMeta = (stored) => {
  if (colorSchemeMeta) {
    colorSchemeMeta.content = stored || "light dark";
  }
};

if (themeToggleBtn) {
  themeToggleBtn.addEventListener("click", () => {
    const currentRendered = getStoredScheme() || getSystemScheme();
    const target = currentRendered === "dark" ? "light" : "dark";
    const systemScheme = getSystemScheme();
    const nextStored = target === systemScheme ? null : target;
    try {
      if (nextStored) {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextStored);
      } else {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
      }
    } catch {}
    applySchemeMeta(nextStored);
  });
}

window.addEventListener("storage", (event) => {
  if (event.key === THEME_STORAGE_KEY) {
    applySchemeMeta(getStoredScheme());
  }
});

const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const badgeClass = (status) => {
  if (status === "queued" || status === "retrying" || status === "delivered" || status === "failed") {
    return status;
  }
  return "queued";
};

const formatTimestamp = (value) => {
  if (!value) return "-";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString("zh-CN", { hour12: false });
};

const formatRelativeTime = (value) => {
  if (!value) return "";
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return "";
  const diffSec = Math.round((Date.now() - ms) / 1000);
  if (Math.abs(diffSec) < 5) return "刚刚";
  if (diffSec > 0 && diffSec < 60) return diffSec + " 秒前";
  if (diffSec >= 60 && diffSec < 3600) return Math.floor(diffSec / 60) + " 分钟前";
  if (diffSec >= 3600 && diffSec < 86400) return Math.floor(diffSec / 3600) + " 小时前";
  if (diffSec >= 86400 && diffSec < 86400 * 30) return Math.floor(diffSec / 86400) + " 天前";
  return "";
};

const showToast = (message, tone = "info") => {
  if (!toastRegion) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.setAttribute("data-tone", tone);
  el.setAttribute("role", "status");
  el.textContent = message;
  toastRegion.appendChild(el);
  window.setTimeout(() => {
    el.remove();
  }, 3400);
};

const copyTextWithToast = async (text, successLabel) => {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successLabel || "已复制到剪贴板", "success");
    return true;
  } catch {
    showToast("复制失败，请检查剪贴板权限", "error");
    return false;
  }
};

const setupDialogLightDismiss = (dialog) => {
  if (!dialog) return;
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    });
  }
};
`;

export const renderAdminDocument = (input: {
  title: string;
  activePage: AdminNavPage;
  adminToken: string;
  pageStyles?: string;
  bodyHtml: string;
  scriptCode: string;
}): string => {
  const encodedToken = escapeHtml(encodeURIComponent(input.adminToken));
  const dashboardHref = `/admin/dashboard?token=${encodedToken}`;
  const qrcodeHref = `/admin/bot/login/qrcode/page?token=${encodedToken}`;
  const deliveriesHref = `/admin/deliveries/page?token=${encodedToken}`;

  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <script id="theme-init">try{var s=localStorage.getItem("ilink-color-scheme");if(s==="light"||s==="dark")document.querySelector('meta[name="color-scheme"]').content=s;}catch(e){}</script>
    <title>${escapeHtml(input.title)} · iLink Console</title>
    <style>${SHARED_CSS}${input.pageStyles ?? ""}</style>
  </head>
  <body>
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" href="${dashboardHref}">
          <span class="brand-mark">${ICONS.logo}</span>
          <span>iLink Console</span>
          <span class="brand-sub">WeChat Notifier</span>
        </a>
        <div class="nav-bar">
          <nav aria-label="主导航">
            <ul class="nav-list">
              <li>
                <a class="nav-link" href="${dashboardHref}"${input.activePage === "dashboard" ? ' aria-current="page"' : ""}>
                  ${ICONS.dashboard}
                  <span>总览</span>
                </a>
              </li>
              <li>
                <a class="nav-link" href="${qrcodeHref}"${input.activePage === "qrcode" ? ' aria-current="page"' : ""}>
                  ${ICONS.qrcode}
                  <span>扫码登录</span>
                </a>
              </li>
              <li>
                <a class="nav-link" href="${deliveriesHref}"${input.activePage === "deliveries" ? ' aria-current="page"' : ""}>
                  ${ICONS.logs}
                  <span>投递日志</span>
                </a>
              </li>
            </ul>
          </nav>
          <button type="button" class="theme-toggle" id="theme-toggle-btn" title="切换深浅色主题">
            <span class="icon-to-light">${ICONS.sun}<span class="sr-only">切换到浅色模式</span></span>
            <span class="icon-to-dark">${ICONS.moon}<span class="sr-only">切换到深色模式</span></span>
          </button>
        </div>
      </div>
    </header>

    <main class="shell">
      ${input.bodyHtml}
    </main>

    <div class="toast-region" id="toast-region" aria-live="polite" aria-atomic="true"></div>

    <script>
      const adminToken = ${serializeForScript(input.adminToken)};
      const authHeaders = (extra = {}) => ({ Authorization: "Bearer " + adminToken, ...extra });
      ${SHARED_CLIENT_HELPERS}
      ${input.scriptCode}
    </script>
  </body>
</html>`;
};
