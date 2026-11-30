import { ICONS, renderAdminDocument } from "./admin-ui";
import { escapeHtml, serializeForScript } from "./html";

const LOG_PAGE_STYLES = `
.status-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.status-tab {
  min-height: 34px;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.status-tab:hover {
  color: var(--text);
  border-color: var(--border-strong);
  background: var(--surface-hover);
}

.status-tab[aria-pressed="true"] {
  background: var(--btn-primary-bg);
  color: var(--btn-primary-ink);
  border-color: transparent;
}

.filters-bar {
  padding: 0 clamp(16px, 2vw, 22px) clamp(16px, 2vw, 22px);
  display: grid;
  gap: 12px;
}

.filters-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
  gap: 12px;
}

.api-disclosure {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface-muted);
  padding: 10px 14px;
}

.api-disclosure summary {
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  list-style: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.api-disclosure summary::-webkit-details-marker {
  display: none;
}

.api-disclosure[open] summary {
  margin-bottom: 10px;
  color: var(--text);
}

.api-disclosure-body {
  display: grid;
  gap: 8px;
}

.api-disclosure-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}

.api-disclosure-row input {
  flex: 1 1 280px;
  font-family: var(--font-mono);
  font-size: 12.5px;
}

.credential-note {
  font-size: 12.5px;
  color: var(--warning-ink);
}

.bulk-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 14px;
  border: 1px solid var(--warning-border);
  border-radius: var(--radius-md);
  background: var(--warning-bg);
  color: var(--warning-ink);
}

.bulk-actions[hidden] {
  display: none;
}

.bulk-actions p {
  color: inherit;
  font-size: 13px;
  font-weight: 600;
}

.log-table {
  min-width: 900px;
}

.select-cell {
  width: 44px;
}

input[type="checkbox"] {
  width: 17px;
  height: 17px;
  margin: 2px 0;
  cursor: pointer;
}

.text-preview {
  max-width: 300px;
  color: var(--text);
  line-height: 1.5;
  word-break: break-word;
}

.row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.pagination-summary {
  font-size: 13px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.detail-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

@container (width < 760px) {
  .log-table,
  .log-table tbody,
  .log-table tr,
  .log-table td {
    display: block;
    min-width: 0;
    width: 100%;
  }
  .log-table thead {
    display: none;
  }
  .log-table tbody {
    display: grid;
    gap: 10px;
    padding: 10px;
  }
  .log-table tbody tr {
    padding: 12px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--surface);
  }
  .log-table tbody td {
    display: grid;
    grid-template-columns: 82px minmax(0, 1fr);
    gap: 8px;
    padding: 6px 0;
    border: 0;
  }
  .log-table tbody td::before {
    content: attr(data-label);
    color: var(--muted);
    font-weight: 600;
    font-size: 12px;
  }
  .log-table tbody td[colspan] {
    display: block;
  }
  .log-table tbody td[colspan]::before {
    content: none;
  }
}
`;

