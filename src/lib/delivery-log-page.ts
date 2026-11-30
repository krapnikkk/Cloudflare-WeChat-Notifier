import { escapeHtml, serializeForScript } from "./html";

export const renderDeliveryLogPage = (input: {
  adminToken: string;
  initialStatus?: string;
  initialSource?: string;
  initialLimit: number;
  initialPage: number;
  initialRefreshSeconds: number;
}): string => {
  const escapedToken = escapeHtml(input.adminToken);
  const escapedStatus = escapeHtml(input.initialStatus ?? "");
  const escapedSource = escapeHtml(input.initialSource ?? "");

  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>投递日志中心</title>
    <style>
      :root {
        color-scheme: light;
        --bg: #f6f8fc;
        --card: rgba(255, 255, 255, 0.9);
        --line: #d6dfeb;
        --text: #16202f;
        --muted: #556273;
        --accent: #0f766e;
        --accent-soft: #dff5f2;
        --shadow: 0 24px 80px rgba(24, 39, 75, 0.12);
      }
      * { box-sizing: border-box; }
      html {
        overflow-x: hidden;
      }
      body {
        margin: 0;
        font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
        color: var(--text);
        background:
          radial-gradient(circle at top left, #edf8f5 0%, transparent 34%),
          radial-gradient(circle at top right, #eaf0ff 0%, transparent 28%),
          var(--bg);
        overflow-x: hidden;
      }
      .shell {
        min-height: 100vh;
        padding: clamp(12px, 2vw, 24px);
      }
      .stack {
        width: min(1280px, 100%);
        margin: 0 auto;
        display: grid;
        gap: 20px;
      }
      .card {
        background: var(--card);
        border: 1px solid rgba(214, 223, 235, 0.88);
        backdrop-filter: blur(10px);
        border-radius: 24px;
        box-shadow: var(--shadow);
      }
      .hero {
        padding: clamp(20px, 3vw, 28px);
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        flex-wrap: wrap;
      }
      .hero > div:first-child {
        flex: 1 1 420px;
        min-width: 0;
      }
      h1 {
        margin: 0 0 8px;
        font-size: clamp(28px, 4vw, 32px);
        line-height: 1.15;
      }
      p {
        margin: 0;
        color: var(--muted);
        line-height: 1.7;
        overflow-wrap: anywhere;
      }
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        margin-top: 14px;
        padding: 10px 14px;
        border-radius: 999px;
        background: var(--accent-soft);
        color: var(--accent);
        font-weight: 600;
      }
      .filters {
        padding: 0 clamp(20px, 3vw, 28px) clamp(20px, 3vw, 28px);
        display: grid;
        gap: 14px;
      }
      .filters-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 14px;
      }
      label {
        display: grid;
        gap: 8px;
        font-size: 13px;
        color: var(--muted);
        font-weight: 600;
      }
      input:not([type="checkbox"]),
      select {
        width: 100%;
        border: 1px solid var(--line);
        border-radius: 14px;
        padding: 12px 14px;
        background: #fff;
        color: var(--text);
        font: inherit;
        min-width: 0;
      }
      .actions {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        align-items: center;
        min-width: 0;
      }
      button,
      a.button {
        appearance: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 999px;
        padding: 12px 18px;
        min-height: 46px;
        background: var(--text);
        color: #fff;
        text-decoration: none;
        cursor: pointer;
        font-weight: 700;
        font-size: 14px;
        line-height: 1.2;
        text-align: center;
        white-space: nowrap;
        max-width: 100%;
        touch-action: manipulation;
        transition: transform 160ms ease, box-shadow 160ms ease, background 160ms ease, border-color 160ms ease;
      }
      button.secondary,
      a.secondary {
        background: transparent;
        color: var(--text);
        border: 1px solid var(--line);
      }
      button:not(:disabled):hover,
      a.button:hover {
        box-shadow: 0 10px 22px rgba(22, 32, 47, 0.14);
        transform: translateY(-1px);
      }
      button.secondary:not(:disabled):hover,
      a.secondary:hover {
        background: #ffffff;
        border-color: #aebdcd;
      }
      button.danger {
        background: #b91c1c;
      }
      button.danger:not(:disabled):hover {
        background: #991b1b;
      }
      .table-card {
        overflow: hidden;
        min-width: 0;
      }
      .section-head {
        padding: 22px 24px 0;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 14px;
      }
      .section-head > div {
        min-width: 0;
      }
      .section-head h2 {
        margin: 0 0 6px;
        font-size: 22px;
      }
      .section-head p {
        font-size: 14px;
      }
      .select-all-page-btn {
        min-height: 40px;
        padding: 9px 12px;
      }
      .bulk-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        margin: 16px 24px 0;
        padding: 14px 16px;
        border: 1px solid #fed7aa;
        border-radius: 16px;
        background: #fff7ed;
      }
      .bulk-actions[hidden] {
        display: none;
      }
      .bulk-actions p {
        font-size: 13px;
      }
      .bulk-actions-controls {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      .table-wrap {
        padding: 18px 24px 24px;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
      }
      .pagination {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        padding: 0 24px 24px;
      }
      .pagination-summary {
        color: var(--muted);
        font-size: 14px;
      }
      .pagination-actions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      .pagination-actions button {
        min-width: 96px;
      }
      table {
        width: 100%;
        min-width: 920px;
        border-collapse: collapse;
      }
      th,
      td {
        text-align: left;
        padding: 14px 12px;
        border-bottom: 1px solid #edf1f7;
        vertical-align: top;
        font-size: 14px;
      }
      th {
        color: var(--muted);
        font-weight: 700;
        white-space: nowrap;
      }
      .select-cell {
        width: 46px;
      }
      input[type="checkbox"] {
        width: 18px;
        height: 18px;
        margin: 2px 0;
        padding: 0;
        accent-color: var(--accent);
      }
      tbody tr {
        transition: background 160ms ease;
      }
      tbody tr:hover,
      tbody tr.selected {
        background: #f8fafc;
      }
      td code {
        font-size: 12px;
        overflow-wrap: anywhere;
      }
      .badge {
        display: inline-flex;
        padding: 6px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 700;
      }
      .badge.queued { background: #e0f2fe; color: #075985; }
      .badge.retrying { background: #fef3c7; color: #92400e; }
      .badge.delivered { background: #dcfce7; color: #166534; }
      .badge.failed { background: #fee2e2; color: #991b1b; }
      .text-preview {
        max-width: 280px;
        color: var(--text);
        line-height: 1.6;
        word-break: break-word;
      }
      .row-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .row-actions button {
        min-height: 40px;
        padding: 9px 12px;
      }
      .mono {
        font-family: Consolas, "SFMono-Regular", monospace;
        background: #f4f7fb;
        border-radius: 8px;
        padding: 2px 6px;
      }
      .detail-box {
        display: grid;
        gap: 14px;
      }
      .detail-dialog {
        width: min(760px, calc(100vw - 32px));
        max-height: min(82dvh, 860px);
        padding: 0;
        border: 1px solid var(--line);
        border-radius: 24px;
        background: var(--card);
        color: var(--text);
        box-shadow: var(--shadow);
      }
      .detail-dialog::backdrop {
        background: rgba(15, 23, 42, 0.52);
        backdrop-filter: blur(2px);
      }
      .detail-dialog-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        padding: 22px 24px 0;
      }
      .detail-dialog-head h2 {
        margin: 0 0 6px;
        font-size: 22px;
      }
      .detail-dialog-content {
        max-height: min(66dvh, 700px);
        overflow: auto;
        padding: 18px 24px 24px;
      }
      .detail-state {
        padding: 14px 16px;
        border-radius: 16px;
        background: #f8fafc;
        border: 1px solid var(--line);
        color: var(--muted);
        overflow-wrap: anywhere;
      }
      pre {
        margin: 0;
        padding: 18px;
        border-radius: 18px;
        background: #111827;
        color: #e5eefb;
        overflow: auto;
        min-height: 240px;
        max-height: min(50dvh, 560px);
        max-width: 100%;
        font-size: 13px;
        line-height: 1.6;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .tiny {
        font-size: 13px;
        color: var(--muted);
      }
      .credential-note {
        margin: 0;
        color: #92400e;
        font-size: 13px;
      }
      button:disabled {
        cursor: not-allowed;
        opacity: 0.58;
      }
      button:focus-visible,
      a.button:focus-visible,
      input:focus-visible,
      select:focus-visible {
        outline: 3px solid rgba(15, 118, 110, 0.28);
        outline-offset: 2px;
      }
      @media (max-width: 720px) {
        .stack {
          gap: 14px;
        }
        .card {
          border-radius: 20px;
        }
        .actions {
          width: 100%;
        }
        .actions > * {
          flex: 1 1 100%;
        }
        .section-head {
          align-items: stretch;
          flex-direction: column;
        }
        .select-all-page-btn {
          width: 100%;
        }
        .bulk-actions {
          align-items: stretch;
          flex-direction: column;
          margin: 14px 18px 0;
        }
        .bulk-actions-controls {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          width: 100%;
        }
        .bulk-actions-controls button {
          width: 100%;
        }
        .table-wrap,
        .pagination,
        .detail-dialog-head,
        .detail-dialog-content {
          padding-left: 18px;
          padding-right: 18px;
        }
        .pagination {
          align-items: stretch;
          flex-direction: column;
          gap: 10px;
          padding-bottom: 18px;
        }
        .pagination-actions {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          width: 100%;
        }
        .pagination-actions button {
          width: 100%;
        }
        .detail-dialog {
          width: min(100vw - 20px, 760px);
          border-radius: 20px;
        }
        .detail-dialog-head {
          gap: 12px;
        }
        table,
        tbody,
        tr,
        td {
          display: block;
          min-width: 0;
          width: 100%;
        }
        thead {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip: rect(0 0 0 0);
        }
        tbody {
          display: grid;
          gap: 14px;
        }
        tbody tr {
          padding: 14px;
          border: 1px solid var(--line);
          border-radius: 16px;
        }
        tbody td {
          display: grid;
          grid-template-columns: 88px minmax(0, 1fr);
          gap: 10px;
          padding: 8px 0;
          border: 0;
        }
        tbody td::before {
          content: attr(data-label);
          color: var(--muted);
          font-weight: 700;
        }
        tbody td[colspan]::before {
          content: none;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        *,
        *::before,
        *::after {
          transition: none !important;
        }
        button:not(:disabled):hover,
        a.button:hover {
          transform: none;
        }
      }
    </style>
  </head>
  <body>
    <main class="shell">
      <div class="stack">
        <section class="card">
          <div class="hero">
            <div>
              <h1>投递日志中心</h1>
              <p>支持状态与来源筛选、分页检索、自动刷新、单条详情查看，以及失败重发与已结束日志批量清理。</p>
              <div class="pill" id="status-pill" aria-live="polite">正在准备日志视图...</div>
            </div>
            <div class="actions">
              <a class="button secondary" href="/admin/dashboard?token=${escapedToken}">返回管理主页</a>
              <a class="button secondary" href="/admin/bot/login/qrcode/page?token=${escapedToken}">登录二维码页</a>
              <button id="refresh-btn">手动刷新</button>
            </div>
          </div>

          <div class="filters">
            <div class="filters-grid">
              <label>
                状态
                <select id="status-input">
                  <option value="">全部状态</option>
                  <option value="queued">queued</option>
                  <option value="retrying">retrying</option>
                  <option value="delivered">delivered</option>
                  <option value="failed">failed</option>
                </select>
              </label>
              <label>
                Source
                <input id="source-input" placeholder="例如 github / admin" value="${escapedSource}" />
              </label>
              <label>
                数量
                <select id="limit-input">
                  <option value="10">10</option>
                  <option value="20">20</option>
                  <option value="50">50</option>
                  <option value="100">100</option>
                </select>
              </label>
              <label>
                自动刷新
                <select id="refresh-seconds-input">
                  <option value="0">关闭</option>
                  <option value="3">3 秒</option>
                  <option value="5">5 秒</option>
                  <option value="10">10 秒</option>
                  <option value="30">30 秒</option>
                </select>
              </label>
              <label>
                当前 API
                <input id="api-url" readonly aria-describedby="credential-note" />
              </label>
            </div>
            <div class="actions">
              <button id="apply-btn">应用筛选</button>
              <button class="secondary" id="copy-url-btn">复制含凭证地址</button>
            </div>
            <p class="credential-note" id="credential-note">页面默认隐藏管理 token；复制的完整地址包含凭证，请勿转发或粘贴到公开位置。</p>
          </div>
        </section>

        <section class="card table-card">
            <div class="section-head">
              <div>
                <h2>最近日志</h2>
                <p id="table-subtitle">正在加载...</p>
              </div>
              <button class="secondary select-all-page-btn" id="select-all-page-btn" type="button" disabled>全选本页</button>
            </div>
            <div class="bulk-actions" id="bulk-actions" hidden>
              <p id="bulk-selection-summary" aria-live="polite">已选择 0 条日志。</p>
              <div class="bulk-actions-controls">
                <button class="secondary" id="bulk-replay-btn" type="button" disabled>批量重发失败项</button>
                <button class="danger" id="bulk-delete-btn" type="button" disabled>删除已结束日志</button>
              </div>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th class="select-cell">选择</th>
                    <th>时间</th>
                    <th>状态</th>
                    <th>Source</th>
                    <th>消息预览</th>
                    <th>尝试</th>
                    <th>响应</th>
                    <th>详情</th>
                  </tr>
                </thead>
                <tbody id="delivery-body">
                  <tr>
                    <td colspan="8" class="tiny">暂无数据</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <nav class="pagination" aria-label="日志分页">
              <p class="pagination-summary" id="pagination-summary" aria-live="polite">正在准备分页...</p>
              <div class="pagination-actions">
                <button class="secondary" id="prev-page-btn" type="button" disabled>上一页</button>
                <button class="secondary" id="next-page-btn" type="button" disabled>下一页</button>
              </div>
            </nav>
        </section>

        <dialog class="detail-dialog" id="detail-dialog" aria-label="投递详情">
          <div class="detail-dialog-head">
            <div>
              <h2>详情面板</h2>
              <p>点击日志行里的“查看”按钮，可加载单条投递详情。</p>
            </div>
            <button class="secondary" id="detail-close-btn" type="button">关闭</button>
          </div>
          <div class="detail-dialog-content">
            <div class="detail-box">
              <div class="detail-state" id="detail-state" aria-live="polite">还没有选中的日志。</div>
              <pre id="detail-json">{}</pre>
            </div>
          </div>
        </dialog>
      </div>
    </main>

    <script>
      const adminToken = ${serializeForScript(input.adminToken)};
      const initialStatus = ${serializeForScript(input.initialStatus ?? "")};
      const initialSource = ${serializeForScript(input.initialSource ?? "")};
      const initialLimit = ${serializeForScript(String(input.initialLimit))};
      const initialPage = ${serializeForScript(String(input.initialPage))};
      const initialRefreshSeconds = ${serializeForScript(String(input.initialRefreshSeconds))};
      const authHeaders = (extra = {}) => ({ Authorization: "Bearer " + adminToken, ...extra });
      const formatTimestamp = (value) => {
        if (!value) return "-";
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString("zh-CN", { hour12: false });
      };

      const statusInput = document.getElementById("status-input");
      const sourceInput = document.getElementById("source-input");
      const limitInput = document.getElementById("limit-input");
      const refreshSecondsInput = document.getElementById("refresh-seconds-input");
      const apiUrlInput = document.getElementById("api-url");
      const applyBtn = document.getElementById("apply-btn");
      const refreshBtn = document.getElementById("refresh-btn");
      const copyUrlBtn = document.getElementById("copy-url-btn");
      const statusPill = document.getElementById("status-pill");
      const tableSubtitle = document.getElementById("table-subtitle");
      const deliveryBody = document.getElementById("delivery-body");
      const selectAllPageBtn = document.getElementById("select-all-page-btn");
      const bulkActions = document.getElementById("bulk-actions");
      const bulkSelectionSummary = document.getElementById("bulk-selection-summary");
      const bulkReplayBtn = document.getElementById("bulk-replay-btn");
      const bulkDeleteBtn = document.getElementById("bulk-delete-btn");
      const paginationSummary = document.getElementById("pagination-summary");
      const prevPageBtn = document.getElementById("prev-page-btn");
      const nextPageBtn = document.getElementById("next-page-btn");
      const detailDialog = document.getElementById("detail-dialog");
      const detailCloseBtn = document.getElementById("detail-close-btn");
      const detailState = document.getElementById("detail-state");
      const detailJson = document.getElementById("detail-json");

      let autoRefreshTimer = null;
      let detailTrigger = null;
      let currentPage = Number.parseInt(initialPage, 10) || 1;
      let totalPages = 1;
      let isLoading = false;
      let isBulkActionLoading = false;
      const selectedDeliveryIds = new Set();

      const escapeHtml = (value) =>
        value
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

      const buildApiUrl = (includeToken = false) => {
        const url = new URL("/admin/deliveries", window.location.origin);
        if (includeToken) url.searchParams.set("token", adminToken);
        url.searchParams.set("limit", limitInput.value || "20");
        url.searchParams.set("page", String(currentPage));
        if (statusInput.value) url.searchParams.set("status", statusInput.value);
        if (sourceInput.value.trim()) url.searchParams.set("source", sourceInput.value.trim());
        return url;
      };

      const syncUrl = () => {
        const url = new URL(window.location.href);
        url.searchParams.set("token", adminToken);
        url.searchParams.set("limit", limitInput.value || "20");
        url.searchParams.set("page", String(currentPage));
        url.searchParams.set("refresh", refreshSecondsInput.value || "0");
        if (statusInput.value) {
          url.searchParams.set("status", statusInput.value);
        } else {
          url.searchParams.delete("status");
        }
        if (sourceInput.value.trim()) {
          url.searchParams.set("source", sourceInput.value.trim());
        } else {
          url.searchParams.delete("source");
        }
        window.history.replaceState({}, "", url);
      };

      const updateApiUrlPreview = (url = buildApiUrl()) => {
        const displayUrl = new URL(url);
        displayUrl.searchParams.set("token", "••••••");
        apiUrlInput.value = displayUrl.toString();
      };

      const updatePaginationControls = () => {
        prevPageBtn.disabled = isLoading || currentPage <= 1;
        nextPageBtn.disabled = isLoading || currentPage >= totalPages;
      };

      const getSelectionInputs = () => Array.from(deliveryBody.querySelectorAll("input[data-bulk-delivery-id]"));

      const updateBulkActions = () => {
        const inputs = getSelectionInputs();
        const selectedInputs = inputs.filter((input) => input.checked);
        const failedCount = selectedInputs.filter((input) => input.getAttribute("data-bulk-delivery-status") === "failed").length;
        const completedCount = selectedInputs.filter((input) => {
          const status = input.getAttribute("data-bulk-delivery-status");
          return status === "delivered" || status === "failed";
        }).length;

        bulkActions.hidden = selectedInputs.length === 0;
        bulkSelectionSummary.textContent = "已选择 " + selectedInputs.length + " 条：可重发 " + failedCount + " 条失败项，可删除 " + completedCount + " 条已结束日志。";
        bulkReplayBtn.disabled = isLoading || isBulkActionLoading || failedCount === 0;
        bulkDeleteBtn.disabled = isLoading || isBulkActionLoading || completedCount === 0;
        const allSelected = inputs.length > 0 && selectedInputs.length === inputs.length;
        selectAllPageBtn.disabled = isLoading || isBulkActionLoading || inputs.length === 0;
        selectAllPageBtn.textContent = allSelected ? "取消全选" : "全选本页";
        inputs.forEach((input) => {
          input.disabled = isLoading || isBulkActionLoading;
        });
      };

      const clearSelection = () => {
        selectedDeliveryIds.clear();
        getSelectionInputs().forEach((input) => {
          input.checked = false;
        });
        updateBulkActions();
      };

      const getSelectedDeliveryIds = () => Array.from(selectedDeliveryIds);

      const renderPagination = (items, total, page, pageCount) => {
        currentPage = page;
        totalPages = Math.max(pageCount, 1);
        const pageSize = Number.parseInt(limitInput.value || "20", 10);
        const first = items.length > 0 ? (currentPage - 1) * pageSize + 1 : 0;
        const last = items.length > 0 ? first + items.length - 1 : 0;
        paginationSummary.textContent = total === 0
          ? "共 0 条记录"
          : "显示 " + first + "-" + last + "，共 " + total + " 条 · 第 " + currentPage + "/" + totalPages + " 页";
        updatePaginationControls();
      };

      const setPageState = (text, tone) => {
        statusPill.textContent = text;
        statusPill.style.background = tone === "error" ? "#fee2e2" : tone === "success" ? "#dcfce7" : "#dff5f2";
        statusPill.style.color = tone === "error" ? "#991b1b" : tone === "success" ? "#166534" : "#0f766e";
      };

      const renderRows = (items) => {
        const visibleDeliveryIds = new Set(items.map((item) => item.deliveryId));
        selectedDeliveryIds.forEach((deliveryId) => {
          if (!visibleDeliveryIds.has(deliveryId)) {
            selectedDeliveryIds.delete(deliveryId);
          }
        });

        if (!items.length) {
          deliveryBody.innerHTML = '<tr><td colspan="8" class="tiny">当前筛选条件下没有日志。</td></tr>';
          updateBulkActions();
          return;
        }

        deliveryBody.innerHTML = items
          .map((item) => {
            const preview = item.text.length > 80 ? item.text.slice(0, 80) + "..." : item.text;
            const responseCode = item.responseCode ?? "-";
            return '<tr>'
              + '<td class="select-cell" data-label="选择"><input type="checkbox" data-bulk-delivery-id="' + escapeHtml(item.deliveryId) + '" data-bulk-delivery-status="' + escapeHtml(item.status) + '" aria-label="选择日志 ' + escapeHtml(item.deliveryId) + '"' + (selectedDeliveryIds.has(item.deliveryId) ? ' checked' : '') + ' /></td>'
              + '<td data-label="时间"><div title="' + escapeHtml(item.createdAt) + '">' + escapeHtml(formatTimestamp(item.createdAt)) + '</div><div class="tiny"><code class="mono">' + escapeHtml(item.deliveryId) + '</code></div></td>'
              + '<td data-label="状态"><span class="badge ' + badgeClass(item.status) + '">' + escapeHtml(item.status) + '</span></td>'
              + '<td data-label="Source">' + escapeHtml(item.source) + '</td>'
              + '<td data-label="消息预览"><div class="text-preview">' + escapeHtml(preview) + '</div></td>'
              + '<td data-label="尝试">' + escapeHtml(String(item.attempts)) + '</td>'
              + '<td data-label="响应">' + escapeHtml(String(responseCode)) + '</td>'
              + '<td data-label="详情"><div class="row-actions">'
              + '<button class="secondary" data-delivery-id="' + escapeHtml(item.deliveryId) + '">查看</button>'
              + (item.status === "failed" ? '<button data-replay-delivery-id="' + escapeHtml(item.deliveryId) + '">重发</button>' : '')
              + '</div></td>'
              + '</tr>';
          })
          .join("");

        deliveryBody.querySelectorAll("button[data-delivery-id]").forEach((button) => {
          button.addEventListener("click", () => {
            deliveryBody.querySelectorAll("tr.selected").forEach((row) => row.classList.remove("selected"));
            button.closest("tr")?.classList.add("selected");
            loadDetail(button.getAttribute("data-delivery-id"), button);
          });
        });

        deliveryBody.querySelectorAll("button[data-replay-delivery-id]").forEach((button) => {
          button.addEventListener("click", () => {
            replayDelivery(button.getAttribute("data-replay-delivery-id"), button);
          });
        });

        getSelectionInputs().forEach((input) => {
          input.addEventListener("change", () => {
            const deliveryId = input.getAttribute("data-bulk-delivery-id");
            if (!deliveryId) return;
            if (input.checked) {
              selectedDeliveryIds.add(deliveryId);
            } else {
              selectedDeliveryIds.delete(deliveryId);
            }
            updateBulkActions();
          });
        });

        updateBulkActions();
      };

      const replayDelivery = async (deliveryId, button) => {
        if (!deliveryId) return;
        button.disabled = true;
        const originalText = button.textContent;
        button.textContent = "重发中...";
        setPageState("正在将失败消息重新入队...", "info");

        try {
          const response = await fetch(
            "/admin/deliveries/" + encodeURIComponent(deliveryId) + "/replay",
            { method: "POST", headers: authHeaders() }
          );
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          clearSelection();
          await loadDeliveries();
          setPageState("消息已重新入队：" + deliveryId, "success");
        } catch (error) {
          setPageState("重发失败：" + (error instanceof Error ? error.message : "网络请求失败"), "error");
        } finally {
          button.disabled = false;
          button.textContent = originalText;
        }
      };

      const replaySelectedDeliveries = async () => {
        const deliveryIds = getSelectedDeliveryIds();
        if (!deliveryIds.length) return;

        isBulkActionLoading = true;
        applyBtn.disabled = true;
        refreshBtn.disabled = true;
        updateBulkActions();
        const originalText = bulkReplayBtn.textContent;
        bulkReplayBtn.textContent = "重发中...";
        setPageState("正在重发选中的失败消息...", "info");

        try {
          const response = await fetch("/admin/deliveries/batch/replay", {
            method: "POST",
            headers: authHeaders({
              "Content-Type": "application/json"
            }),
            body: JSON.stringify({ deliveryIds })
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          const items = Array.isArray(payload.data?.items) ? payload.data.items : [];
          const replayed = items.filter((item) => item.replayed).length;
          clearSelection();
          await loadDeliveries();
          setPageState("已重发 " + replayed + " 条；" + (items.length - replayed) + " 条未重发（仅 failed 可重发）。", replayed > 0 ? "success" : "info");
        } catch (error) {
          setPageState("批量重发失败：" + (error instanceof Error ? error.message : "网络请求失败"), "error");
        } finally {
          isBulkActionLoading = false;
          bulkReplayBtn.textContent = originalText;
          applyBtn.disabled = false;
          refreshBtn.disabled = false;
          updateBulkActions();
        }
      };

      const deleteSelectedDeliveries = async () => {
        const deliveryIds = getSelectedDeliveryIds();
        if (!deliveryIds.length) return;
        if (!window.confirm("确定删除已选的 " + deliveryIds.length + " 条日志吗？只有 delivered 和 failed 日志会被删除；排队或重试中的投递不会受影响。删除会同时移除对应的幂等记录。")) {
          return;
        }

        isBulkActionLoading = true;
        applyBtn.disabled = true;
        refreshBtn.disabled = true;
        updateBulkActions();
        const originalText = bulkDeleteBtn.textContent;
        bulkDeleteBtn.textContent = "删除中...";
        setPageState("正在删除已结束日志...", "info");

        try {
          const response = await fetch("/admin/deliveries/batch/delete", {
            method: "POST",
            headers: authHeaders({
              "Content-Type": "application/json"
            }),
            body: JSON.stringify({ deliveryIds })
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          const deleted = Number.isInteger(payload.data?.deleted) ? payload.data.deleted : 0;
          const skipped = Number.isInteger(payload.data?.skipped) ? payload.data.skipped : deliveryIds.length - deleted;
          clearSelection();
          await loadDeliveries();
          setPageState("已删除 " + deleted + " 条；" + skipped + " 条未删除（仅已结束日志可删除）。", deleted > 0 ? "success" : "info");
        } catch (error) {
          setPageState("批量删除失败：" + (error instanceof Error ? error.message : "网络请求失败"), "error");
        } finally {
          isBulkActionLoading = false;
          bulkDeleteBtn.textContent = originalText;
          applyBtn.disabled = false;
          refreshBtn.disabled = false;
          updateBulkActions();
        }
      };

      const loadDetail = async (deliveryId, button) => {
        if (!deliveryId) return;
        detailTrigger = button;
        if (!detailDialog.open) detailDialog.showModal();
        detailState.textContent = "正在加载 " + deliveryId + " ...";
        button.disabled = true;
        const originalText = button.textContent;
        button.textContent = "加载中...";
        try {
          const response = await fetch("/admin/deliveries/" + encodeURIComponent(deliveryId), {
            headers: authHeaders()
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          detailState.textContent = "当前查看：" + deliveryId;
          detailJson.textContent = JSON.stringify(payload.data, null, 2);
        } catch (error) {
          detailState.textContent = "详情加载失败：" + (error instanceof Error ? error.message : "网络请求失败");
          detailJson.textContent = "{}";
        } finally {
          button.disabled = false;
          button.textContent = originalText;
          if (!detailDialog.open) button.focus();
        }
      };

      const closeDetail = () => {
        if (detailDialog.open) detailDialog.close();
      };

      const loadDeliveries = async () => {
        const url = buildApiUrl();
        updateApiUrlPreview(url);
        syncUrl();
        setPageState("正在刷新日志...", "info");
        isLoading = true;
        updatePaginationControls();
        updateBulkActions();
        applyBtn.disabled = true;
        refreshBtn.disabled = true;
        const originalApplyText = applyBtn.textContent;
        const originalRefreshText = refreshBtn.textContent;
        applyBtn.textContent = "刷新中...";
        refreshBtn.textContent = "刷新中...";

        try {
          const response = await fetch(url, { headers: authHeaders() });
          const payload = await response.json();
          if (!response.ok) {
            setPageState("日志加载失败：" + payload.message, "error");
            tableSubtitle.textContent = "无法读取日志，请检查 token 或筛选参数。";
            deliveryBody.innerHTML = '<tr><td colspan="8" class="tiny">日志加载失败。</td></tr>';
            clearSelection();
            return;
          }

          const items = Array.isArray(payload.data.items) ? payload.data.items : [];
          const page = Number.isInteger(payload.data.page) && payload.data.page > 0 ? payload.data.page : currentPage;
          const total = Number.isFinite(payload.data.total) && payload.data.total >= 0 ? payload.data.total : items.length;
          const pageCount = Number.isInteger(payload.data.totalPages) && payload.data.totalPages > 0
            ? payload.data.totalPages
            : Math.max(1, Math.ceil(total / Number.parseInt(limitInput.value || "20", 10)));
          renderRows(items);
          renderPagination(items, total, page, pageCount);
          tableSubtitle.textContent = total === 0 ? "当前筛选条件下没有日志。" : "按创建时间倒序显示。";
          updateApiUrlPreview();
          syncUrl();
          setPageState("日志已更新", "success");
        } catch (error) {
          setPageState("日志加载失败：" + (error instanceof Error ? error.message : "网络请求失败"), "error");
          tableSubtitle.textContent = "网络异常，请稍后重试。";
          deliveryBody.innerHTML = '<tr><td colspan="8" class="tiny">日志加载失败，请重试。</td></tr>';
          clearSelection();
        } finally {
          isLoading = false;
          updatePaginationControls();
          applyBtn.disabled = isBulkActionLoading;
          refreshBtn.disabled = isBulkActionLoading;
          applyBtn.textContent = originalApplyText;
          refreshBtn.textContent = originalRefreshText;
          updateBulkActions();
        }
      };

      const updateAutoRefresh = () => {
        if (autoRefreshTimer) {
          window.clearTimeout(autoRefreshTimer);
          autoRefreshTimer = null;
        }
        const seconds = Number.parseInt(refreshSecondsInput.value || "0", 10);
        if (seconds > 0) {
          autoRefreshTimer = window.setTimeout(async () => {
            if (!isBulkActionLoading) {
              await loadDeliveries();
            }
            updateAutoRefresh();
          }, seconds * 1000);
        }
      };

      statusInput.value = initialStatus;
      sourceInput.value = initialSource;
      limitInput.value = initialLimit;
      refreshSecondsInput.value = initialRefreshSeconds;

      applyBtn.addEventListener("click", () => {
        currentPage = 1;
        clearSelection();
        updateAutoRefresh();
        loadDeliveries();
      });

      refreshBtn.addEventListener("click", () => {
        loadDeliveries();
      });

      prevPageBtn.addEventListener("click", () => {
        if (currentPage <= 1 || isLoading) return;
        currentPage -= 1;
        clearSelection();
        loadDeliveries();
      });

      nextPageBtn.addEventListener("click", () => {
        if (currentPage >= totalPages || isLoading) return;
        currentPage += 1;
        clearSelection();
        loadDeliveries();
      });

      selectAllPageBtn.addEventListener("click", () => {
        const selectAll = getSelectionInputs().some((input) => !input.checked);
        getSelectionInputs().forEach((input) => {
          input.checked = selectAll;
          const deliveryId = input.getAttribute("data-bulk-delivery-id");
          if (!deliveryId) return;
          if (input.checked) {
            selectedDeliveryIds.add(deliveryId);
          } else {
            selectedDeliveryIds.delete(deliveryId);
          }
        });
        updateBulkActions();
      });

      bulkReplayBtn.addEventListener("click", replaySelectedDeliveries);
      bulkDeleteBtn.addEventListener("click", deleteSelectedDeliveries);

      detailCloseBtn.addEventListener("click", closeDetail);
      detailDialog.addEventListener("click", (event) => {
        if (event.target === detailDialog) closeDetail();
      });
      detailDialog.addEventListener("close", () => {
        if (detailTrigger?.isConnected && !detailTrigger.disabled) detailTrigger.focus();
      });

      copyUrlBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(buildApiUrl(true).toString());
          setPageState("含管理凭证的 API 地址已复制，请妥善保管", "success");
        } catch {
          setPageState("复制失败，请允许剪贴板权限后重试；页面不会显示完整 token。", "error");
        }
      });

      updateAutoRefresh();
      loadDeliveries();
    </script>
  </body>
</html>`;
};
