import { APP_IDENTITY } from '../../../../shared/constants';
import { buildOpenApiSpec } from './openapi.spec';

/**
 * Builds the complete, self-contained HTML for `/api/developers` and `/api/v1/developers`.
 * Inspired by ReadMe.io / Tango Card's three-column interactive API reference,
 * powered directly by `buildOpenApiSpec()` so all 127+ endpoints stay in sync.
 */
export function buildDevDocsHtml(): string {
  const basePath = APP_IDENTITY.API_BASE_PATH;
  const prodBase = 'https://api.storevize.com';
  const spec = buildOpenApiSpec();
  // Escape closing script tags and HTML-sensitive sequences when embedding JSON in <script>
  const specJson = JSON.stringify(spec)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>StoreVize Developer Hub — Headless Commerce API Reference</title>
  <meta name="description" content="Complete interactive REST API reference, guides, schemas, request/response examples, and in-browser Try It console for StoreVize." />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --surface-alt: #f1f5f9;
      --ink: #0f172a;
      --ink-2: #334155;
      --muted: #64748b;
      --line: #e2e8f0;
      --line-strong: #cbd5e1;

      --accent: #2563eb;
      --accent-hover: #1d4ed8;
      --accent-soft: #eff6ff;
      --accent-border: #bfdbfe;

      --ok: #15803d;
      --ok-bg: #ecfdf5;
      --ok-border: #a7f3d0;
      --warn: #b45309;
      --warn-bg: #fffbeb;
      --warn-border: #fde68a;
      --err: #b91c1c;
      --err-bg: #fef2f2;
      --err-border: #fecaca;

      /* Dark console (ReadMe / Tango Card right pane) */
      --console-bg: #0f172a;
      --console-surface: #1e293b;
      --console-surface-2: #283548;
      --console-border: #334155;
      --console-ink: #f8fafc;
      --console-muted: #94a3b8;

      /* HTTP Method colors */
      --m-get: #2563eb;
      --m-post: #059669;
      --m-patch: #d97706;
      --m-put: #7c3aed;
      --m-delete: #dc2626;

      --topbar-h: 60px;
      --sidebar-w: 300px;
      --console-w: 540px;
      --radius: 10px;
      --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.06);
      --shadow-md: 0 4px 12px rgba(15, 23, 42, 0.08);
      --shadow-lg: 0 20px 40px rgba(15, 23, 42, 0.22);
    }

    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; height: 100%; background: var(--bg); color: var(--ink); }
    body {
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    button { font-family: inherit; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

    code, pre, .mono {
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    code {
      font-size: 0.87em;
      background: var(--surface-alt);
      color: var(--ink);
      padding: 2px 6px;
      border-radius: 5px;
      border: 1px solid var(--line);
    }
    pre {
      background: var(--console-bg);
      color: #e2e8f0;
      padding: 14px 16px;
      border-radius: 8px;
      overflow-x: auto;
      font-size: 12.5px;
      line-height: 1.55;
      margin: 12px 0;
      border: 1px solid var(--console-border);
    }
    pre code { background: transparent; border: none; padding: 0; color: inherit; font-size: inherit; }

    /* ================= TOP HEADER ================= */
    .topbar {
      position: sticky;
      top: 0;
      z-index: 100;
      height: var(--topbar-h);
      background: #0b1220;
      color: #fff;
      border-bottom: 1px solid #1e293b;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 20px;
      gap: 16px;
    }
    .topbar-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .mobile-menu-btn {
      display: none;
      background: #1e293b;
      border: 1px solid #334155;
      color: #e2e8f0;
      border-radius: 7px;
      padding: 6px 10px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
    }
    .brand { display: flex; align-items: center; gap: 10px; color: #fff; text-decoration: none; font-weight: 700; font-size: 16px; letter-spacing: -0.02em; }
    .brand:hover { text-decoration: none; }
    .brand-mark {
      width: 30px; height: 30px; border-radius: 8px;
      background: linear-gradient(135deg, #3b82f6, #1d4ed8);
      display: flex; align-items: center; justify-content: center;
      font-weight: 800; font-size: 15px; color: #fff;
      box-shadow: 0 2px 8px rgba(37, 99, 235, 0.45);
    }
    .brand-pill {
      font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px;
      background: rgba(59, 130, 246, 0.18); color: #93c5fd; border: 1px solid rgba(59, 130, 246, 0.35);
      white-space: nowrap;
    }

    .topbar-center { flex: 1; max-width: 420px; display: flex; justify-content: center; }
    .search-trigger {
      width: 100%;
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      background: #162033; border: 1px solid #283548; color: #94a3b8;
      border-radius: 8px; padding: 7px 12px; cursor: pointer; font-size: 13px;
      transition: border-color 0.15s, background 0.15s;
    }
    .search-trigger:hover { border-color: #475569; background: #1e293b; color: #e2e8f0; }
    .search-kbd {
      font-family: 'JetBrains Mono', monospace; font-size: 11px;
      background: #0f172a; border: 1px solid #334155; color: #cbd5e1;
      padding: 1px 6px; border-radius: 5px;
    }

    .topbar-right { display: flex; align-items: center; gap: 10px; }
    .env-select {
      background: #162033; color: #e2e8f0; border: 1px solid #283548;
      border-radius: 7px; padding: 6px 10px; font-size: 12px; font-weight: 500;
      cursor: pointer;
    }
    .auth-btn {
      display: inline-flex; align-items: center; gap: 7px;
      background: #1e293b; color: #f8fafc; border: 1px solid #334155;
      border-radius: 7px; padding: 6px 12px; font-size: 12.5px; font-weight: 600;
      cursor: pointer; white-space: nowrap;
    }
    .auth-btn:hover { background: #283548; border-color: #475569; }
    .auth-dot { width: 8px; height: 8px; border-radius: 50%; background: #64748b; }
    .auth-dot.connected { background: #10b981; box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2); }
    .top-link {
      color: #cbd5e1; font-size: 12.5px; font-weight: 500; padding: 6px 10px;
      border-radius: 7px; white-space: nowrap;
    }
    .top-link:hover { color: #fff; background: #1e293b; text-decoration: none; }

    /* ================= 3-COLUMN SHELL ================= */
    .shell {
      display: grid;
      grid-template-columns: var(--sidebar-w) 6px minmax(320px, 1fr) 6px var(--console-w);
      min-height: calc(100vh - var(--topbar-h));
    }
    .resizer {
      width: 6px;
      cursor: col-resize;
      background: var(--line);
      position: sticky;
      top: var(--topbar-h);
      height: calc(100vh - var(--topbar-h));
      z-index: 20;
      transition: background 0.15s;
      user-select: none;
    }
    .resizer:hover, .resizer.dragging {
      background: var(--accent);
    }
    .resizer-right {
      background: var(--console-border);
    }
    body.resizing {
      cursor: col-resize;
      user-select: none;
    }

    /* ================= LEFT SIDEBAR ================= */
    .sidebar {
      position: sticky;
      top: var(--topbar-h);
      height: calc(100vh - var(--topbar-h));
      background: var(--surface);
      border-right: 1px solid var(--line);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .sidebar-filter {
      padding: 12px 14px;
      border-bottom: 1px solid var(--line);
      background: var(--surface);
    }
    .sidebar-filter input {
      width: 100%;
      padding: 7px 11px;
      border: 1px solid var(--line);
      border-radius: 7px;
      font-size: 12.5px;
      background: var(--bg);
      color: var(--ink);
    }
    .sidebar-filter input:focus { outline: none; border-color: var(--accent); background: #fff; }
    .sidebar-scroll {
      flex: 1;
      overflow-y: auto;
      padding: 10px 0 28px 0;
    }
    .nav-section-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      padding: 14px 16px 6px 16px;
      margin: 0;
    }
    .nav-list { list-style: none; margin: 0; padding: 0; }
    .nav-guide-btn {
      width: 100%;
      text-align: left;
      background: transparent;
      border: none;
      border-left: 3px solid transparent;
      padding: 7px 16px;
      font-size: 13px;
      font-weight: 500;
      color: var(--ink-2);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .nav-guide-btn:hover { background: var(--bg); color: var(--ink); }
    .nav-guide-btn.active {
      background: var(--accent-soft);
      color: var(--accent);
      border-left-color: var(--accent);
      font-weight: 600;
    }

    .nav-group { border-bottom: 1px solid var(--line); }
    .nav-group:last-child { border-bottom: none; }
    .nav-group-toggle {
      width: 100%;
      background: transparent;
      border: none;
      padding: 10px 14px 10px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      cursor: pointer;
      text-align: left;
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ink);
    }
    .nav-group-toggle:hover { background: var(--bg); }
    .nav-group-meta { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .nav-count {
      font-size: 10.5px; font-weight: 600; color: var(--muted);
      background: var(--surface-alt); padding: 1px 6px; border-radius: 999px;
    }
    .nav-chevron { font-size: 10px; color: var(--muted); transition: transform 0.15s; }
    .nav-group.open .nav-chevron { transform: rotate(90deg); }
    .nav-group-items { display: none; list-style: none; margin: 0 0 8px 0; padding: 0; }
    .nav-group.open .nav-group-items { display: block; }

    .nav-op-btn {
      width: 100%;
      background: transparent;
      border: none;
      border-left: 3px solid transparent;
      padding: 6px 14px 6px 16px;
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      text-align: left;
      font-size: 12.5px;
      color: var(--ink-2);
    }
    .nav-op-btn:hover { background: var(--bg); color: var(--ink); }
    .nav-op-btn.active {
      background: var(--accent-soft);
      color: var(--accent);
      border-left-color: var(--accent);
      font-weight: 600;
    }
    .nav-op-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1;
    }

    /* Method badges */
    .m-pill {
      display: inline-flex; align-items: center; justify-content: center;
      font-family: 'JetBrains Mono', monospace;
      font-size: 9.5px; font-weight: 700; letter-spacing: 0.03em;
      text-transform: uppercase;
      border-radius: 4px; color: #fff;
      padding: 2px 5px; min-width: 44px; flex-shrink: 0;
    }
    .m-pill.lg { font-size: 11px; padding: 3px 9px; min-width: 56px; border-radius: 6px; }
    .m-get { background: var(--m-get); }
    .m-post { background: var(--m-post); }
    .m-patch { background: var(--m-patch); }
    .m-put { background: var(--m-put); }
    .m-delete { background: var(--m-delete); }

    /* ================= CENTER DOCUMENTATION COLUMN ================= */
    .center-col {
      background: var(--surface);
      padding: 32px clamp(20px, 3vw, 44px) 72px clamp(20px, 3vw, 44px);
      min-width: 0;
    }
    .doc-container { max-width: 780px; width: 100%; margin: 0 auto; }

    .breadcrumb {
      display: flex; align-items: center; gap: 8px;
      font-size: 12px; font-weight: 600; color: var(--muted);
      text-transform: uppercase; letter-spacing: 0.06em;
      margin-bottom: 10px;
    }
    .doc-title {
      font-size: 28px; font-weight: 800; letter-spacing: -0.025em;
      margin: 0 0 12px 0; color: var(--ink); line-height: 1.25;
    }
    .doc-lead { font-size: 15px; color: var(--ink-2); margin: 0 0 24px 0; line-height: 1.65; }

    .endpoint-bar {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
      background: var(--bg); border: 1px solid var(--line);
      border-radius: 9px; padding: 10px 14px; margin-bottom: 18px;
    }
    .endpoint-path {
      font-family: 'JetBrains Mono', monospace;
      font-size: 13px; font-weight: 500; color: var(--ink);
      word-break: break-all; flex: 1;
    }
    .path-var { color: var(--accent); font-weight: 700; background: var(--accent-soft); padding: 1px 4px; border-radius: 4px; }
    .auth-badge {
      font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 999px;
      white-space: nowrap;
    }
    .auth-badge.bearer { background: #e0e7ff; color: #1e40af; border: 1px solid #c7d2fe; }
    .auth-badge.public { background: var(--ok-bg); color: var(--ok); border: 1px solid var(--ok-border); }
    .auth-badge.hmac { background: var(--warn-bg); color: var(--warn); border: 1px solid var(--warn-border); }

    .copy-mini {
      background: var(--surface); border: 1px solid var(--line); color: var(--ink-2);
      border-radius: 6px; padding: 4px 9px; font-size: 11.5px; font-weight: 600;
      cursor: pointer; white-space: nowrap;
    }
    .copy-mini:hover { background: var(--surface-alt); color: var(--ink); }

    .section-h2 {
      font-size: 17px; font-weight: 700; color: var(--ink);
      margin: 28px 0 12px 0; padding-bottom: 8px;
      border-bottom: 1px solid var(--line);
      display: flex; align-items: center; justify-content: space-between;
    }
    .section-h3 { font-size: 14.5px; font-weight: 700; color: var(--ink); margin: 20px 0 8px 0; }

    /* Parameter tables */
    .param-table-wrap {
      border: 1px solid var(--line);
      border-radius: var(--radius);
      overflow-x: auto;
      margin-bottom: 18px;
      background: var(--surface);
    }
    .param-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .param-table th {
      background: var(--bg); color: var(--muted); text-align: left;
      padding: 9px 14px; font-size: 11px; font-weight: 700;
      text-transform: uppercase; letter-spacing: 0.06em;
      border-bottom: 1px solid var(--line); white-space: nowrap;
    }
    .param-table td {
      padding: 11px 14px; border-bottom: 1px solid var(--line); vertical-align: top;
    }
    .param-table tr:last-child td { border-bottom: none; }
    .param-table tr:hover td { background: #fafcff; }
    .p-name { font-family: 'JetBrains Mono', monospace; font-weight: 600; font-size: 12.5px; color: var(--ink); }
    .p-req { color: var(--err); font-size: 11px; font-weight: 700; margin-left: 5px; }
    .p-opt { color: var(--muted); font-size: 11px; font-weight: 500; margin-left: 5px; }
    .p-type {
      font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 500;
      background: var(--surface-alt); color: var(--ink-2);
      padding: 2px 6px; border-radius: 4px; white-space: nowrap;
    }
    .p-desc { color: var(--ink-2); font-size: 13px; line-height: 1.5; }
    .p-enum { margin-top: 4px; display: flex; flex-wrap: wrap; gap: 4px; }
    .p-enum code { font-size: 11px; padding: 1px 5px; }

    /* Response status list */
    .resp-card {
      border: 1px solid var(--line); border-radius: var(--radius);
      margin-bottom: 10px; overflow: hidden;
    }
    .resp-head {
      display: flex; align-items: center; gap: 10px; padding: 10px 14px;
      background: var(--bg); font-size: 13px; font-weight: 600;
    }
    .status-pill {
      font-family: 'JetBrains Mono', monospace; font-size: 11.5px; font-weight: 700;
      padding: 2px 8px; border-radius: 5px;
    }
    .st-2xx { background: var(--ok-bg); color: var(--ok); border: 1px solid var(--ok-border); }
    .st-3xx { background: var(--accent-soft); color: var(--accent); border: 1px solid var(--accent-border); }
    .st-4xx { background: var(--warn-bg); color: var(--warn); border: 1px solid var(--warn-border); }
    .st-err { background: var(--err-bg); color: var(--err); border: 1px solid var(--err-border); }

    /* Guide components */
    .stat-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px; margin: 20px 0;
    }
    .stat-card {
      background: var(--bg); border: 1px solid var(--line);
      border-radius: var(--radius); padding: 14px 16px;
    }
    .stat-val { font-size: 20px; font-weight: 800; color: var(--ink); letter-spacing: -0.02em; }
    .stat-lbl { font-size: 11.5px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; margin-top: 2px; }

    .callout {
      border: 1px solid var(--line); border-left: 4px solid var(--accent);
      background: var(--accent-soft); border-radius: 8px;
      padding: 14px 16px; margin: 16px 0;
    }
    .callout.warn { border-left-color: var(--warn); background: var(--warn-bg); }
    .callout.ok { border-left-color: var(--ok); background: var(--ok-bg); }
    .callout-title { font-weight: 700; font-size: 13px; color: var(--ink); margin-bottom: 4px; }
    .callout p { margin: 0; font-size: 13px; color: var(--ink-2); }

    .step-list { list-style: none; padding: 0; margin: 16px 0; counter-reset: st; }
    .step-list li {
      counter-increment: st; position: relative;
      padding: 12px 0 12px 42px; border-bottom: 1px solid var(--line);
      font-size: 13.5px; color: var(--ink-2);
    }
    .step-list li:last-child { border-bottom: none; }
    .step-list li::before {
      content: counter(st); position: absolute; left: 0; top: 12px;
      width: 26px; height: 26px; border-radius: 50%;
      background: var(--ink); color: #fff; font-weight: 700; font-size: 12px;
      display: flex; align-items: center; justify-content: center;
    }

    .pager {
      display: flex; justify-content: space-between; gap: 12px;
      margin-top: 40px; padding-top: 20px; border-top: 1px solid var(--line);
    }
    .pager-btn {
      background: var(--bg); border: 1px solid var(--line); border-radius: 8px;
      padding: 10px 14px; cursor: pointer; text-align: left; max-width: 48%;
      transition: border-color 0.15s, background 0.15s;
    }
    .pager-btn:hover { border-color: var(--accent); background: var(--accent-soft); }
    .pager-dir { font-size: 11px; font-weight: 700; text-transform: uppercase; color: var(--muted); }
    .pager-title { font-size: 13px; font-weight: 600; color: var(--ink); margin-top: 2px; }

    /* ================= RIGHT DARK CONSOLE (TRY IT & EXAMPLES) ================= */
    .console-col {
      position: sticky;
      top: var(--topbar-h);
      height: calc(100vh - var(--topbar-h));
      background: var(--console-bg);
      color: var(--console-ink);
      border-left: 1px solid var(--console-border);
      display: flex;
      flex-direction: column;
      overflow-y: auto;
    }
    .console-inner { padding: 20px; display: flex; flex-direction: column; gap: 16px; }
    .console-card {
      background: var(--console-surface);
      border: 1px solid var(--console-border);
      border-radius: var(--radius);
      overflow: hidden;
    }
    .console-card-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 10px 14px; background: #162033;
      border-bottom: 1px solid var(--console-border);
    }
    .console-card-title {
      font-size: 11.5px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.07em; color: var(--console-muted);
    }
    .lang-tabs { display: flex; gap: 4px; flex-wrap: wrap; align-items: center; }
    .lang-tab {
      background: transparent; border: 1px solid transparent; color: var(--console-muted);
      border-radius: 5px; padding: 3px 8px; font-size: 11px; font-weight: 600;
      cursor: pointer; white-space: nowrap;
    }
    .lang-tab:hover { color: #fff; }
    .lang-tab.active { background: var(--console-surface-2); color: #fff; border-color: #475569; }
    .console-copy-btn {
      background: var(--console-surface-2); border: 1px solid #475569; color: #e2e8f0;
      border-radius: 5px; padding: 3px 8px; font-size: 11px; font-weight: 600; cursor: pointer;
      flex-shrink: 0;
    }
    .console-copy-btn:hover { background: #334155; }

    .code-pane {
      margin: 0; border: none; border-radius: 0; background: #0b1220;
      padding: 14px; font-size: 12px; max-height: 260px; overflow: auto;
      white-space: pre; line-height: 1.55;
    }

    /* Postman-style dark JSON editor & response surface */
    .postman-pane {
      background: #1e1e1e;
      color: #d4d4d4;
    }
    .json-editor-wrap {
      position: relative;
      background: #1e1e1e;
      border: 1px solid #3c3c3c;
      border-radius: 6px;
      overflow: hidden;
    }
    .json-editor-wrap:focus-within { border-color: #ff6c37; }
    .json-highlight-layer, .try-textarea {
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      line-height: 1.5;
      padding: 10px 12px;
      margin: 0;
      border: none;
      white-space: pre-wrap;
      word-break: break-word;
      tab-size: 2;
    }
    .json-highlight-layer {
      position: absolute;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
      background: transparent;
      color: #d4d4d4;
    }
    .try-textarea {
      position: relative;
      display: block;
      width: 100%;
      min-height: 120px;
      resize: vertical;
      background: transparent;
      color: transparent;
      caret-color: #ff6c37;
      outline: none;
    }
    .try-textarea::selection { background: rgba(255, 108, 55, 0.28); color: transparent; }

    /* Syntax highlighting tokens */
    .tok-kw { color: #c586c0; font-weight: 500; }
    .tok-str { color: #ce9178; }
    .tok-num { color: #b5cea8; }
    .tok-bool { color: #569cd6; font-weight: 600; }
    .tok-com { color: #6a9955; font-style: italic; }
    .tok-flag { color: #9cdcfe; }
    .tok-url { color: #4ec9b0; }

    /* Postman JSON tokens */
    .tok-jkey { color: #9cdcfe; }
    .tok-jstr { color: #ce9178; }
    .tok-jnum { color: #b5cea8; }
    .tok-jbool { color: #569cd6; font-weight: 600; }
    .tok-jpunc { color: #808080; }

    .try-body { padding: 14px; display: flex; flex-direction: column; gap: 12px; }
    .try-group-title {
      font-size: 10.5px; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.08em; color: #94a3b8; margin-bottom: 6px;
    }
    .try-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 8px; }
    .try-field:last-child { margin-bottom: 0; }
    .try-field label {
      font-size: 11.5px; font-weight: 600; color: #cbd5e1;
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
    }
    .try-input {
      width: 100%;
      background: #0b1220;
      border: 1px solid #334155;
      color: #f8fafc;
      border-radius: 6px;
      padding: 7px 10px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 12px;
    }
    .try-input:focus { outline: none; border-color: #60a5fa; }

    .try-actions { display: flex; gap: 8px; align-items: center; }
    .try-run-btn {
      flex: 1;
      background: linear-gradient(135deg, #2563eb, #1d4ed8);
      color: #fff; border: none; border-radius: 7px;
      padding: 10px 16px; font-size: 13px; font-weight: 700;
      cursor: pointer; transition: filter 0.15s;
    }
    .try-run-btn:hover { filter: brightness(1.1); }
    .try-run-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .try-sub-btn {
      background: #0b1220; border: 1px solid #334155; color: #cbd5e1;
      border-radius: 6px; padding: 4px 8px; font-size: 11px; font-weight: 600; cursor: pointer;
    }
    .try-sub-btn:hover { border-color: #475569; color: #fff; }

    .resp-meta-bar {
      display: flex; align-items: center; gap: 8px; font-size: 11.5px;
      color: var(--console-muted);
    }
    .live-badge {
      font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 700;
      padding: 2px 7px; border-radius: 4px;
    }
    .live-ok { background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); }
    .live-err { background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); }

    .apply-auth-banner {
      background: rgba(16, 185, 129, 0.14);
      border-bottom: 1px solid rgba(16, 185, 129, 0.35);
      padding: 8px 14px;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      font-size: 12px; color: #a7f3d0;
    }
    .apply-auth-btn {
      background: #10b981; color: #052e16; border: none; border-radius: 5px;
      padding: 4px 10px; font-size: 11.5px; font-weight: 700; cursor: pointer; white-space: nowrap;
    }

    /* ================= MODALS (AUTH & SEARCH) ================= */
    .modal-backdrop {
      position: fixed; inset: 0; z-index: 200;
      background: rgba(2, 6, 23, 0.65);
      backdrop-filter: blur(3px);
      display: none; align-items: flex-start; justify-content: center;
      padding: 72px 16px 24px 16px;
    }
    .modal-backdrop.open { display: flex; }
    .modal-box {
      width: 100%; max-width: 560px;
      background: var(--surface); color: var(--ink);
      border-radius: 12px; border: 1px solid var(--line);
      box-shadow: var(--shadow-lg); overflow: hidden;
    }
    .modal-head {
      padding: 14px 18px; border-bottom: 1px solid var(--line);
      display: flex; align-items: center; justify-content: space-between;
      background: var(--bg);
    }
    .modal-head h3 { margin: 0; font-size: 15px; font-weight: 700; }
    .modal-close {
      background: transparent; border: none; font-size: 18px; color: var(--muted);
      cursor: pointer; padding: 2px 6px; border-radius: 5px;
    }
    .modal-close:hover { background: var(--surface-alt); color: var(--ink); }
    .modal-body { padding: 18px; display: flex; flex-direction: column; gap: 14px; }
    .form-field { display: flex; flex-direction: column; gap: 5px; }
    .form-field label { font-size: 12px; font-weight: 600; color: var(--ink-2); }
    .form-field input {
      padding: 8px 11px; border: 1px solid var(--line-strong); border-radius: 7px;
      font-family: 'JetBrains Mono', monospace; font-size: 12.5px; color: var(--ink);
    }
    .form-field input:focus { outline: none; border-color: var(--accent); }
    .modal-actions { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; }
    .btn-primary {
      background: var(--accent); color: #fff; border: none; border-radius: 7px;
      padding: 8px 14px; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-secondary {
      background: var(--surface-alt); color: var(--ink); border: 1px solid var(--line);
      border-radius: 7px; padding: 8px 14px; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .btn-demo {
      background: #059669; color: #fff; border: none; border-radius: 7px;
      padding: 8px 14px; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .btn-demo:hover { background: #047857; }

    .search-input-wrap { padding: 12px 16px; border-bottom: 1px solid var(--line); }
    .search-input-wrap input {
      width: 100%; border: none; font-size: 15px; outline: none; color: var(--ink); background: transparent;
    }
    .search-results { max-height: 380px; overflow-y: auto; padding: 8px; }
    .search-item {
      width: 100%; background: transparent; border: none; text-align: left;
      padding: 9px 12px; border-radius: 8px; cursor: pointer;
      display: flex; align-items: center; gap: 10px;
    }
    .search-item:hover { background: var(--accent-soft); }
    .search-item-meta { font-size: 11.5px; color: var(--muted); }

    /* ================= RESPONSIVE ================= */
    @media (max-width: 1160px) {
      .shell { grid-template-columns: var(--sidebar-w) minmax(0, 1fr); }
      .resizer { display: none; }
      .console-col {
        position: static; height: auto; grid-column: 2;
        border-left: none; border-top: 1px solid var(--console-border);
      }
    }
    @media (max-width: 860px) {
      .mobile-menu-btn { display: inline-flex; }
      .topbar-center { display: none; }
      .top-link { display: none; }
      .shell { grid-template-columns: 1fr; }
      .sidebar {
        display: none; position: fixed; left: 0; top: var(--topbar-h);
        width: 290px; z-index: 150; box-shadow: var(--shadow-lg);
      }
      .sidebar.mobile-open { display: flex; }
      .center-col { padding: 24px 18px 40px 18px; }
      .console-col { grid-column: 1; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-left">
      <button type="button" class="mobile-menu-btn" id="mobileMenuBtn" aria-label="Toggle navigation menu">Menu</button>
      <a href="#guide-getting-started" class="brand">
        <span class="brand-mark">S</span>
        <span>StoreVize</span>
      </a>
      <span class="brand-pill">API Reference v1</span>
    </div>

    <div class="topbar-center">
      <button type="button" class="search-trigger" id="searchTrigger" aria-label="Search endpoints and guides">
        <span>Search 127 endpoints &amp; guides...</span>
        <span class="search-kbd">⌘K</span>
      </button>
    </div>

    <div class="topbar-right">
      <select id="envSelect" class="env-select" aria-label="API Base URL Environment">
        <option value="local">Local (${basePath})</option>
        <option value="prod">Production (api.storevize.com)</option>
      </select>
      <button type="button" class="auth-btn" id="authModalBtn" aria-label="Configure Bearer Token and Store Context">
        <span class="auth-dot" id="authDot"></span>
        <span id="authBtnLabel">Auth &amp; Store</span>
      </button>
      <a href="/api/docs" target="_blank" rel="noopener" class="top-link">Swagger UI</a>
      <a href="${basePath}/platform/openapi" target="_blank" rel="noopener" class="top-link">OpenAPI JSON</a>
    </div>
  </header>

  <div class="shell">
    <nav class="sidebar" id="sidebar" aria-label="API Documentation Navigation">
      <div class="sidebar-filter">
        <input type="search" id="sidebarFilter" placeholder="Filter by API name, method, or path..." aria-label="Filter by API name, method, or path" />
      </div>
      <div class="sidebar-scroll" id="sidebarNav"></div>
    </nav>

    <div class="resizer resizer-left" id="resizerLeft" role="separator" aria-orientation="vertical" aria-label="Resize navigation sidebar" tabindex="0"></div>

    <main class="center-col" id="centerCol">
      <div class="doc-container" id="docContent"></div>
    </main>

    <div class="resizer resizer-right" id="resizerRight" role="separator" aria-orientation="vertical" aria-label="Resize interactive console" tabindex="0"></div>

    <aside class="console-col" id="consoleCol" aria-label="Interactive API Console and Examples">
      <div class="console-inner" id="consoleContent"></div>
    </aside>
  </div>

  <!-- Auth & Context Modal -->
  <div class="modal-backdrop" id="authModal" role="dialog" aria-modal="true" aria-labelledby="authModalTitle">
    <div class="modal-box">
      <div class="modal-head">
        <h3 id="authModalTitle">Session Auth &amp; Store Context</h3>
        <button type="button" class="modal-close" id="closeAuthModal" aria-label="Close modal">&times;</button>
      </div>
      <div class="modal-body">
        <p style="margin:0;font-size:13px;color:var(--muted);">
          Credentials are stored in your browser's <code>localStorage</code> and automatically injected into Try It requests and code snippets.
        </p>
        <div class="form-field">
          <label for="cfgToken">Bearer Token (<code>Authorization: Bearer &lt;token&gt;</code>)</label>
          <input type="text" id="cfgToken" placeholder="Paste token from POST /auth/login or click Use Demo Merchant" />
        </div>
        <div class="form-field">
          <label for="cfgStoreId">Default Store ID (<code>{storeId}</code>)</label>
          <input type="text" id="cfgStoreId" placeholder="store_alder" />
        </div>
        <div class="form-field">
          <label for="cfgSlug">Default Storefront Slug (<code>{slug}</code>)</label>
          <input type="text" id="cfgSlug" placeholder="alder-loom" />
        </div>
        <div id="authModalStatus" style="font-size:12px;color:var(--muted);"></div>
        <div class="modal-actions">
          <button type="button" class="btn-secondary" id="clearAuthBtn">Clear</button>
          <button type="button" class="btn-primary" id="saveAuthBtn">Save Context</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Quick Search Modal (Cmd+K) -->
  <div class="modal-backdrop" id="searchModal" role="dialog" aria-modal="true" aria-label="Quick Search">
    <div class="modal-box">
      <div class="search-input-wrap">
        <input type="text" id="modalSearchInput" placeholder="Search endpoints by path, method, summary, or guide..." aria-label="Search endpoints" />
      </div>
      <div class="search-results" id="modalSearchResults"></div>
    </div>
  </div>

  <script>
    const OPENAPI_SPEC = ${specJson};
    const LOCAL_BASE_PATH = ${JSON.stringify(basePath)};
    const PROD_BASE_URL = ${JSON.stringify(prodBase + basePath)};
  </script>
  <script>
    (function () {
      'use strict';

      const STORAGE_KEY = 'storevize_devdocs_ctx_v1';
      const state = {
        env: 'local',
        token: '',
        storeId: 'store_alder',
        slug: 'alder-loom',
        activeView: { type: 'guide', id: 'getting-started' },
        lang: 'curl',
        respTab: 'live',
        filterText: '',
        sidebarWidth: 300,
        consoleWidth: 540,
        openGroups: new Set(['Authentication & Stores']),
        liveResponses: {},
        tryOverrides: {}
      };

      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        if (saved.token) state.token = saved.token;
        if (saved.storeId) state.storeId = saved.storeId;
        if (saved.slug) state.slug = saved.slug;
        if (saved.env) state.env = saved.env;
        if (typeof saved.sidebarWidth === 'number') state.sidebarWidth = Math.min(480, Math.max(220, saved.sidebarWidth));
        if (typeof saved.consoleWidth === 'number') state.consoleWidth = Math.min(760, Math.max(360, saved.consoleWidth));
      } catch {}

      function applyPaneWidths() {
        document.documentElement.style.setProperty('--sidebar-w', state.sidebarWidth + 'px');
        document.documentElement.style.setProperty('--console-w', state.consoleWidth + 'px');
      }
      applyPaneWidths();

      function saveContext() {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            token: state.token,
            storeId: state.storeId,
            slug: state.slug,
            env: state.env,
            sidebarWidth: state.sidebarWidth,
            consoleWidth: state.consoleWidth
          }));
        } catch {}
        updateAuthIndicator();
      }

      function getBaseUrl() {
        if (state.env === 'prod') return PROD_BASE_URL;
        return location.origin + LOCAL_BASE_PATH;
      }

      function escapeHtml(str) {
        return String(str ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function resolveRef(ref) {
        if (!ref || typeof ref !== 'string' || !ref.startsWith('#/')) return null;
        const parts = ref.slice(2).split('/');
        let cur = OPENAPI_SPEC;
        for (const p of parts) {
          cur = cur && cur[p];
        }
        return cur || null;
      }

      function resolveSchema(schema) {
        if (!schema) return null;
        if (schema.$ref) return resolveSchema(resolveRef(schema.$ref));
        return schema;
      }

      function inferFieldDesc(name, schema) {
        if (schema && schema.description) return schema.description;
        const map = {
          id: 'Unique resource identifier.',
          storeId: 'Tenant-scoped store identifier.',
          slug: 'Public URL slug of the storefront.',
          email: 'Email address.',
          password: 'Account password (min 8 characters).',
          name: 'Display name.',
          title: 'Resource display title.',
          status: 'Lifecycle status value.',
          currency: '3-letter ISO currency code (e.g. INR, USD).',
          price: 'Monetary amount in currency subunit or decimal.',
          amount: 'Monetary amount.',
          sku: 'Stock-keeping unit identifier.',
          stock: 'Available-to-promise inventory quantity.',
          quantity: 'Item quantity.',
          items: 'Array of line items.',
          provider: 'External gateway, marketplace, or carrier provider ID.',
          token: 'Verification or session token.',
          mode: 'Environment mode (sandbox or production).',
          reason: 'Human-readable reason for audit trail.',
          trackingNumber: 'Carrier shipment tracking number.',
          couponCode: 'Promotional discount coupon code.',
          customerName: 'Customer full name.',
          customerEmail: 'Customer email address.',
          paymentProvider: 'Selected payment gateway identifier.',
          shippingAddress: 'Destination shipping address object.',
          orderId: 'Unique order identifier.',
          productId: 'Unique product identifier.',
          warehouseId: 'Warehouse location identifier.',
          domain: 'Custom domain hostname (e.g. shop.example.com).',
          scopes: 'List of granted API permission scopes.',
          url: 'Target HTTPS endpoint URL.',
          events: 'Subscribed webhook event names.'
        };
        if (map[name]) return map[name];
        const human = name.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toLowerCase().trim();
        return 'Value for ' + human + '.';
      }

      function flattenSchemaFields(schema, prefix = '', depth = 0) {
        const resolved = resolveSchema(schema);
        if (!resolved || depth > 2) return [];
        const rows = [];
        const reqSet = new Set(Array.isArray(resolved.required) ? resolved.required : []);
        const props = resolved.properties || {};
        for (const [key, rawProp] of Object.entries(props)) {
          const prop = resolveSchema(rawProp) || rawProp;
          const fieldName = prefix ? prefix + '.' + key : key;
          let typeLabel = prop.type || 'any';
          if (typeLabel === 'array' && prop.items) {
            const itemS = resolveSchema(prop.items);
            typeLabel = 'array<' + (itemS?.type || 'object') + '>';
          }
          rows.push({
            name: fieldName,
            type: typeLabel,
            required: reqSet.has(key),
            description: inferFieldDesc(key, prop),
            enumValues: prop.enum || null
          });
          if (prop.type === 'object' && prop.properties) {
            rows.push(...flattenSchemaFields(prop, fieldName, depth + 1));
          } else if (prop.type === 'array' && prop.items) {
            const itemResolved = resolveSchema(prop.items);
            if (itemResolved && itemResolved.properties) {
              rows.push(...flattenSchemaFields(itemResolved, fieldName + '[]', depth + 1));
            }
          }
        }
        return rows;
      }

      function toShortApiName(method, path, summary) {
        const key = method + ' ' + path;
        const explicit = {
          'GET /platform/health': 'Health check',
          'GET /platform/health/live': 'Liveness probe',
          'GET /platform/health/ready': 'Readiness probe',
          'GET /platform/metrics': 'Prometheus metrics',
          'GET /platform/openapi': 'Get OpenAPI spec',
          'GET /platform/overview': 'Platform overview',
          'PATCH /platform/feature-flags/{key}': 'Toggle feature flag',
          'POST /platform/jobs/process': 'Process job queue',
          'GET /media/{tenantId}/{storeId}/{filename}': 'Get media asset',
          'GET /stores/{storeId}/vault/status': 'Get Vault status',
          'GET /stores/{storeId}/vault/secrets/{category}/{provider}': 'Read Vault secrets',
          'PUT /stores/{storeId}/vault/secrets/{category}/{provider}': 'Write Vault secrets',
          'DELETE /stores/{storeId}/vault/secrets/{category}/{provider}': 'Delete Vault secrets',
          'GET /auth/mode': 'Get environment mode',
          'POST /auth/register': 'Register merchant',
          'POST /auth/login': 'Merchant login',
          'POST /auth/password-reset': 'Request password reset',
          'POST /auth/password-reset/confirm': 'Confirm password reset',
          'POST /auth/verify-email': 'Verify email address',
          'POST /auth/logout': 'Logout session',
          'GET /auth/me': 'Get current profile',
          'POST /auth/stores': 'Create store',
          'PATCH /auth/stores/{storeId}': 'Update store',
          'PATCH /auth/stores/{storeId}/environment': 'Switch store environment',
          'POST /auth/stores/{storeId}/invite': 'Invite team member',
          'POST /stores/{storeId}/catalog/media': 'Upload product media',
          'GET /stores/{storeId}/catalog/products': 'List products',
          'POST /stores/{storeId}/catalog/products': 'Create product',
          'PATCH /stores/{storeId}/catalog/products/{productId}': 'Update product',
          'DELETE /stores/{storeId}/catalog/products/{productId}': 'Delete product',
          'POST /stores/{storeId}/catalog/products/{productId}/duplicate': 'Duplicate product',
          'POST /stores/{storeId}/catalog/products/bulk': 'Bulk update products',
          'POST /stores/{storeId}/catalog/products/import-csv': 'Import products CSV',
          'POST /stores/{storeId}/catalog/categories': 'Create category',
          'PATCH /stores/{storeId}/catalog/categories/{categoryId}': 'Update category',
          'DELETE /stores/{storeId}/catalog/categories/{categoryId}': 'Delete category',
          'GET /stores/{storeId}/commerce/orders': 'List orders',
          'POST /stores/{storeId}/commerce/orders': 'Create order',
          'PATCH /stores/{storeId}/commerce/orders/{orderId}': 'Update order',
          'POST /stores/{storeId}/commerce/orders/{orderId}/refund': 'Refund order',
          'POST /stores/{storeId}/commerce/returns': 'Create RMA return',
          'PATCH /stores/{storeId}/commerce/returns/{rmaId}': 'Update RMA return',
          'GET /stores/{storeId}/commerce/pos/state': 'Get POS state',
          'POST /stores/{storeId}/commerce/pos/sessions': 'Open POS session',
          'POST /stores/{storeId}/commerce/pos/checkout': 'POS checkout',
          'GET /stores/{storeId}/operations/inventory': 'Get ATP inventory',
          'POST /stores/{storeId}/operations/inventory/adjust': 'Adjust inventory',
          'POST /stores/{storeId}/operations/purchase-orders': 'Create purchase order',
          'POST /stores/{storeId}/operations/purchase-orders/{poId}/receive': 'Receive purchase order',
          'GET /stores/{storeId}/operations/customers': 'List customers',
          'POST /stores/{storeId}/operations/customers': 'Create customer',
          'PATCH /stores/{storeId}/operations/customers/{customerId}': 'Update customer',
          'GET /stores/{storeId}/operations/customers/{customerId}/export': 'GDPR export customer',
          'DELETE /stores/{storeId}/operations/customers/{customerId}/erase': 'GDPR erase customer',
          'POST /stores/{storeId}/operations/support/{ticketId}/reply': 'Reply support ticket',
          'GET /stores/{storeId}/operations/b2b-subscriptions': 'List B2B & subscriptions',
          'POST /stores/{storeId}/operations/b2b/quotes/{quoteId}/convert': 'Convert B2B quote',
          'PATCH /stores/{storeId}/operations/subscriptions/{subId}': 'Update subscription',
          'GET /stores/{storeId}/growth/analytics': 'Get store analytics',
          'GET /stores/{storeId}/growth/theme': 'Get active theme',
          'PATCH /stores/{storeId}/growth/theme': 'Update theme tokens',
          'POST /stores/{storeId}/growth/theme/switch': 'Switch storefront theme',
          'POST /stores/{storeId}/growth/theme/restore': 'Restore previous theme',
          'GET /stores/{storeId}/growth/marketing': 'Get marketing & CMS',
          'POST /stores/{storeId}/growth/discounts': 'Create discount',
          'PATCH /stores/{storeId}/growth/discounts/{discountId}': 'Update discount',
          'DELETE /stores/{storeId}/growth/discounts/{discountId}': 'Delete discount',
          'POST /stores/{storeId}/growth/gift-cards': 'Issue gift card',
          'POST /stores/{storeId}/growth/cms': 'Create CMS page',
          'DELETE /stores/{storeId}/growth/cms/{pageId}': 'Delete CMS page',
          'GET /stores/{storeId}/growth/integrations': 'Get integrations & tax',
          'PATCH /stores/{storeId}/growth/payments/{gatewayId}': 'Configure payment gateway',
          'POST /stores/{storeId}/growth/shipping-zones': 'Create shipping zone',
          'DELETE /stores/{storeId}/growth/shipping-zones/{zoneId}': 'Delete shipping zone',
          'POST /stores/{storeId}/growth/tax-rules': 'Create tax rule',
          'PATCH /stores/{storeId}/growth/tax-rules/{taxId}': 'Update tax rule',
          'DELETE /stores/{storeId}/growth/tax-rules/{taxId}': 'Delete tax rule',
          'POST /stores/{storeId}/growth/api-keys': 'Create API key',
          'DELETE /stores/{storeId}/growth/api-keys/{keyId}': 'Revoke API key',
          'POST /stores/{storeId}/growth/webhooks': 'Register webhook',
          'POST /stores/{storeId}/growth/automations': 'Create automation',
          'POST /stores/{storeId}/growth/automations/{ruleId}/test': 'Test automation',
          'POST /stores/{storeId}/growth/currencies': 'Add currency',
          'PATCH /stores/{storeId}/growth/currencies/{code}': 'Update currency',
          'POST /stores/{storeId}/growth/ai-assist': 'AI copywriter assist',
          'POST /stores/{storeId}/growth/gateways/{gatewayId}/test': 'Test payment gateway',
          'POST /stores/{storeId}/growth/integrations/{provider}/test': 'Test integration',
          'POST /stores/{storeId}/growth/webhooks/{webhookId}/test': 'Test webhook',
          'GET /stores/{storeId}/connectors': 'List all 22 connectors',
          'PATCH /stores/{storeId}/connectors/{provider}': 'Configure connector',
          'POST /stores/{storeId}/connectors/{provider}/health': 'Check connector health',
          'POST /stores/{storeId}/connectors/marketplaces/{provider}/push-catalog': 'Push marketplace catalog',
          'POST /stores/{storeId}/connectors/marketplaces/{provider}/sync-inventory': 'Sync marketplace stock',
          'PUT /stores/{storeId}/connectors/marketplaces/{provider}/mappings': 'Save SKU mappings',
          'POST /stores/{storeId}/connectors/marketplaces/{provider}/pull-orders': 'Pull marketplace orders',
          'GET /stores/{storeId}/connectors/marketplaces/{provider}/feed': 'Get marketplace feed',
          'POST /stores/{storeId}/connectors/logistics/rates': 'Compare shipping rates',
          'POST /stores/{storeId}/connectors/logistics/shipments': 'Book AWB shipment',
          'POST /stores/{storeId}/connectors/logistics/shipments/{shipmentId}/schedule-pickup': 'Schedule carrier pickup',
          'POST /stores/{storeId}/connectors/logistics/shipments/{shipmentId}/track': 'Track shipment',
          'POST /stores/{storeId}/connectors/logistics/shipments/{shipmentId}/ndr': 'Submit NDR action',
          'POST /stores/{storeId}/connectors/logistics/shipments/{shipmentId}/cancel': 'Cancel shipment',
          'POST /stores/{storeId}/connectors/logistics/manifests': 'Generate pickup manifest',
          'POST /stores/{storeId}/connectors/logistics/cod/{remittanceId}/settle': 'Settle COD remittance',
          'POST /stores/{storeId}/connectors/webhooks/simulate': 'Simulate connector webhook',
          'POST /webhooks/connectors/{storeSlug}/{provider}': 'Inbound connector webhook',
          'GET /storefront': 'List public storefronts',
          'GET /storefront/{slug}': 'Get storefront payload',
          'POST /storefront/{slug}/quote': 'Compute checkout quote',
          'POST /storefront/{slug}/checkout': 'Place storefront order',
          'POST /storefront/{slug}/payments/initiate': 'Initiate payment',
          'POST /storefront/{slug}/payments/verify': 'Verify payment',
          'GET /storefront/{slug}/customer-orders': 'Lookup customer orders',
          'POST /storefront/{slug}/reviews': 'Submit product review',
          'POST /storefront/{slug}/b2b-quote': 'Request B2B quote',
          'GET /storefront/resolve-host': 'Resolve custom host',
          'GET /storefront/tls-ask': 'On-demand TLS check',
          'GET /stores/{storeId}/domains': 'List custom domains',
          'POST /stores/{storeId}/domains': 'Connect custom domain',
          'POST /stores/{storeId}/domains/{domainId}/verify': 'Verify domain DNS',
          'PATCH /stores/{storeId}/domains/{domainId}': 'Update domain settings',
          'DELETE /stores/{storeId}/domains/{domainId}': 'Disconnect domain',
          'POST /stores/{storeId}/domains/{domainId}/dns-records': 'Add DNS record',
          'PATCH /stores/{storeId}/domains/{domainId}/dns-records/{recordId}': 'Update DNS record',
          'DELETE /stores/{storeId}/domains/{domainId}/dns-records/{recordId}': 'Delete DNS record',
          'GET /stores/{storeId}/domains/{domainId}/export': 'Export DNS/Nginx/Caddy'
        };
        if (explicit[key]) return explicit[key];
        const clean = (summary || path).replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
        return clean.length > 34 ? clean.slice(0, 32) + '...' : clean;
      }

      // Build ordered catalog of all operations grouped by OpenAPI tag
      const operations = [];
      const groups = [];
      const tagOrder = (OPENAPI_SPEC.tags || []).map((t) => t.name);
      const groupMap = new Map();

      for (const tagName of tagOrder) {
        const g = { name: tagName, items: [] };
        groupMap.set(tagName, g);
        groups.push(g);
      }

      const methodOrder = ['get', 'post', 'put', 'patch', 'delete'];
      for (const [pathKey, methods] of Object.entries(OPENAPI_SPEC.paths || {})) {
        for (const m of methodOrder) {
          const op = methods[m];
          if (!op) continue;
          const tag = (op.tags && op.tags[0]) || 'Platform & Observability';
          if (!groupMap.has(tag)) {
            const g = { name: tag, items: [] };
            groupMap.set(tag, g);
            groups.push(g);
          }
          const id = 'op-' + m + '-' + pathKey.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '');
          const resolvedParams = (op.parameters || []).map((p) => (p.$ref ? resolveRef(p.$ref) : p)).filter(Boolean);
          const item = {
            id,
            type: 'op',
            method: m.toUpperCase(),
            path: pathKey,
            tag,
            shortName: toShortApiName(m.toUpperCase(), pathKey, op.summary || pathKey),
            summary: op.summary || pathKey,
            description: op.description || op.summary || '',
            requiresBearer: Array.isArray(op.security) && op.security.some((s) => s.bearerAuth !== undefined),
            parameters: resolvedParams,
            requestBody: op.requestBody || null,
            responses: op.responses || {}
          };
          operations.push(item);
          groupMap.get(tag).items.push(item);
        }
      }

      const GUIDES = [
        { id: 'getting-started', title: '1. Getting Started' },
        { id: 'authentication', title: '2. Authentication & Multi-Tenancy' },
        { id: 'integration', title: '3. Custom Storefront Integration' },
        { id: 'webhooks', title: '4. Webhooks & Signatures' },
        { id: 'errors', title: '5. Errors, Idempotency & Rate Limits' },
        { id: 'glossary', title: '6. Glossary' }
      ];

      const ALL_NAV_ITEMS = [
        ...GUIDES.map((g) => ({ type: 'guide', id: g.id, title: g.title })),
        ...operations
      ];

      function buildDefaultExampleBody(op) {
        if (!op.requestBody || !op.requestBody.content) return null;
        const jsonMedia = op.requestBody.content['application/json'];
        if (!jsonMedia) return null;
        if (jsonMedia.example !== undefined) return jsonMedia.example;
        const schema = resolveSchema(jsonMedia.schema);
        if (!schema || !schema.properties) return {};
        const obj = {};
        for (const [k, rawP] of Object.entries(schema.properties)) {
          const p = resolveSchema(rawP) || rawP;
          if (p.example !== undefined) obj[k] = p.example;
          else if (p.enum && p.enum.length) obj[k] = p.enum[0];
          else if (p.type === 'number' || p.type === 'integer') obj[k] = 100;
          else if (p.type === 'boolean') obj[k] = true;
          else if (p.type === 'array') obj[k] = [];
          else if (p.type === 'object') obj[k] = {};
          else obj[k] = 'sample_' + k;
        }
        return obj;
      }

      function exampleFromSchema(schema, depth = 0) {
        const s = resolveSchema(schema);
        if (!s || depth > 3) return {};
        if (s.example !== undefined) return s.example;
        if (s.type === 'array') return s.items ? [exampleFromSchema(s.items, depth + 1)] : [];
        if (s.type === 'object' || s.properties) {
          const o = {};
          for (const [k, p] of Object.entries(s.properties || {})) {
            const rp = resolveSchema(p) || p;
            if (rp.example !== undefined) o[k] = rp.example;
            else if (rp.enum && rp.enum.length) o[k] = rp.enum[0];
            else if (rp.type === 'number' || rp.type === 'integer') o[k] = 100;
            else if (rp.type === 'boolean') o[k] = true;
            else if (rp.type === 'array') o[k] = [];
            else if (rp.type === 'object' || rp.properties) o[k] = exampleFromSchema(rp, depth + 1);
            else o[k] = 'sample_' + k;
          }
          return o;
        }
        return s.type === 'number' || s.type === 'integer' ? 100 : s.type === 'boolean' ? true : 'sample';
      }

      function getExampleResponse(op) {
        const resps = op.responses || {};
        const okCode = ['200', '201', '202'].find((c) => resps[c]) || Object.keys(resps)[0];
        if (!okCode) return { code: '200', body: { ok: true } };
        const r = resps[okCode];
        const jsonMedia = r?.content?.['application/json'];
        if (jsonMedia?.example !== undefined) return { code: okCode, body: jsonMedia.example };
        if (jsonMedia?.schema) return { code: okCode, body: exampleFromSchema(jsonMedia.schema) };
        return { code: okCode, body: { ok: true } };
      }

      function getParamDefault(p) {
        if (p.name === 'storeId') return state.storeId || 'store_alder';
        if (p.name === 'slug' || p.name === 'storeSlug') return state.slug || 'alder-loom';
        if (p.schema && p.schema.example !== undefined) return String(p.schema.example);
        if (p.schema && p.schema.enum && p.schema.enum.length) return String(p.schema.enum[0]);
        const fallbacks = {
          orderId: 'ord_9182',
          productId: 'prod_lamp_01',
          categoryId: 'cat_lighting',
          customerId: 'cust_1',
          provider: 'amazon',
          rmaId: 'rma_1',
          poId: 'po_1',
          shipmentId: 'shp_1',
          quoteId: 'q_1',
          subId: 'sub_1',
          discountId: 'disc_1',
          zoneId: 'zone_1',
          taxId: 'tax_1',
          keyId: 'key_1',
          ticketId: 'ticket_1',
          domainId: 'dom_1',
          recordId: 'dns_1',
          remittanceId: 'cod_1',
          ruleId: 'rule_1',
          pageId: 'page_1',
          gatewayId: 'razorpay',
          webhookId: 'wh_1',
          code: 'INR',
          key: 'ai_assist',
          tenantId: 'ten_1',
          filename: 'lamp.png',
          category: 'payments'
        };
        return fallbacks[p.name] || '';
      }

      function getOpInputs(op) {
        if (!state.tryOverrides[op.id]) {
          const pathVals = {};
          const queryVals = {};
          const headerVals = {};
          for (const p of op.parameters) {
            const val = getParamDefault(p);
            if (p.in === 'path') pathVals[p.name] = val;
            else if (p.in === 'query') queryVals[p.name] = p.required ? val : '';
            else if (p.in === 'header') {
              headerVals[p.name] = p.name.toLowerCase() === 'idempotency-key' ? 'idem-' + Math.random().toString(36).slice(2, 10) : val;
            }
          }
          const bodyObj = buildDefaultExampleBody(op);
          state.tryOverrides[op.id] = {
            path: pathVals,
            query: queryVals,
            headers: headerVals,
            body: bodyObj !== null ? JSON.stringify(bodyObj, null, 2) : ''
          };
        } else {
          // Keep storeId and slug synced with global context if unchanged
          const ov = state.tryOverrides[op.id];
          if (ov.path.storeId !== undefined && state.storeId) ov.path.storeId = state.storeId;
          if (ov.path.slug !== undefined && state.slug) ov.path.slug = state.slug;
          if (ov.path.storeSlug !== undefined && state.slug) ov.path.storeSlug = state.slug;
        }
        return state.tryOverrides[op.id];
      }

      function buildResolvedUrl(op, ov) {
        let p = op.path;
        for (const [k, v] of Object.entries(ov.path)) {
          p = p.replace('{' + k + '}', encodeURIComponent(v || k));
        }
        const qs = new URLSearchParams();
        for (const [k, v] of Object.entries(ov.query)) {
          if (v !== undefined && v !== '') qs.append(k, v);
        }
        const qStr = qs.toString();
        return getBaseUrl() + p + (qStr ? '?' + qStr : '');
      }

      function highlightJson(text) {
        if (!text) return '';
        const re = /("(?:\\\\.|[^"\\\\])*"(?=\\s*:))|("(?:\\\\.|[^"\\\\])*")|(\\b-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?\\b)|(\\b(?:true|false|null)\\b)|([{}\\[\\],:])/g;
        let out = '';
        let last = 0;
        let m;
        while ((m = re.exec(text)) !== null) {
          if (m.index > last) out += escapeHtml(text.slice(last, m.index));
          const tok = m[0];
          let cls = 'tok-jpunc';
          if (m[1]) cls = 'tok-jkey';
          else if (m[2]) cls = 'tok-jstr';
          else if (m[3]) cls = 'tok-jnum';
          else if (m[4]) cls = 'tok-jbool';
          out += '<span class="' + cls + '">' + escapeHtml(tok) + '</span>';
          last = re.lastIndex;
        }
        if (last < text.length) out += escapeHtml(text.slice(last));
        return out;
      }

      function highlightCode(code, lang) {
        if (!code) return '';
        if (lang === 'json') return highlightJson(code);
        const kwList = 'const|let|var|await|async|import|from|export|return|if|else|new|using|namespace|package|public|class|object|val|def|fn|func|mut|use|try|catch|echo|print|println|console|requests|fetch|curl|HttpClient|HttpRequest|HttpResponse|BodyPublishers|BodyHandlers|StringContent|Encoding|MediaType|header|headers|url|json|data|res|resp|client|req|body';
        let re;
        if (lang === 'curl') {
          re = /(\\/\\/[^\\n]*)|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*')|(https?:\\/\\/[^\\s"']+)|(\\s-[A-Za-z]+\\b|\\bcurl\\b)|(\\b(?:GET|POST|PUT|PATCH|DELETE)\\b)/g;
        } else {
          re = new RegExp('(\\\\/\\\\/[^\\\\n]*|#[^\\\\n]*)|("(?:\\\\\\\\.|[^"\\\\\\\\])*"|\\\\x27(?:\\\\\\\\.|[^\\\\x27\\\\\\\\])*\\\\x27)|(\\\\b(?:' + kwList + ')\\\\b)|(\\\\b(?:true|false|True|False|null|None|nil)\\\\b)|(\\\\b\\\\d+(?:\\\\.\\\\d+)?\\\\b)', 'g');
        }
        let out = '';
        let last = 0;
        let m;
        while ((m = re.exec(code)) !== null) {
          if (m.index > last) out += escapeHtml(code.slice(last, m.index));
          const tok = m[0];
          let cls = 'tok-kw';
          if (lang === 'curl') {
            if (m[1]) cls = 'tok-com';
            else if (m[2]) cls = 'tok-str';
            else if (m[3]) cls = 'tok-url';
            else if (m[4]) cls = 'tok-flag';
            else if (m[5]) cls = 'tok-bool';
          } else {
            if (m[1]) cls = 'tok-com';
            else if (m[2]) cls = 'tok-str';
            else if (m[3]) cls = 'tok-kw';
            else if (m[4]) cls = 'tok-bool';
            else if (m[5]) cls = 'tok-num';
          }
          out += '<span class="' + cls + '">' + escapeHtml(tok) + '</span>';
          last = re.lastIndex;
        }
        if (last < code.length) out += escapeHtml(code.slice(last));
        return out;
      }

      const SNIPPET_LANGS = [
        { id: 'curl', label: 'cURL' },
        { id: 'js', label: 'JavaScript' },
        { id: 'py', label: 'Python' },
        { id: 'java', label: 'Java' },
        { id: 'kotlin', label: 'Kotlin' },
        { id: 'php', label: 'PHP' },
        { id: 'go', label: 'Go' },
        { id: 'rust', label: 'Rust' },
        { id: 'scala', label: 'Scala' },
        { id: 'csharp', label: 'C#' }
      ];

      function buildSnippet(op, ov, lang) {
        const url = buildResolvedUrl(op, ov);
        const headers = {};
        if (op.requiresBearer) {
          headers['Authorization'] = 'Bearer ' + (state.token || '<your_bearer_token>');
        }
        const hasBody = ['POST', 'PATCH', 'PUT'].includes(op.method) && ov.body.trim().length > 0;
        if (hasBody) headers['Content-Type'] = 'application/json';
        for (const [hk, hv] of Object.entries(ov.headers)) {
          if (hv) headers[hk] = hv;
        }
        const rawBody = hasBody ? ov.body.trim() : '';
        const compactBody = hasBody ? ov.body.replace(/\\s+/g, ' ').trim() : '';
        const escDq = (s) => s.replace(/\\\\/g, '\\\\\\\\').replace(/"/g, '\\\\"');

        if (lang === 'curl') {
          const lines = ['curl -X ' + op.method + ' "' + url + '"'];
          for (const [k, v] of Object.entries(headers)) {
            lines.push('  -H "' + k + ': ' + v + '"');
          }
          if (hasBody) {
            lines.push("  -d '" + compactBody.replace(/'/g, "\\\\'") + "'");
          }
          return lines.join(' \\\\\\n');
        }

        if (lang === 'js') {
          let bodyPart = '';
          if (hasBody) {
            bodyPart = ',\\n  body: JSON.stringify(' + rawBody + ')';
          }
          return (
            'const response = await fetch("' + url + '", {\\n' +
            '  method: "' + op.method + '",\\n' +
            '  headers: ' + JSON.stringify(headers, null, 2).replace(/\\n/g, '\\n  ') +
            bodyPart + '\\n' +
            '});\\n' +
            'const data = await response.json();\\n' +
            'console.log(response.status, data);'
          );
        }

        if (lang === 'py') {
          let py = 'import requests\\n\\n';
          py += 'url = "' + url + '"\\n';
          py += 'headers = ' + JSON.stringify(headers, null, 2) + '\\n';
          if (hasBody) {
            py += 'payload = ' + rawBody + '\\n\\n';
            py += 'res = requests.' + op.method.toLowerCase() + '(url, headers=headers, json=payload)\\n';
          } else {
            py += '\\nres = requests.' + op.method.toLowerCase() + '(url, headers=headers)\\n';
          }
          py += 'print(res.status_code, res.json())';
          return py;
        }

        if (lang === 'java') {
          let s = 'import java.net.URI;\\nimport java.net.http.*;\\n\\n';
          s += 'HttpClient client = HttpClient.newHttpClient();\\n';
          s += 'HttpRequest.Builder req = HttpRequest.newBuilder()\\n';
          s += '  .uri(URI.create("' + url + '"))\\n';
          for (const [k, v] of Object.entries(headers)) {
            s += '  .header("' + escDq(k) + '", "' + escDq(v) + '")\\n';
          }
          if (hasBody) {
            s += '  .method("' + op.method + '", HttpRequest.BodyPublishers.ofString("' + escDq(compactBody) + '"));\\n';
          } else {
            s += '  .method("' + op.method + '", HttpRequest.BodyPublishers.noBody());\\n';
          }
          s += 'HttpResponse<String> res = client.send(req.build(), HttpResponse.BodyHandlers.ofString());\\n';
          s += 'System.out.println(res.statusCode() + " " + res.body());';
          return s;
        }

        if (lang === 'kotlin') {
          let s = 'import java.net.URI\\nimport java.net.http.*\\n\\n';
          s += 'val client = HttpClient.newHttpClient()\\n';
          s += 'val req = HttpRequest.newBuilder()\\n';
          s += '  .uri(URI.create("' + url + '"))\\n';
          for (const [k, v] of Object.entries(headers)) {
            s += '  .header("' + escDq(k) + '", "' + escDq(v) + '")\\n';
          }
          if (hasBody) {
            s += '  .method("' + op.method + '", HttpRequest.BodyPublishers.ofString("' + escDq(compactBody) + '"))\\n';
          } else {
            s += '  .method("' + op.method + '", HttpRequest.BodyPublishers.noBody())\\n';
          }
          s += '  .build()\\n';
          s += 'val res = client.send(req, HttpResponse.BodyHandlers.ofString())\\n';
          s += 'println("' + '$' + '{res.statusCode()} ' + '$' + '{res.body()}")';
          return s;
        }

        if (lang === 'php') {
          let s = '<?php\\n$ch = curl_init("' + url + '");\\n';
          s += 'curl_setopt($ch, CURLOPT_CUSTOMREQUEST, "' + op.method + '");\\n';
          s += 'curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\\n';
          const hdrList = Object.entries(headers).map(([k, v]) => '"' + escDq(k + ': ' + v) + '"');
          if (hdrList.length) {
            s += 'curl_setopt($ch, CURLOPT_HTTPHEADER, [' + hdrList.join(', ') + ']);\\n';
          }
          if (hasBody) {
            s += "curl_setopt($ch, CURLOPT_POSTFIELDS, '" + compactBody.replace(/'/g, "\\\\'") + "');\\n";
          }
          s += '$res = curl_exec($ch);\\n';
          s += 'echo curl_getinfo($ch, CURLINFO_HTTP_CODE) . " " . $res;';
          return s;
        }

        if (lang === 'go') {
          let s = 'package main\\nimport (\\n  "fmt"\\n  "io"\\n  "net/http"\\n' + (hasBody ? '  "strings"\\n' : '') + ')\\n\\n';
          s += 'func main() {\\n';
          if (hasBody) {
            s += '  body := strings.NewReader("' + escDq(compactBody) + '")\\n';
            s += '  req, _ := http.NewRequest("' + op.method + '", "' + url + '", body)\\n';
          } else {
            s += '  req, _ := http.NewRequest("' + op.method + '", "' + url + '", nil)\\n';
          }
          for (const [k, v] of Object.entries(headers)) {
            s += '  req.Header.Set("' + escDq(k) + '", "' + escDq(v) + '")\\n';
          }
          s += '  res, _ := http.DefaultClient.Do(req)\\n';
          s += '  defer res.Body.Close()\\n';
          s += '  data, _ := io.ReadAll(res.Body)\\n';
          s += '  fmt.Println(res.StatusCode, string(data))\\n}';
          return s;
        }

        if (lang === 'rust') {
          let s = 'use reqwest::Client;\\n\\n';
          s += 'let client = Client::new();\\n';
          s += 'let res = client.' + op.method.toLowerCase() + '("' + url + '")\\n';
          for (const [k, v] of Object.entries(headers)) {
            s += '  .header("' + escDq(k) + '", "' + escDq(v) + '")\\n';
          }
          if (hasBody) {
            s += '  .body("' + escDq(compactBody) + '")\\n';
          }
          s += '  .send().await?;\\n';
          s += 'println!("{} {}", res.status(), res.text().await?);';
          return s;
        }

        if (lang === 'scala') {
          let s = 'import java.net.URI\\nimport java.net.http._\\n\\n';
          s += 'val client = HttpClient.newHttpClient()\\n';
          s += 'val req = HttpRequest.newBuilder()\\n';
          s += '  .uri(URI.create("' + url + '"))\\n';
          for (const [k, v] of Object.entries(headers)) {
            s += '  .header("' + escDq(k) + '", "' + escDq(v) + '")\\n';
          }
          if (hasBody) {
            s += '  .method("' + op.method + '", HttpRequest.BodyPublishers.ofString("' + escDq(compactBody) + '"))\\n';
          } else {
            s += '  .method("' + op.method + '", HttpRequest.BodyPublishers.noBody())\\n';
          }
          s += '  .build()\\n';
          s += 'val res = client.send(req, HttpResponse.BodyHandlers.ofString())\\n';
          s += 'println(s"' + '$' + '{res.statusCode} ' + '$' + '{res.body}")';
          return s;
        }

        // C#
        let cs = 'using System.Net.Http;\\nusing System.Text;\\n\\n';
        cs += 'using var client = new HttpClient();\\n';
        cs += 'var req = new HttpRequestMessage(new HttpMethod("' + op.method + '"), "' + url + '");\\n';
        for (const [k, v] of Object.entries(headers)) {
          if (k.toLowerCase() !== 'content-type') {
            cs += 'req.Headers.TryAddWithoutValidation("' + escDq(k) + '", "' + escDq(v) + '");\\n';
          }
        }
        if (hasBody) {
          cs += 'req.Content = new StringContent("' + escDq(compactBody) + '", Encoding.UTF8, "application/json");\\n';
        }
        cs += 'var res = await client.SendAsync(req);\\n';
        cs += 'Console.WriteLine($"' + '{(int)res.StatusCode} {await res.Content.ReadAsStringAsync()}");';
        return cs;
      }

      // ================= RENDER SIDEBAR =================
      function renderSidebar() {
        const q = state.filterText.trim().toLowerCase();
        const navEl = document.getElementById('sidebarNav');
        let html = '';

        const matchedGuides = GUIDES.filter((g) => !q || g.title.toLowerCase().includes(q));
        if (matchedGuides.length) {
          html += '<p class="nav-section-label">Developer Guides</p><ul class="nav-list">';
          for (const g of matchedGuides) {
            const active = state.activeView.type === 'guide' && state.activeView.id === g.id ? ' active' : '';
            html += '<li><button type="button" class="nav-guide-btn' + active + '" data-nav-type="guide" data-nav-id="' + escapeHtml(g.id) + '">' + escapeHtml(g.title) + '</button></li>';
          }
          html += '</ul>';
        }

        html += '<p class="nav-section-label">API Reference (' + operations.length + ')</p>';
        for (const g of groups) {
          const filteredOps = g.items.filter((op) => {
            if (!q) return true;
            return (
              op.shortName.toLowerCase().includes(q) ||
              op.path.toLowerCase().includes(q) ||
              op.summary.toLowerCase().includes(q) ||
              op.method.toLowerCase().includes(q) ||
              g.name.toLowerCase().includes(q)
            );
          });
          if (!filteredOps.length) continue;
          const isOpen = Boolean(q) || state.openGroups.has(g.name);
          html += '<div class="nav-group' + (isOpen ? ' open' : '') + '" data-group-name="' + escapeHtml(g.name) + '">';
          html += '<button type="button" class="nav-group-toggle" aria-expanded="' + isOpen + '">';
          html += '<span>' + escapeHtml(g.name) + '</span>';
          html += '<span class="nav-group-meta"><span class="nav-count">' + filteredOps.length + '</span><span class="nav-chevron">&#9654;</span></span>';
          html += '</button><ul class="nav-group-items">';
          for (const op of filteredOps) {
            const active = state.activeView.type === 'op' && state.activeView.id === op.id ? ' active' : '';
            html += '<li><button type="button" class="nav-op-btn' + active + '" data-nav-type="op" data-nav-id="' + escapeHtml(op.id) + '" title="' + escapeHtml(op.method + ' ' + op.path) + '">';
            html += '<span class="m-pill m-' + op.method.toLowerCase() + '">' + op.method + '</span>';
            html += '<span class="nav-op-label">' + escapeHtml(op.shortName) + '</span>';
            html += '</button></li>';
          }
          html += '</ul></div>';
        }
        navEl.innerHTML = html;
      }

      // ================= RENDER GUIDE =================
      function renderGuide(guideId) {
        const docEl = document.getElementById('docContent');
        const conEl = document.getElementById('consoleContent');

        const guidesHtml = {
          'getting-started': \`
            <div class="breadcrumb">Developer Guides &middot; Overview</div>
            <h1 class="doc-title">StoreVize Headless Commerce API</h1>
            <p class="doc-lead">Build custom storefronts, mobile apps, POS terminals, and merchant dashboards on top of StoreVize. Every domain—catalog, orders, ATP inventory, payments, 22 connectors, custom DNS, and analytics—is exposed via this REST API.</p>
            <div class="stat-grid">
              <div class="stat-card"><div class="stat-val">\${operations.length}</div><div class="stat-lbl">REST Endpoints</div></div>
              <div class="stat-card"><div class="stat-val">\${groups.length}</div><div class="stat-lbl">Domain Modules</div></div>
              <div class="stat-card"><div class="stat-val">OpenAPI 3.1</div><div class="stat-lbl">Machine Spec</div></div>
              <div class="stat-card"><div class="stat-val">HMAC-SHA256</div><div class="stat-lbl">Bearer Sessions</div></div>
            </div>
            <div class="callout">
              <div class="callout-title">Base URLs</div>
              <p><strong>Local Development:</strong> <code>\${escapeHtml(location.origin + LOCAL_BASE_PATH)}</code><br/>
              <strong>Production:</strong> <code>\${escapeHtml(PROD_BASE_URL)}</code></p>
            </div>
            <h2 class="section-h2">Quick Start in 3 Steps</h2>
            <ol class="step-list">
              <li><strong>Start the backend:</strong> Run <code>npm run dev</code> locally or <code>docker compose up -d --build</code> to launch NestJS + PostgreSQL + Redis on port <code>:3000</code>.</li>
              <li><strong>Authenticate:</strong> Call <code>POST /auth/register</code> or <code>POST /auth/login</code>, then click <strong>Apply to Session</strong> (or paste your token in <strong>Auth &amp; Store</strong>).</li>
              <li><strong>Try any endpoint live:</strong> Select an endpoint from the left sidebar, inspect its header/query/body fields, and click <strong>Try It!</strong> in the right console.</li>
            </ol>
            <pre><code>curl -X GET "\${escapeHtml(getBaseUrl())}/platform/health"</code></pre>
          \`,
          'authentication': \`
            <div class="breadcrumb">Developer Guides &middot; Security</div>
            <h1 class="doc-title">Authentication &amp; Multi-Tenancy</h1>
            <p class="doc-lead">StoreVize uses HMAC-SHA256 signed Bearer tokens for merchant endpoints and store-scoped RBAC (<code>owner</code>, <code>admin</code>, <code>manager</code>, <code>staff</code>, <code>viewer</code>).</p>
            <h2 class="section-h2">Auth Modes</h2>
            <div class="param-table-wrap"><table class="param-table">
              <thead><tr><th>Scope</th><th>Header / Param</th><th>Description</th></tr></thead>
              <tbody>
                <tr><td class="p-name">Merchant APIs</td><td><code>Authorization: Bearer &lt;token&gt;</code></td><td class="p-desc">Required for all <code>/stores/{storeId}/*</code> and <code>/auth/me</code> endpoints. Enforces tenant isolation.</td></tr>
                <tr><td class="p-name">Public Storefront</td><td><code>{slug}</code> path parameter</td><td class="p-desc">No token needed for <code>/storefront/{slug}/*</code> shopper browsing, quoting, and checkout.</td></tr>
                <tr><td class="p-name">Inbound Webhooks</td><td><code>X-StoreVize-Signature</code></td><td class="p-desc">Hex HMAC-SHA256 signature of <code>{storeSlug}:{provider}:{rawJsonBody}</code>.</td></tr>
              </tbody>
            </table></div>
            <div class="callout ok">
              <div class="callout-title">Scoped Headless API Keys</div>
              <p>Create read/write API keys with granular scopes (<code>catalog:read</code>, <code>orders:read</code>, <code>orders:write</code>) via <code>POST /stores/{storeId}/growth/api-keys</code> for server-side storefront integrations.</p>
            </div>
          \`,
          'integration': \`
            <div class="breadcrumb">Developer Guides &middot; Architecture</div>
            <h1 class="doc-title">Custom Storefront Integration</h1>
            <p class="doc-lead">Connect React, Next.js, Vue, Astro, or native mobile apps to StoreVize while keeping your merchant operations unified.</p>
            <ol class="step-list">
              <li><strong>Render the storefront catalog:</strong> Call <code>GET /storefront/{slug}</code>. Pass <code>If-None-Match</code> with the returned <code>ETag</code> header for zero-payload <code>304 Not Modified</code> caching.</li>
              <li><strong>Calculate live cart totals:</strong> Call <code>POST /storefront/{slug}/quote</code> to compute volume tiers, option modifiers, coupons, shipping, and GST/tax.</li>
              <li><strong>Place idempotent orders:</strong> Send <code>POST /storefront/{slug}/checkout</code> with a unique <code>Idempotency-Key</code> header to prevent duplicate charges on network retries.</li>
              <li><strong>Initiate &amp; verify payment:</strong> Call <code>POST /storefront/{slug}/payments/initiate</code>, then verify server-side via <code>POST /storefront/{slug}/payments/verify</code>.</li>
              <li><strong>Subscribe to real-time events:</strong> Register outbound webhooks via <code>POST /stores/{storeId}/growth/webhooks</code> for <code>order.created</code> and <code>order.paid</code>.</li>
            </ol>
            <div class="callout warn">
              <div class="callout-title">CORS Allowlist</div>
              <p>Add your custom storefront origin to <code>CORS_ORIGINS</code> in <code>.env</code> so browser requests from your domain are permitted.</p>
            </div>
          \`,
          'webhooks': \`
            <div class="breadcrumb">Developer Guides &middot; Events</div>
            <h1 class="doc-title">Webhooks &amp; Signatures</h1>
            <p class="doc-lead">Receive real-time notifications for order lifecycle events, or ingest signed carrier/marketplace updates.</p>
            <h2 class="section-h2">Inbound Connector Verification</h2>
            <p>All inbound webhooks sent to <code>POST /webhooks/connectors/{storeSlug}/{provider}</code> must include the <code>X-StoreVize-Signature</code> header computed as:</p>
            <pre><code>HMAC_SHA256(secret, "&#36;{storeSlug}:&#36;{provider}:&#36;{rawJsonBody}")</code></pre>
            <p>Duplicate <code>eventId</code> payloads are automatically deduplicated by the idempotency store.</p>
          \`,
          'errors': \`
            <div class="breadcrumb">Developer Guides &middot; Reliability</div>
            <h1 class="doc-title">Errors, Idempotency &amp; Rate Limits</h1>
            <p class="doc-lead">Every error response follows a standardized JSON envelope without leaking internal stack traces or filesystem paths.</p>
            <pre><code>{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Validation failed.",
  "requestId": "req_8d3f2c90-1b42-4c6e-9f2a",
  "timestamp": "2026-12-17T00:00:00.000Z"
}</code></pre>
            <h2 class="section-h2">HTTP Status Codes</h2>
            <div class="param-table-wrap"><table class="param-table">
              <thead><tr><th>Status</th><th>Meaning</th></tr></thead>
              <tbody>
                <tr><td><code>400</code></td><td class="p-desc">Validation error or malformed JSON payload.</td></tr>
                <tr><td><code>401</code></td><td class="p-desc">Missing, expired, or invalid Bearer token.</td></tr>
                <tr><td><code>403</code></td><td class="p-desc">Cross-tenant access denied or insufficient RBAC role.</td></tr>
                <tr><td><code>404</code></td><td class="p-desc">Resource not found in the active store scope.</td></tr>
                <tr><td><code>409</code></td><td class="p-desc">Idempotency conflict or insufficient ATP inventory.</td></tr>
                <tr><td><code>429</code></td><td class="p-desc">Rate limit exceeded for the route group.</td></tr>
              </tbody>
            </table></div>
          \`,
          'glossary': \`
            <div class="breadcrumb">Developer Guides &middot; Reference</div>
            <h1 class="doc-title">Glossary</h1>
            <p class="doc-lead">Key commerce and platform terms used across StoreVize endpoints.</p>
            <div class="param-table-wrap"><table class="param-table">
              <thead><tr><th>Term</th><th>Definition</th></tr></thead>
              <tbody>
                <tr><td class="p-name">storeId</td><td class="p-desc">Unique tenant-scoped store identifier (e.g. <code>store_alder</code>).</td></tr>
                <tr><td class="p-name">slug</td><td class="p-desc">Public URL-safe storefront identifier (e.g. <code>alder-loom</code>).</td></tr>
                <tr><td class="p-name">ATP</td><td class="p-desc">Available-to-Promise inventory across multi-warehouse locations.</td></tr>
                <tr><td class="p-name">RMA</td><td class="p-desc">Return Merchandise Authorization for customer returns &amp; restocking.</td></tr>
                <tr><td class="p-name">AWB / NDR</td><td class="p-desc">Air Waybill tracking number and Non-Delivery Report for logistics carriers.</td></tr>
                <tr><td class="p-name">Idempotency-Key</td><td class="p-desc">Client-generated UUID header guaranteeing at-most-once execution on retries.</td></tr>
              </tbody>
            </table></div>
          \`
        };

        docEl.innerHTML = (guidesHtml[guideId] || guidesHtml['getting-started']) + renderPager('guide', guideId);

        conEl.innerHTML = \`
          <div class="console-card">
            <div class="console-card-head">
              <span class="console-card-title">Quick Health Check</span>
              <button type="button" class="console-copy-btn" id="guideRunHealthBtn">Run Live</button>
            </div>
            <pre class="code-pane"><code>curl -s "\${escapeHtml(getBaseUrl())}/platform/health"</code></pre>
            <div id="guideHealthOut" style="display:none;padding:12px 14px;border-top:1px solid var(--console-border);font-family:'JetBrains Mono',monospace;font-size:12px;color:#34d399;white-space:pre-wrap;"></div>
          </div>
          <div class="console-card">
            <div class="console-card-head">
              <span class="console-card-title">Active Session Context</span>
            </div>
            <div class="try-body" style="font-size:12.5px;color:#cbd5e1;">
              <div><strong>Base URL:</strong> <code style="background:#0b1220;color:#93c5fd;border-color:#334155;">\${escapeHtml(getBaseUrl())}</code></div>
              <div><strong>Store ID:</strong> <code style="background:#0b1220;color:#f8fafc;border-color:#334155;">\${escapeHtml(state.storeId)}</code></div>
              <div><strong>Store Slug:</strong> <code style="background:#0b1220;color:#f8fafc;border-color:#334155;">\${escapeHtml(state.slug)}</code></div>
              <div><strong>Bearer Auth:</strong> \${state.token ? '<span style="color:#34d399;font-weight:700;">Configured</span>' : '<span style="color:#fbbf24;">Not set (click Auth &amp; Store)</span>'}</div>
            </div>
          </div>
        \`;

        const healthBtn = document.getElementById('guideRunHealthBtn');
        if (healthBtn) {
          healthBtn.addEventListener('click', async () => {
            const out = document.getElementById('guideHealthOut');
            out.style.display = 'block';
            out.textContent = 'Checking ' + getBaseUrl() + '/platform/health ...';
            try {
              const r = await fetch(getBaseUrl() + '/platform/health');
              const data = await r.json();
              out.textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(data, null, 2);
            } catch (err) {
              out.style.color = '#f87171';
              out.textContent = 'Error: ' + err.message;
            }
          });
        }
      }

      // ================= RENDER ENDPOINT =================
      function renderParamTable(title, rows) {
        if (!rows || !rows.length) return '';
        let html = '<h2 class="section-h2">' + escapeHtml(title) + '</h2>';
        html += '<div class="param-table-wrap"><table class="param-table">';
        html += '<thead><tr><th style="width:28%">Field</th><th style="width:16%">Type</th><th>Description</th></tr></thead><tbody>';
        for (const r of rows) {
          html += '<tr>';
          html += '<td><span class="p-name">' + escapeHtml(r.name) + '</span>' + (r.required ? '<span class="p-req">* required</span>' : '<span class="p-opt">optional</span>') + '</td>';
          html += '<td><span class="p-type">' + escapeHtml(r.type) + '</span></td>';
          html += '<td class="p-desc">' + escapeHtml(r.description);
          if (r.enumValues && r.enumValues.length) {
            html += '<div class="p-enum">' + r.enumValues.map((v) => '<code>' + escapeHtml(v) + '</code>').join('') + '</div>';
          }
          html += '</td></tr>';
        }
        html += '</tbody></table></div>';
        return html;
      }

      function renderEndpoint(opId) {
        const op = operations.find((o) => o.id === opId) || operations[0];
        if (!op) return;
        const ov = getOpInputs(op);

        const pathHighlighted = escapeHtml(LOCAL_BASE_PATH + op.path).replace(/\{([^}]+)\}/g, '<span class="path-var">{$1}</span>');
        const isWebhook = op.path.startsWith('/webhooks/');
        const authBadge = op.requiresBearer
          ? '<span class="auth-badge bearer">Bearer Auth</span>'
          : isWebhook
            ? '<span class="auth-badge hmac">HMAC Signature</span>'
            : '<span class="auth-badge public">Public</span>';

        // Build parameter tables
        const headerRows = [];
        if (op.requiresBearer) {
          headerRows.push({
            name: 'Authorization',
            type: 'string',
            required: true,
            description: 'Merchant HMAC-SHA256 session token formatted as Bearer <token>.'
          });
        }
        if (['POST', 'PATCH', 'PUT'].includes(op.method) && op.requestBody) {
          headerRows.push({
            name: 'Content-Type',
            type: 'string',
            required: true,
            description: 'Must be application/json for JSON request payloads.'
          });
        }
        for (const p of op.parameters.filter((x) => x.in === 'header')) {
          headerRows.push({
            name: p.name,
            type: p.schema?.type || 'string',
            required: Boolean(p.required),
            description: inferFieldDesc(p.name, p.description ? { description: p.description } : p.schema)
          });
        }

        const pathRows = op.parameters.filter((x) => x.in === 'path').map((p) => ({
          name: p.name,
          type: p.schema?.type || 'string',
          required: true,
          description: inferFieldDesc(p.name, p.description ? { description: p.description } : p.schema),
          enumValues: p.schema?.enum || null
        }));

        const queryRows = op.parameters.filter((x) => x.in === 'query').map((p) => ({
          name: p.name,
          type: p.schema?.type || 'string',
          required: Boolean(p.required),
          description: inferFieldDesc(p.name, p.description ? { description: p.description } : p.schema),
          enumValues: p.schema?.enum || null
        }));

        const bodySchema = op.requestBody?.content?.['application/json']?.schema;
        let bodyRows = flattenSchemaFields(bodySchema);
        if (!bodyRows.length && op.requestBody) {
          const exBody = buildDefaultExampleBody(op);
          if (exBody && typeof exBody === 'object' && !Array.isArray(exBody)) {
            bodyRows = Object.entries(exBody).map(([k, v]) => ({
              name: k,
              type: Array.isArray(v) ? 'array' : typeof v,
              required: false,
              description: inferFieldDesc(k, {})
            }));
          }
        }

        let responsesHtml = '<h2 class="section-h2">Responses</h2>';
        for (const [code, r] of Object.entries(op.responses)) {
          const cls = code.startsWith('2') ? 'st-2xx' : code.startsWith('3') ? 'st-3xx' : code.startsWith('4') ? 'st-4xx' : 'st-err';
          responsesHtml += '<div class="resp-card"><div class="resp-head"><span class="status-pill ' + cls + '">' + escapeHtml(code) + '</span><span>' + escapeHtml(r.description || 'Response') + '</span></div></div>';
        }

        const docEl = document.getElementById('docContent');
        docEl.innerHTML =
          '<div class="breadcrumb">' + escapeHtml(op.tag) + '</div>' +
          '<h1 class="doc-title">' + escapeHtml(op.summary) + '</h1>' +
          '<div class="endpoint-bar">' +
            '<span class="m-pill lg m-' + op.method.toLowerCase() + '">' + op.method + '</span>' +
            '<span class="endpoint-path">' + pathHighlighted + '</span>' +
            authBadge +
            '<button type="button" class="copy-mini" id="copyPathBtn">Copy URL</button>' +
          '</div>' +
          '<p class="doc-lead">' + escapeHtml(op.description) + '</p>' +
          renderParamTable('Headers', headerRows) +
          renderParamTable('Path Parameters', pathRows) +
          renderParamTable('Query Parameters', queryRows) +
          renderParamTable('Request Body', bodyRows) +
          responsesHtml +
          renderPager('op', op.id);

        document.getElementById('copyPathBtn')?.addEventListener('click', () => {
          navigator.clipboard?.writeText(buildResolvedUrl(op, ov));
          const b = document.getElementById('copyPathBtn');
          if (b) { b.textContent = 'Copied!'; setTimeout(() => { b.textContent = 'Copy URL'; }, 1200); }
        });

        renderConsole(op, ov);
      }

      // ================= RENDER RIGHT CONSOLE =================
      function renderConsole(op, ov) {
        const conEl = document.getElementById('consoleContent');
        const exResp = getExampleResponse(op);
        const live = state.liveResponses[op.id];
        const hasBody = ['POST', 'PATCH', 'PUT'].includes(op.method) && (op.requestBody || ov.body);

        const pathFields = op.parameters.filter((p) => p.in === 'path');
        const queryFields = op.parameters.filter((p) => p.in === 'query');
        const headerFields = op.parameters.filter((p) => p.in === 'header');

        let inputsHtml = '';
        if (pathFields.length) {
          inputsHtml += '<div><div class="try-group-title">Path Parameters</div>';
          for (const p of pathFields) {
            inputsHtml += '<div class="try-field"><label for="tp_' + p.name + '"><span>' + escapeHtml(p.name) + ' <span style="color:#f87171;">*</span></span></label>';
            inputsHtml += '<input class="try-input" id="tp_' + p.name + '" data-kind="path" data-name="' + escapeHtml(p.name) + '" value="' + escapeHtml(ov.path[p.name] || '') + '" /></div>';
          }
          inputsHtml += '</div>';
        }
        if (queryFields.length) {
          inputsHtml += '<div><div class="try-group-title">Query Parameters</div>';
          for (const p of queryFields) {
            inputsHtml += '<div class="try-field"><label for="tq_' + p.name + '"><span>' + escapeHtml(p.name) + '</span><span style="color:#64748b;font-weight:400;">' + escapeHtml(p.schema?.type || 'string') + '</span></label>';
            inputsHtml += '<input class="try-input" id="tq_' + p.name + '" data-kind="query" data-name="' + escapeHtml(p.name) + '" placeholder="' + escapeHtml(p.schema?.example ?? '') + '" value="' + escapeHtml(ov.query[p.name] || '') + '" /></div>';
          }
          inputsHtml += '</div>';
        }
        if (headerFields.length || op.requiresBearer) {
          inputsHtml += '<div><div class="try-group-title">Headers</div>';
          if (op.requiresBearer) {
            inputsHtml += '<div class="try-field"><label><span>Authorization</span><button type="button" class="try-sub-btn" id="openAuthFromConsole">' + (state.token ? 'Edit Token' : 'Set Token') + '</button></label>';
            inputsHtml += '<input class="try-input" id="tryBearerInput" placeholder="Bearer <token>" value="' + escapeHtml(state.token ? 'Bearer ' + state.token : '') + '" /></div>';
          }
          for (const p of headerFields) {
            const isIdem = p.name.toLowerCase() === 'idempotency-key';
            inputsHtml += '<div class="try-field"><label for="th_' + p.name + '"><span>' + escapeHtml(p.name) + '</span>' + (isIdem ? '<button type="button" class="try-sub-btn" id="genIdemBtn">Generate</button>' : '') + '</label>';
            inputsHtml += '<input class="try-input" id="th_' + p.name + '" data-kind="header" data-name="' + escapeHtml(p.name) + '" value="' + escapeHtml(ov.headers[p.name] || '') + '" /></div>';
          }
          inputsHtml += '</div>';
        }
        if (hasBody) {
          inputsHtml += '<div><div class="try-field"><label for="tryBodyInput"><span>Body (JSON)</span><span style="display:flex;gap:6px;"><button type="button" class="try-sub-btn" id="fmtBodyBtn">Format</button><button type="button" class="try-sub-btn" id="rstBodyBtn">Reset</button></span></label>';
          inputsHtml += '<div class="json-editor-wrap"><pre class="json-highlight-layer" aria-hidden="true"><code id="tryBodyHighlight">' + highlightJson(ov.body + (ov.body.endsWith('\\n') ? ' ' : '')) + '</code></pre>';
          inputsHtml += '<textarea class="try-textarea" id="tryBodyInput" spellcheck="false">' + escapeHtml(ov.body) + '</textarea></div></div></div>';
        }

        const activeRespTab = live ? state.respTab : 'example';
        let respMetaHtml = '';
        let respBodyText = '';
        let applyAuthHtml = '';

        if (activeRespTab === 'live' && live) {
          const ok = live.status >= 200 && live.status < 400;
          respMetaHtml = '<span class="live-badge ' + (ok ? 'live-ok' : 'live-err') + '">' + live.status + ' ' + escapeHtml(live.statusText) + '</span><span>' + live.durationMs + ' ms</span>';
          respBodyText = live.bodyText;
          if (live.detectedToken) {
            applyAuthHtml = '<div class="apply-auth-banner"><span>Session token detected in response!</span><button type="button" class="apply-auth-btn" id="applyDetectedAuthBtn">Apply to Session</button></div>';
          }
        } else {
          respMetaHtml = '<span class="live-badge live-ok">' + escapeHtml(exResp.code) + ' Example</span>';
          respBodyText = JSON.stringify(exResp.body, null, 2);
        }

        const langTabsHtml = SNIPPET_LANGS.map((l) =>
          '<button type="button" class="lang-tab' + (state.lang === l.id ? ' active' : '') + '" data-lang="' + l.id + '">' + l.label + '</button>'
        ).join('');
        const trimmedResp = respBodyText.trim();
        const respHtml = (trimmedResp.startsWith('{') || trimmedResp.startsWith('['))
          ? highlightJson(respBodyText)
          : escapeHtml(respBodyText);

        conEl.innerHTML =
          '<div class="console-card">' +
            '<div class="console-card-head">' +
              '<div class="lang-tabs">' + langTabsHtml + '</div>' +
              '<button type="button" class="console-copy-btn" id="copySnippetBtn">Copy</button>' +
            '</div>' +
            '<pre class="code-pane"><code id="snippetCode">' + highlightCode(buildSnippet(op, ov, state.lang), state.lang) + '</code></pre>' +
          '</div>' +

          '<div class="console-card">' +
            '<div class="console-card-head">' +
              '<span class="console-card-title">Try It In Browser</span>' +
              '<span style="font-size:11px;color:#64748b;" class="mono">' + op.method + '</span>' +
            '</div>' +
            '<div class="try-body">' +
              inputsHtml +
              '<div class="try-actions"><button type="button" class="try-run-btn" id="tryRunBtn">Try It!</button></div>' +
            '</div>' +
          '</div>' +

          '<div class="console-card">' +
            '<div class="console-card-head">' +
              '<div class="lang-tabs">' +
                '<button type="button" class="lang-tab' + (activeRespTab === 'live' ? ' active' : '') + '" data-rtab="live">Live Response</button>' +
                '<button type="button" class="lang-tab' + (activeRespTab === 'example' ? ' active' : '') + '" data-rtab="example">Example (' + escapeHtml(exResp.code) + ')</button>' +
              '</div>' +
              '<div class="resp-meta-bar">' + respMetaHtml + '<button type="button" class="console-copy-btn" id="copyRespBtn">Copy</button></div>' +
            '</div>' +
            applyAuthHtml +
            '<pre class="code-pane postman-pane" style="max-height:340px;"><code id="respCode">' + respHtml + '</code></pre>' +
          '</div>';

        // Bind console events
        conEl.querySelectorAll('[data-lang]').forEach((btn) => {
          btn.addEventListener('click', () => {
            state.lang = btn.getAttribute('data-lang');
            renderConsole(op, ov);
          });
        });
        conEl.querySelectorAll('[data-rtab]').forEach((btn) => {
          btn.addEventListener('click', () => {
            state.respTab = btn.getAttribute('data-rtab');
            renderConsole(op, ov);
          });
        });
        const refreshSnippet = () => {
          const sc = document.getElementById('snippetCode');
          if (sc) sc.innerHTML = highlightCode(buildSnippet(op, ov, state.lang), state.lang);
        };
        conEl.querySelectorAll('[data-kind]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const kind = inp.getAttribute('data-kind');
            const name = inp.getAttribute('data-name');
            ov[kind][name] = inp.value;
            refreshSnippet();
          });
        });
        const bearerInp = document.getElementById('tryBearerInput');
        if (bearerInp) {
          bearerInp.addEventListener('input', () => {
            state.token = bearerInp.value.replace(/^Bearer\\s+/i, '').trim();
            saveContext();
            refreshSnippet();
          });
        }
        const bodyInp = document.getElementById('tryBodyInput');
        const bodyHl = document.getElementById('tryBodyHighlight');
        if (bodyInp) {
          bodyInp.addEventListener('input', () => {
            ov.body = bodyInp.value;
            if (bodyHl) bodyHl.innerHTML = highlightJson(ov.body + (ov.body.endsWith('\\n') ? ' ' : ''));
            refreshSnippet();
          });
          bodyInp.addEventListener('scroll', () => {
            const pre = bodyHl?.parentElement;
            if (pre) {
              pre.scrollTop = bodyInp.scrollTop;
              pre.scrollLeft = bodyInp.scrollLeft;
            }
          });
        }
        document.getElementById('openAuthFromConsole')?.addEventListener('click', openAuthModal);
        document.getElementById('genIdemBtn')?.addEventListener('click', () => {
          const val = 'idem-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
          ov.headers['Idempotency-Key'] = val;
          renderConsole(op, ov);
        });
        document.getElementById('fmtBodyBtn')?.addEventListener('click', () => {
          try {
            ov.body = JSON.stringify(JSON.parse(ov.body), null, 2);
            renderConsole(op, ov);
          } catch {}
        });
        document.getElementById('rstBodyBtn')?.addEventListener('click', () => {
          const b = buildDefaultExampleBody(op);
          ov.body = b !== null ? JSON.stringify(b, null, 2) : '';
          renderConsole(op, ov);
        });
        document.getElementById('copySnippetBtn')?.addEventListener('click', () => {
          navigator.clipboard?.writeText(buildSnippet(op, ov, state.lang));
          const b = document.getElementById('copySnippetBtn');
          if (b) { b.textContent = 'Copied!'; setTimeout(() => { b.textContent = 'Copy'; }, 1200); }
        });
        document.getElementById('copyRespBtn')?.addEventListener('click', () => {
          navigator.clipboard?.writeText(document.getElementById('respCode')?.textContent || '');
          const b = document.getElementById('copyRespBtn');
          if (b) { b.textContent = 'Copied!'; setTimeout(() => { b.textContent = 'Copy'; }, 1200); }
        });
        document.getElementById('applyDetectedAuthBtn')?.addEventListener('click', () => {
          if (live && live.detectedToken) {
            state.token = live.detectedToken;
            if (live.detectedStoreId) state.storeId = live.detectedStoreId;
            if (live.detectedSlug) state.slug = live.detectedSlug;
            saveContext();
            renderConsole(op, ov);
          }
        });
        document.getElementById('tryRunBtn')?.addEventListener('click', () => executeTryIt(op, ov));
      }

      async function executeTryIt(op, ov) {
        const btn = document.getElementById('tryRunBtn');
        if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
        const url = buildResolvedUrl(op, ov);
        const headers = { Accept: 'application/json' };
        if (op.requiresBearer && state.token) headers['Authorization'] = 'Bearer ' + state.token;
        for (const [k, v] of Object.entries(ov.headers)) {
          if (v) headers[k] = v;
        }
        let body;
        if (['POST', 'PATCH', 'PUT'].includes(op.method) && ov.body.trim()) {
          headers['Content-Type'] = 'application/json';
          body = ov.body;
        }
        const t0 = performance.now();
        try {
          const resp = await fetch(url, { method: op.method, headers, body });
          const durationMs = Math.round(performance.now() - t0);
          const raw = await resp.text();
          let bodyText = raw;
          let detectedToken = '';
          let detectedStoreId = '';
          let detectedSlug = '';
          try {
            const parsed = JSON.parse(raw);
            bodyText = JSON.stringify(parsed, null, 2);
            if (parsed && typeof parsed.token === 'string') {
              detectedToken = parsed.token;
              if (Array.isArray(parsed.stores) && parsed.stores[0]) {
                detectedStoreId = parsed.stores[0].id || '';
                detectedSlug = parsed.stores[0].slug || '';
              } else if (parsed.store) {
                detectedStoreId = parsed.store.id || '';
                detectedSlug = parsed.store.slug || '';
              }
            }
          } catch {}
          state.liveResponses[op.id] = {
            status: resp.status,
            statusText: resp.statusText,
            durationMs,
            bodyText,
            detectedToken,
            detectedStoreId,
            detectedSlug
          };
          state.respTab = 'live';
        } catch (err) {
          state.liveResponses[op.id] = {
            status: 0,
            statusText: 'Network Error',
            durationMs: Math.round(performance.now() - t0),
            bodyText: err.message || 'Request failed'
          };
          state.respTab = 'live';
        }
        renderConsole(op, ov);
      }

      // ================= PAGER & NAVIGATION =================
      function renderPager(type, id) {
        const idx = ALL_NAV_ITEMS.findIndex((x) => x.type === type && x.id === id);
        if (idx === -1) return '';
        const prev = idx > 0 ? ALL_NAV_ITEMS[idx - 1] : null;
        const next = idx < ALL_NAV_ITEMS.length - 1 ? ALL_NAV_ITEMS[idx + 1] : null;
        let html = '<div class="pager">';
        if (prev) {
          const label = prev.type === 'guide' ? prev.title : prev.method + ' ' + prev.path;
          html += '<button type="button" class="pager-btn" data-nav-type="' + prev.type + '" data-nav-id="' + escapeHtml(prev.id) + '"><div class="pager-dir">&larr; Previous</div><div class="pager-title">' + escapeHtml(label) + '</div></button>';
        } else {
          html += '<div></div>';
        }
        if (next) {
          const label = next.type === 'guide' ? next.title : next.method + ' ' + next.path;
          html += '<button type="button" class="pager-btn" style="text-align:right;" data-nav-type="' + next.type + '" data-nav-id="' + escapeHtml(next.id) + '"><div class="pager-dir">Next &rarr;</div><div class="pager-title">' + escapeHtml(label) + '</div></button>';
        }
        html += '</div>';
        return html;
      }

      function navigateTo(type, id, pushHash = true) {
        state.activeView = { type, id };
        if (type === 'op') {
          const op = operations.find((o) => o.id === id);
          if (op) state.openGroups.add(op.tag);
        }
        if (pushHash) {
          history.replaceState(null, '', '#' + (type === 'guide' ? 'guide-' + id : id));
        }
        renderSidebar();
        if (type === 'guide') renderGuide(id);
        else renderEndpoint(id);
        document.getElementById('sidebar')?.classList.remove('mobile-open');
        window.scrollTo({ top: 0, behavior: 'instant' });
      }

      // ================= AUTH MODAL & DEMO LOGIN =================
      function updateAuthIndicator() {
        const dot = document.getElementById('authDot');
        const lbl = document.getElementById('authBtnLabel');
        if (state.token) {
          dot?.classList.add('connected');
          if (lbl) lbl.textContent = state.storeId || 'Authenticated';
        } else {
          dot?.classList.remove('connected');
          if (lbl) lbl.textContent = 'Auth & Store';
        }
      }

      function openAuthModal() {
        document.getElementById('cfgToken').value = state.token;
        document.getElementById('cfgStoreId').value = state.storeId;
        document.getElementById('cfgSlug').value = state.slug;
        document.getElementById('authModalStatus').textContent = '';
        document.getElementById('authModal').classList.add('open');
      }

      document.getElementById('authModalBtn').addEventListener('click', openAuthModal);
      document.getElementById('closeAuthModal').addEventListener('click', () => document.getElementById('authModal').classList.remove('open'));
      document.getElementById('saveAuthBtn').addEventListener('click', () => {
        state.token = document.getElementById('cfgToken').value.trim();
        state.storeId = document.getElementById('cfgStoreId').value.trim() || 'store_alder';
        state.slug = document.getElementById('cfgSlug').value.trim() || 'alder-loom';
        saveContext();
        document.getElementById('authModal').classList.remove('open');
        navigateTo(state.activeView.type, state.activeView.id, false);
      });
      document.getElementById('clearAuthBtn').addEventListener('click', () => {
        state.token = '';
        saveContext();
        document.getElementById('cfgToken').value = '';
        document.getElementById('authModalStatus').textContent = 'Token cleared.';
      });

      // ================= QUICK SEARCH MODAL =================
      function renderModalSearch(q) {
        const term = q.trim().toLowerCase();
        const resEl = document.getElementById('modalSearchResults');
        const matches = ALL_NAV_ITEMS.filter((it) => {
          if (!term) return true;
          if (it.type === 'guide') return it.title.toLowerCase().includes(term);
          return it.shortName.toLowerCase().includes(term) || it.path.toLowerCase().includes(term) || it.summary.toLowerCase().includes(term) || it.method.toLowerCase().includes(term);
        }).slice(0, 24);
        if (!matches.length) {
          resEl.innerHTML = '<div style="padding:16px;text-align:center;color:var(--muted);font-size:13px;">No matching endpoints or guides.</div>';
          return;
        }
        resEl.innerHTML = matches.map((it) => {
          if (it.type === 'guide') {
            return '<button type="button" class="search-item" data-nav-type="guide" data-nav-id="' + escapeHtml(it.id) + '"><span class="m-pill" style="background:#334155;">GUIDE</span><div><div style="font-weight:600;font-size:13px;">' + escapeHtml(it.title) + '</div></div></button>';
          }
          return '<button type="button" class="search-item" data-nav-type="op" data-nav-id="' + escapeHtml(it.id) + '"><span class="m-pill m-' + it.method.toLowerCase() + '">' + it.method + '</span><div style="min-width:0;"><div style="font-size:13px;font-weight:600;color:var(--ink);">' + escapeHtml(it.shortName) + '</div><div class="search-item-meta mono">' + escapeHtml(it.path) + '</div></div></button>';
        }).join('');
      }

      function openSearchModal() {
        document.getElementById('searchModal').classList.add('open');
        const inp = document.getElementById('modalSearchInput');
        inp.value = '';
        renderModalSearch('');
        setTimeout(() => inp.focus(), 20);
      }
      document.getElementById('searchTrigger').addEventListener('click', openSearchModal);
      document.getElementById('modalSearchInput').addEventListener('input', (e) => renderModalSearch(e.target.value));
      document.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          openSearchModal();
        } else if (e.key === 'Escape') {
          document.getElementById('searchModal').classList.remove('open');
          document.getElementById('authModal').classList.remove('open');
        }
      });

      // Global click delegation for nav & modals
      document.addEventListener('click', (e) => {
        const target = e.target;
        if (target.classList?.contains('modal-backdrop')) {
          target.classList.remove('open');
          return;
        }
        const toggle = target.closest?.('.nav-group-toggle');
        if (toggle) {
          const grp = toggle.closest('.nav-group');
          const gName = grp?.getAttribute('data-group-name');
          const open = grp.classList.toggle('open');
          if (gName) {
            if (open) state.openGroups.add(gName);
            else state.openGroups.delete(gName);
          }
          toggle.setAttribute('aria-expanded', String(open));
          return;
        }
        const navBtn = target.closest?.('[data-nav-type][data-nav-id]');
        if (navBtn) {
          document.getElementById('searchModal').classList.remove('open');
          navigateTo(navBtn.getAttribute('data-nav-type'), navBtn.getAttribute('data-nav-id'));
        }
      });

      document.getElementById('sidebarFilter').addEventListener('input', (e) => {
        state.filterText = e.target.value;
        renderSidebar();
      });
      document.getElementById('envSelect').value = state.env;
      document.getElementById('envSelect').addEventListener('change', (e) => {
        state.env = e.target.value;
        saveContext();
        navigateTo(state.activeView.type, state.activeView.id, false);
      });
      document.getElementById('mobileMenuBtn').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('mobile-open');
      });

      // ================= RESIZABLE SIDEBARS =================
      function initResizer(el, side) {
        if (!el) return;
        el.addEventListener('mousedown', (e) => {
          e.preventDefault();
          el.classList.add('dragging');
          document.body.classList.add('resizing');
          const startX = e.clientX;
          const startW = side === 'left' ? state.sidebarWidth : state.consoleWidth;
          function onMove(ev) {
            const dx = ev.clientX - startX;
            if (side === 'left') {
              state.sidebarWidth = Math.min(480, Math.max(220, startW + dx));
            } else {
              state.consoleWidth = Math.min(760, Math.max(360, startW - dx));
            }
            applyPaneWidths();
          }
          function onUp() {
            el.classList.remove('dragging');
            document.body.classList.remove('resizing');
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            saveContext();
          }
          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        });
        el.addEventListener('keydown', (e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          const step = e.shiftKey ? 40 : 16;
          if (side === 'left') {
            state.sidebarWidth = Math.min(480, Math.max(220, state.sidebarWidth + (e.key === 'ArrowRight' ? step : -step)));
          } else {
            state.consoleWidth = Math.min(760, Math.max(360, state.consoleWidth + (e.key === 'ArrowLeft' ? step : -step)));
          }
          applyPaneWidths();
          saveContext();
        });
      }
      initResizer(document.getElementById('resizerLeft'), 'left');
      initResizer(document.getElementById('resizerRight'), 'right');

      // Initial route from hash
      function initFromHash() {
        const h = location.hash.replace(/^#/, '');
        if (h.startsWith('guide-')) {
          const gid = h.slice(6);
          if (GUIDES.some((g) => g.id === gid)) {
            navigateTo('guide', gid, false);
            return;
          }
        } else if (h.startsWith('op-') && operations.some((o) => o.id === h)) {
          navigateTo('op', h, false);
          return;
        }
        navigateTo('guide', 'getting-started', false);
      }

      updateAuthIndicator();
      initFromHash();
    })();
  </script>
</body>
</html>`;
}