export const renderDeliveryLogPage = (input: {
  adminToken: string;
  initialStatus?: string;
  initialSource?: string;
  initialLimit: number;
  initialPage: number;
  initialRefreshSeconds: number;
}): string => {
  const encodedToken = escapeHtml(encodeURIComponent(input.adminToken));
  const escapedSource = escapeHtml(input.initialSource ?? "");
  const dashboardHref = `/admin/dashboard?token=${encodedToken}`;
  const qrcodeHref = `/admin/bot/login/qrcode/page?token=${encodedToken}`;

  const bodyHtml = `
      <div class="stack">
        <section class="card">
          <div class="page-head">
            <div class="page-head-copy">
              <h1>投递日志中心</h1>
              <p>支持状态与来源筛选、分页检索、自动刷新、单条详情查看，以及失败重发与已结束日志批量清理。</p>
              <div class="pill" id="status-pill" data-tone="info" aria-live="polite">
                <span class="status-dot"></span>
                <span id="status-pill-text">正在准备日志视图...</span>
              </div>
            </div>
            <div class="actions">
              <a class="button secondary" href="${dashboardHref}">返回管理主页</a>
              <a class="button secondary" href="${qrcodeHref}">${ICONS.qrcode}<span>扫码登录</span></a>
              <button type="button" class="secondary" id="compensate-btn">${ICONS.bolt}<span>补偿滞留</span></button>
              <button type="button" id="refresh-btn">${ICONS.refresh}<span>手动刷新</span></button>
            </div>
          </div>

          <div class="filters-bar">
            <div class="status-tabs" role="group" aria-label="快捷状态筛选">
              <button type="button" class="status-tab" data-status-tab="" aria-pressed="false">全部</button>
              <button type="button" class="status-tab" data-status-tab="queued" aria-pressed="false">queued</button>
              <button type="button" class="status-tab" data-status-tab="retrying" aria-pressed="false">retrying</button>
              <button type="button" class="status-tab" data-status-tab="delivered" aria-pressed="false">delivered</button>
              <button type="button" class="status-tab" data-status-tab="failed" aria-pressed="false">failed</button>
            </div>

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
                <input id="source-input" placeholder="例如 github / admin / keepalive" value="${escapedSource}" />
              </label>
              <label>
                每页数量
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
            </div>

            <div class="actions">
              <button type="button" id="apply-btn">应用筛选</button>
              <button type="button" class="secondary" id="reset-filters-btn">重置筛选</button>
            </div>

            <details class="api-disclosure">
              <summary>
                <span>API 调试地址与凭证复制</span>
                <span class="tiny">展开查看</span>
              </summary>
              <div class="api-disclosure-body">
                <div class="api-disclosure-row">
                  <input id="api-url" readonly aria-label="当前 API 预览地址" aria-describedby="credential-note" />
                  <button type="button" class="secondary sm" id="copy-url-btn">${ICONS.copy}<span>复制含凭证地址</span></button>
                </div>
                <p class="credential-note" id="credential-note">页面默认隐藏管理 token；复制的完整地址包含凭证，请勿转发或粘贴到公开位置。</p>
              </div>
            </details>
          </div>
        </section>

        <section class="card section">
          <div class="section-head">
            <div>
              <h2 id="log-table-heading">投递记录</h2>
              <p id="table-subtitle">正在加载...</p>
            </div>
            <div class="section-actions">
              <button type="button" class="secondary sm" id="select-all-page-btn" disabled>全选本页</button>
            </div>
          </div>

          <div class="bulk-actions" id="bulk-actions" hidden>
            <p id="bulk-selection-summary" aria-live="polite">已选择 0 条日志。</p>
            <div class="actions">
              <button type="button" class="secondary sm" id="bulk-replay-btn" disabled>${ICONS.refresh}<span>批量重发失败项</span></button>
              <button type="button" class="danger sm" id="bulk-delete-btn" disabled>${ICONS.trash}<span>删除已结束日志</span></button>
            </div>
          </div>

          <div class="table-wrap" tabindex="0" role="region" aria-labelledby="log-table-heading">
            <table class="log-table">
              <thead>
                <tr>
                  <th class="select-cell">选择</th>
                  <th>时间</th>
                  <th>状态</th>
                  <th>Source</th>
                  <th>消息预览</th>
                  <th>尝试</th>
                  <th>响应</th>
                  <th>操作</th>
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
            <div class="actions">
              <button type="button" class="secondary sm" id="prev-page-btn" disabled>上一页</button>
              <button type="button" class="secondary sm" id="next-page-btn" disabled>下一页</button>
            </div>
          </nav>
        </section>

        <dialog class="detail-dialog" id="detail-dialog" closedby="any" aria-labelledby="detail-dialog-title">
          <div class="dialog-head">
            <div>
              <h2 id="detail-dialog-title">投递详情</h2>
              <p class="tiny" id="detail-state" aria-live="polite">还没有选中的日志。</p>
            </div>
            <div class="actions">
              <button type="button" class="secondary sm" id="detail-copy-btn">${ICONS.copy}<span>复制 JSON</span></button>
              <button type="button" class="secondary sm" id="detail-close-btn">${ICONS.close}<span>关闭</span></button>
            </div>
          </div>
          <div class="dialog-body">
            <div class="detail-summary" id="detail-summary"></div>
            <pre class="json-view" id="detail-json">{}</pre>
          </div>
        </dialog>

        <dialog class="confirm-dialog" id="confirm-delete-dialog" closedby="any" aria-labelledby="confirm-delete-title">
          <div class="dialog-head">
            <h2 id="confirm-delete-title">确认删除已结束日志</h2>
            <button type="button" class="secondary sm" id="confirm-delete-close-btn">${ICONS.close}</button>
          </div>
          <div class="dialog-body">
            <p id="confirm-delete-text"></p>
            <p class="tiny">注意：仅 <code>delivered</code> 和 <code>failed</code> 状态的记录会被删除；删除会同时移除对应的幂等键记录。</p>
          </div>
          <div class="dialog-foot">
            <button type="button" class="secondary" id="confirm-delete-cancel-btn">取消</button>
            <button type="button" class="danger" id="confirm-delete-ok-btn">${ICONS.trash}<span>确认删除</span></button>
          </div>
        </dialog>
      </div>`;

  const scriptCode = `
      const initialStatus = ${serializeForScript(input.initialStatus ?? "")};
      const initialSource = ${serializeForScript(input.initialSource ?? "")};
      const initialLimit = ${serializeForScript(String(input.initialLimit))};
      const initialPage = ${serializeForScript(String(input.initialPage))};
      const initialRefreshSeconds = ${serializeForScript(String(input.initialRefreshSeconds))};

      const statusInput = document.getElementById("status-input");
      const sourceInput = document.getElementById("source-input");
      const limitInput = document.getElementById("limit-input");
      const refreshSecondsInput = document.getElementById("refresh-seconds-input");
      const apiUrlInput = document.getElementById("api-url");
      const applyBtn = document.getElementById("apply-btn");
      const resetFiltersBtn = document.getElementById("reset-filters-btn");
      const refreshBtn = document.getElementById("refresh-btn");
      const compensateBtn = document.getElementById("compensate-btn");
      const copyUrlBtn = document.getElementById("copy-url-btn");
      const statusPill = document.getElementById("status-pill");
      const statusPillText = document.getElementById("status-pill-text");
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
      const detailCopyBtn = document.getElementById("detail-copy-btn");
      const detailState = document.getElementById("detail-state");
      const detailSummary = document.getElementById("detail-summary");
      const detailJson = document.getElementById("detail-json");
      const confirmDeleteDialog = document.getElementById("confirm-delete-dialog");
      const confirmDeleteText = document.getElementById("confirm-delete-text");
      const confirmDeleteCloseBtn = document.getElementById("confirm-delete-close-btn");
      const confirmDeleteCancelBtn = document.getElementById("confirm-delete-cancel-btn");
      const confirmDeleteOkBtn = document.getElementById("confirm-delete-ok-btn");
      const statusTabs = Array.from(document.querySelectorAll("button[data-status-tab]"));

      let autoRefreshTimer = null;
      let detailTrigger = null;
      let currentPage = Number.parseInt(initialPage, 10) || 1;
      let totalPages = 1;
      let isLoading = false;
      let isBulkActionLoading = false;
      let latestDetailJson = "{}";
      const selectedDeliveryIds = new Set();

      setupDialogLightDismiss(detailDialog);
      setupDialogLightDismiss(confirmDeleteDialog);

      const syncStatusTabs = () => {
        statusTabs.forEach((tab) => {
          tab.setAttribute("aria-pressed", String((tab.getAttribute("data-status-tab") || "") === statusInput.value));
        });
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
        statusPill.setAttribute("data-tone", tone || "info");
        statusPillText.textContent = text;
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
            const rel = formatRelativeTime(item.createdAt);
            return '<tr>'
              + '<td class="select-cell" data-label="选择"><input type="checkbox" data-bulk-delivery-id="' + escapeHtml(item.deliveryId) + '" data-bulk-delivery-status="' + escapeHtml(item.status) + '" aria-label="选择日志 ' + escapeHtml(item.deliveryId) + '"' + (selectedDeliveryIds.has(item.deliveryId) ? ' checked' : '') + ' /></td>'
              + '<td data-label="时间"><div class="tabular" title="' + escapeHtml(item.createdAt) + '">' + escapeHtml(formatTimestamp(item.createdAt)) + '</div><div class="tiny">' + (rel ? escapeHtml(rel) + ' · ' : '') + '<code class="mono">' + escapeHtml(item.deliveryId) + '</code></div></td>'
              + '<td data-label="状态"><span class="badge ' + badgeClass(item.status) + '">' + escapeHtml(item.status) + '</span></td>'
              + '<td data-label="Source"><code>' + escapeHtml(item.source) + '</code></td>'
              + '<td data-label="消息预览"><div class="text-preview">' + escapeHtml(preview) + '</div></td>'
              + '<td data-label="尝试" class="tabular">' + escapeHtml(String(item.attempts)) + '</td>'
              + '<td data-label="响应" class="tabular">' + escapeHtml(String(responseCode)) + '</td>'
              + '<td data-label="操作"><div class="row-actions">'
              + '<button type="button" class="secondary sm" data-delivery-id="' + escapeHtml(item.deliveryId) + '">查看</button>'
              + (item.status === "failed" ? '<button type="button" class="sm" data-replay-delivery-id="' + escapeHtml(item.deliveryId) + '">重发</button>' : '')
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
          showToast("消息已重新入队", "success");
        } catch (error) {
          const msg = error instanceof Error ? error.message : "网络请求失败";
          setPageState("重发失败：" + msg, "error");
          showToast("重发失败：" + msg, "error");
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
        setPageState("正在重发选中的失败消息...", "info");

        try {
          const response = await fetch("/admin/deliveries/batch/replay", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ deliveryIds })
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          const items = Array.isArray(payload.data?.items) ? payload.data.items : [];
          const replayed = items.filter((item) => item.replayed).length;
          clearSelection();
          await loadDeliveries();
          const summary = "已重发 " + replayed + " 条；" + (items.length - replayed) + " 条未重发（仅 failed 可重发）。";
          setPageState(summary, replayed > 0 ? "success" : "info");
          showToast(summary, replayed > 0 ? "success" : "info");
        } catch (error) {
          const msg = error instanceof Error ? error.message : "网络请求失败";
          setPageState("批量重发失败：" + msg, "error");
          showToast("批量重发失败：" + msg, "error");
        } finally {
          isBulkActionLoading = false;
          applyBtn.disabled = false;
          refreshBtn.disabled = false;
          updateBulkActions();
        }
      };

      const executeDeleteSelectedDeliveries = async (deliveryIds) => {
        isBulkActionLoading = true;
        applyBtn.disabled = true;
        refreshBtn.disabled = true;
        updateBulkActions();
        setPageState("正在删除已结束日志...", "info");

        try {
          const response = await fetch("/admin/deliveries/batch/delete", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ deliveryIds })
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          const deleted = Number.isInteger(payload.data?.deleted) ? payload.data.deleted : 0;
          const skipped = Number.isInteger(payload.data?.skipped) ? payload.data.skipped : deliveryIds.length - deleted;
          clearSelection();
          await loadDeliveries();
          const summary = "已删除 " + deleted + " 条；" + skipped + " 条未删除（仅已结束日志可删除）。";
          setPageState(summary, deleted > 0 ? "success" : "info");
          showToast(summary, deleted > 0 ? "success" : "info");
        } catch (error) {
          const msg = error instanceof Error ? error.message : "网络请求失败";
          setPageState("批量删除失败：" + msg, "error");
          showToast("批量删除失败：" + msg, "error");
        } finally {
          isBulkActionLoading = false;
          applyBtn.disabled = false;
          refreshBtn.disabled = false;
          updateBulkActions();
        }
      };

      const deleteSelectedDeliveries = () => {
        const deliveryIds = getSelectedDeliveryIds();
        if (!deliveryIds.length) return;
        confirmDeleteText.textContent = "确定删除已选的 " + deliveryIds.length + " 条投递记录吗？排队或重试中的消息不会受影响。";
        confirmDeleteDialog.showModal();
      };

      const loadDetail = async (deliveryId, button) => {
        if (!deliveryId) return;
        detailTrigger = button;
        if (!detailDialog.open) detailDialog.showModal();
        detailState.textContent = "正在加载 " + deliveryId + " ...";
        detailSummary.innerHTML = "";
        detailJson.textContent = "{}";
        button.disabled = true;
        const originalText = button.textContent;
        button.textContent = "加载中...";
        try {
          const response = await fetch("/admin/deliveries/" + encodeURIComponent(deliveryId), {
            headers: authHeaders()
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          const item = payload.data;
          latestDetailJson = JSON.stringify(item, null, 2);
          detailState.textContent = "Delivery ID: " + deliveryId;
          detailSummary.innerHTML =
            '<span class="badge ' + badgeClass(item.status) + '">' + escapeHtml(item.status) + '</span>'
            + '<span class="tiny">Source: <code>' + escapeHtml(item.source) + '</code></span>'
            + '<span class="tiny tabular">尝试: ' + escapeHtml(String(item.attempts)) + '</span>'
            + '<span class="tiny tabular">响应: ' + escapeHtml(String(item.responseCode ?? "-")) + '</span>'
            + (item.error ? '<div class="status-banner error" style="width:100%"><strong>错误信息</strong>' + escapeHtml(item.error) + '</div>' : '');
          detailJson.textContent = latestDetailJson;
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
        syncStatusTabs();
        setPageState("正在刷新日志...", "info");
        isLoading = true;
        updatePaginationControls();
        updateBulkActions();
        applyBtn.disabled = true;
        refreshBtn.disabled = true;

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
          tableSubtitle.textContent = total === 0 ? "当前筛选条件下没有日志。" : "按创建时间倒序展示，表头固定便于滚动核对。";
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
      syncStatusTabs();

      statusTabs.forEach((tab) => {
        tab.addEventListener("click", () => {
          statusInput.value = tab.getAttribute("data-status-tab") || "";
          currentPage = 1;
          clearSelection();
          loadDeliveries();
        });
      });

      statusInput.addEventListener("change", () => {
        currentPage = 1;
        clearSelection();
        loadDeliveries();
      });

      limitInput.addEventListener("change", () => {
        currentPage = 1;
        clearSelection();
        loadDeliveries();
      });

      refreshSecondsInput.addEventListener("change", () => {
        updateAutoRefresh();
        syncUrl();
      });

      sourceInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          currentPage = 1;
          clearSelection();
          loadDeliveries();
        }
      });

      applyBtn.addEventListener("click", () => {
        currentPage = 1;
        clearSelection();
        updateAutoRefresh();
        loadDeliveries();
      });

      resetFiltersBtn.addEventListener("click", () => {
        statusInput.value = "";
        sourceInput.value = "";
        limitInput.value = "20";
        currentPage = 1;
        clearSelection();
        loadDeliveries();
      });

      refreshBtn.addEventListener("click", () => {
        loadDeliveries();
      });

      compensateBtn.addEventListener("click", async () => {
        compensateBtn.disabled = true;
        try {
          const response = await fetch("/admin/deliveries/compensate-queued?limit=20&olderThanMinutes=10", {
            method: "POST",
            headers: authHeaders()
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "补偿失败");
          const items = Array.isArray(payload.data?.items) ? payload.data.items : [];
          const replayed = items.filter((item) => item.replayed).length;
          showToast(items.length === 0 ? "当前没有超过 10 分钟的滞留队列消息" : "已补偿重投 " + replayed + " 条滞留消息", "success");
          await loadDeliveries();
        } catch (error) {
          showToast("补偿失败：" + (error instanceof Error ? error.message : "网络请求失败"), "error");
        } finally {
          compensateBtn.disabled = false;
        }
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

      confirmDeleteCloseBtn.addEventListener("click", () => confirmDeleteDialog.close());
      confirmDeleteCancelBtn.addEventListener("click", () => confirmDeleteDialog.close());
      confirmDeleteOkBtn.addEventListener("click", async () => {
        const deliveryIds = getSelectedDeliveryIds();
        confirmDeleteDialog.close();
        if (deliveryIds.length > 0) {
          await executeDeleteSelectedDeliveries(deliveryIds);
        }
      });

      detailCloseBtn.addEventListener("click", closeDetail);
      detailCopyBtn.addEventListener("click", () => copyTextWithToast(latestDetailJson, "已复制详情 JSON"));
      detailDialog.addEventListener("close", () => {
        if (detailTrigger?.isConnected && !detailTrigger.disabled) detailTrigger.focus();
      });

      copyUrlBtn.addEventListener("click", async () => {
        const ok = await copyTextWithToast(buildApiUrl(true).toString(), "含管理凭证的 API 地址已复制，请妥善保管");
        if (ok) {
          setPageState("含管理凭证的 API 地址已复制，请妥善保管", "success");
        } else {
          setPageState("复制失败，请允许剪贴板权限后重试；页面不会显示完整 token。", "error");
        }
      });

      updateAutoRefresh();
      loadDeliveries();
  `;

  return renderAdminDocument({
    title: "投递日志中心",
    activePage: "deliveries",
    adminToken: input.adminToken,
    pageStyles: LOG_PAGE_STYLES,
    bodyHtml,
    scriptCode
  });
};
