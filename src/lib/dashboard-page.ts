import { ICONS, renderAdminDocument } from "./admin-ui";
import { escapeHtml, serializeForScript } from "./html";

const DASHBOARD_STYLES = `
.grid-two {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.15fr);
  gap: 18px;
}

.metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.metric {
  padding: 14px 16px;
  border-radius: var(--radius-md);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  min-width: 0;
}

.metric-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.metric strong {
  font-size: 12px;
  color: var(--muted);
  font-weight: 600;
}

.metric-value {
  font-size: 18px;
  font-weight: 700;
  word-break: break-word;
  font-variant-numeric: tabular-nums;
}

.metric-sub {
  margin-top: 3px;
  font-size: 12px;
  color: var(--muted);
}

.lifecycle {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.lifecycle-step {
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--surface-muted);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--muted);
}

.lifecycle-num {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11.5px;
  font-weight: 700;
  border: 1px solid var(--border-strong);
  flex-shrink: 0;
}

.lifecycle-step[data-state="done"] {
  background: var(--success-bg);
  border-color: var(--success-border);
  color: var(--success-ink);
}

.lifecycle-step[data-state="done"] .lifecycle-num {
  background: var(--success-ink);
  border-color: var(--success-ink);
  color: var(--surface);
}

.lifecycle-step[data-state="active"] {
  background: var(--warning-bg);
  border-color: var(--warning-border);
  color: var(--warning-ink);
}

.lifecycle-step[data-state="active"] .lifecycle-num {
  border-color: currentColor;
}

.form-grid {
  display: grid;
  gap: 12px;
}

.textarea-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--muted);
}

.refresh-select {
  width: auto !important;
  min-height: 38px !important;
  padding: 6px 10px !important;
  font-size: 13px !important;
}

.recent-table {
  min-width: 720px;
}

.detail-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

@container (width < 680px) {
  .recent-table,
  .recent-table tbody,
  .recent-table tr,
  .recent-table td {
    display: block;
    min-width: 0;
    width: 100%;
  }
  .recent-table thead {
    display: none;
  }
  .recent-table tbody {
    display: grid;
    gap: 10px;
    padding: 10px;
  }
  .recent-table tbody tr {
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    padding: 10px 12px;
    background: var(--surface);
  }
  .recent-table tbody td {
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr);
    gap: 8px;
    padding: 5px 0;
    border: 0;
  }
  .recent-table tbody td::before {
    content: attr(data-label);
    color: var(--muted);
    font-weight: 600;
    font-size: 12px;
  }
  .recent-table tbody td[colspan] {
    display: block;
  }
  .recent-table tbody td[colspan]::before {
    content: none;
  }
}

@media (max-width: 1040px) {
  .grid-two {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 680px) {
  .metrics,
  .lifecycle {
    grid-template-columns: 1fr;
  }
}
`;

export const renderDashboardPage = (input: {
  adminToken: string;
  refreshSeconds: number;
  logsLimit: number;
}): string => {
  const encodedToken = escapeHtml(encodeURIComponent(input.adminToken));
  const qrcodeHref = `/admin/bot/login/qrcode/page?token=${encodedToken}`;
  const deliveriesHref = `/admin/deliveries/page?token=${encodedToken}`;

  const bodyHtml = `
      <div class="stack">
        <section class="card page-head">
          <div class="page-head-copy">
            <h1>iLink 管理总览</h1>
            <p>集中巡检 Bot 登录与激活态、发送测试消息、补偿滞留队列并实时查看最近投递结果。</p>
            <div class="pill" id="hero-pill" data-tone="info" aria-live="polite">
              <span class="status-dot"></span>
              <span id="hero-pill-text">正在加载 bot 状态...</span>
            </div>
          </div>
          <div class="hero-actions">
            <select id="refresh-select" class="refresh-select" aria-label="自动刷新间隔">
              <option value="0">自动刷新：关闭</option>
              <option value="3">每 3 秒刷新</option>
              <option value="5">每 5 秒刷新</option>
              <option value="10">每 10 秒刷新</option>
              <option value="30">每 30 秒刷新</option>
            </select>
            <button type="button" class="secondary" id="refresh-all-btn">${ICONS.refresh}<span>刷新总览</span></button>
            <a class="button secondary" href="${qrcodeHref}">${ICONS.qrcode}<span>扫码登录</span></a>
            <a class="button" href="${deliveriesHref}">${ICONS.logs}<span>日志中心</span></a>
          </div>
        </section>

        <section class="grid-two">
          <section class="card section">
            <div class="section-head">
              <div>
                <h2>Bot 运行态</h2>
                <p>实时跟踪登录会话与上下文激活进度，支持一键激活和队列自愈。</p>
              </div>
              <div class="section-actions">
                <button type="button" class="secondary sm" id="refresh-status-btn">${ICONS.refresh}<span>刷新</span></button>
                <button type="button" class="secondary sm" id="compensate-btn">${ICONS.bolt}<span>补偿滞留</span></button>
                <button type="button" class="sm" id="activate-btn">${ICONS.check}<span>尝试激活</span></button>
              </div>
            </div>

            <div class="lifecycle" aria-label="Bot 就绪步骤">
              <div class="lifecycle-step" id="step-login" data-state="pending">
                <span class="lifecycle-num">1</span>
                <span>微信扫码登录</span>
              </div>
              <div class="lifecycle-step" id="step-activate" data-state="pending">
                <span class="lifecycle-num">2</span>
                <span>激活上下文</span>
              </div>
              <div class="lifecycle-step" id="step-ready" data-state="pending">
                <span class="lifecycle-num">3</span>
                <span>正常发信</span>
              </div>
            </div>

            <div class="metrics">
              <div class="metric">
                <div class="metric-head"><strong>当前状态</strong></div>
                <div class="metric-value mono" id="bot-status-value">-</div>
              </div>
              <div class="metric">
                <div class="metric-head">
                  <strong>Bot ID</strong>
                  <button type="button" class="ghost sm" id="copy-bot-id-btn" disabled title="复制 Bot ID">${ICONS.copy}</button>
                </div>
                <div class="metric-value mono" id="bot-id-value">-</div>
              </div>
              <div class="metric">
                <div class="metric-head"><strong>最后更新时间</strong></div>
                <div class="metric-value" id="bot-updated-value">-</div>
                <div class="metric-sub" id="bot-updated-rel"></div>
              </div>
              <div class="metric">
                <div class="metric-head"><strong>自动刷新</strong></div>
                <div class="metric-value tabular" id="refresh-metric-value">${input.refreshSeconds} 秒</div>
                <div class="metric-sub">最近展示 ${input.logsLimit} 条日志</div>
              </div>
            </div>

            <div class="status-banner" id="bot-banner" aria-live="polite">
              <strong>状态提示</strong>
              <div id="bot-banner-text">正在读取 bot 状态...</div>
            </div>
          </section>

          <section class="card section">
            <div class="section-head">
              <div>
                <h2>手动发送测试</h2>
                <p>通过 <code>POST /api/send</code> 提交一条测试通知，完整验证队列与 iLink 发信链路。</p>
              </div>
            </div>

            <div class="form-grid">
              <label>
                文本内容
                <textarea id="send-text" maxlength="10000" placeholder="输入测试消息，例如：Cloudflare deploy succeeded."></textarea>
              </label>
              <div class="textarea-meta">
                <span>快捷键：<kbd>Ctrl</kbd> + <kbd>Enter</kbd> 发送</span>
                <span class="tabular" id="char-count">0 / 10000</span>
              </div>
              <label>
                幂等键 dedupeKey（可选）
                <input id="send-dedupe" maxlength="128" placeholder="例如 deploy-20261130-1，同键不会重复投递" />
              </label>
              <div class="section-actions">
                <button type="button" id="send-btn">${ICONS.send}<span>发送测试消息</span></button>
                <button type="button" class="secondary" id="clear-form-btn">清空</button>
              </div>
              <div class="message-box" id="send-message" aria-live="polite">等待发送操作。如果 bot 处于 <code>logged_in</code> / <code>needs_activation</code>，请先点击左侧「尝试激活」。</div>
            </div>
          </section>
        </section>

        <section class="card section">
          <div class="section-head">
            <div>
              <h2 id="recent-logs-heading">最近投递日志</h2>
              <p>默认展示最近 ${input.logsLimit} 条记录，点击任意行「查看」可排查详情。</p>
            </div>
            <div class="section-actions">
              <button type="button" class="secondary sm" id="refresh-logs-btn">${ICONS.refresh}<span>刷新日志</span></button>
              <a class="button secondary sm" href="${deliveriesHref}">查看全部日志</a>
            </div>
          </div>

          <div class="table-wrap" tabindex="0" role="region" aria-labelledby="recent-logs-heading">
            <table class="recent-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>状态</th>
                  <th>Source</th>
                  <th>消息预览</th>
                  <th>尝试</th>
                  <th>响应</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody id="recent-log-body" aria-live="polite">
                <tr><td colspan="7" class="tiny">正在加载日志...</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <dialog class="detail-dialog" id="detail-dialog" closedby="any" aria-labelledby="detail-dialog-title">
          <div class="dialog-head">
            <div>
              <h2 id="detail-dialog-title">投递详情</h2>
              <p class="tiny" id="detail-state">加载中...</p>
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
      </div>`;

  const scriptCode = `
      let refreshSeconds = ${serializeForScript(input.refreshSeconds)};
      const logsLimit = ${serializeForScript(input.logsLimit)};
      let refreshTimer = null;
      let latestBotId = "";
      let latestDetailJson = "{}";

      const heroPill = document.getElementById("hero-pill");
      const heroPillText = document.getElementById("hero-pill-text");
      const botStatusValue = document.getElementById("bot-status-value");
      const botIdValue = document.getElementById("bot-id-value");
      const copyBotIdBtn = document.getElementById("copy-bot-id-btn");
      const botUpdatedValue = document.getElementById("bot-updated-value");
      const botUpdatedRel = document.getElementById("bot-updated-rel");
      const refreshSelect = document.getElementById("refresh-select");
      const refreshMetricValue = document.getElementById("refresh-metric-value");
      const botBanner = document.getElementById("bot-banner");
      const botBannerText = document.getElementById("bot-banner-text");
      const stepLogin = document.getElementById("step-login");
      const stepActivate = document.getElementById("step-activate");
      const stepReady = document.getElementById("step-ready");
      const sendText = document.getElementById("send-text");
      const charCount = document.getElementById("char-count");
      const sendDedupe = document.getElementById("send-dedupe");
      const sendMessage = document.getElementById("send-message");
      const recentLogBody = document.getElementById("recent-log-body");
      const activateBtn = document.getElementById("activate-btn");
      const compensateBtn = document.getElementById("compensate-btn");
      const sendBtn = document.getElementById("send-btn");
      const clearFormBtn = document.getElementById("clear-form-btn");
      const detailDialog = document.getElementById("detail-dialog");
      const detailState = document.getElementById("detail-state");
      const detailSummary = document.getElementById("detail-summary");
      const detailJson = document.getElementById("detail-json");
      const detailCopyBtn = document.getElementById("detail-copy-btn");
      const detailCloseBtn = document.getElementById("detail-close-btn");

      setupDialogLightDismiss(detailDialog);

      if (!Array.from(refreshSelect.options).some((opt) => Number(opt.value) === refreshSeconds)) {
        const customOpt = document.createElement("option");
        customOpt.value = String(refreshSeconds);
        customOpt.textContent = "每 " + refreshSeconds + " 秒刷新";
        refreshSelect.appendChild(customOpt);
      }
      refreshSelect.value = String(refreshSeconds);

      const setHeroPill = (text, tone) => {
        heroPill.setAttribute("data-tone", tone || "info");
        heroPillText.textContent = text;
      };

      const setBanner = (title, text, tone) => {
        botBanner.className = "status-banner " + (tone || "");
        botBanner.querySelector("strong").textContent = title;
        botBannerText.textContent = text;
      };

      const updateLifecycle = (status) => {
        if (status === "ready") {
          stepLogin.dataset.state = "done";
          stepActivate.dataset.state = "done";
          stepReady.dataset.state = "done";
          return;
        }
        if (status === "logged_in" || status === "needs_activation") {
          stepLogin.dataset.state = "done";
          stepActivate.dataset.state = "active";
          stepReady.dataset.state = "pending";
          return;
        }
        stepLogin.dataset.state = "active";
        stepActivate.dataset.state = "pending";
        stepReady.dataset.state = "pending";
      };

      const statusHint = (status, lastError) => {
        if (status === "ready") {
          return {
            tone: "success",
            title: "Bot 已就绪",
            text: "当前 bot 已激活，可以直接测试发信或接入外部 Webhook。"
          };
        }
        if (status === "not_logged_in") {
          return {
            tone: "warning",
            title: "尚未登录",
            text: "当前还没有已登录 bot，请先进入「扫码登录」完成微信授权。"
          };
        }
        if (status === "logged_in" || status === "needs_activation") {
          return {
            tone: "warning",
            title: "等待激活上下文",
            text: lastError || "已登录，但还没有 context_token。请先给“微信ClawBot”发一条消息，再点击「尝试激活」。"
          };
        }
        if (status === "needs_login") {
          return {
            tone: "error",
            title: "需要重新登录",
            text: lastError || "登录态可能已失效，请重新扫码登录。"
          };
        }
        return {
          tone: "error",
          title: "状态异常",
          text: lastError || "请检查上游响应与最近投递日志。"
        };
      };

      const loadBotStatus = async () => {
        try {
          const response = await fetch("/admin/bot/status", { headers: authHeaders() });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "无法读取状态");
          const data = payload.data;
          botStatusValue.textContent = data.status || "-";
          latestBotId = data.botId || "";
          botIdValue.textContent = latestBotId || "-";
          copyBotIdBtn.disabled = !latestBotId;
          botUpdatedValue.textContent = formatTimestamp(data.updatedAt);
          botUpdatedValue.title = data.updatedAt || "";
          botUpdatedRel.textContent = formatRelativeTime(data.updatedAt);
          updateLifecycle(data.status);
          const hint = statusHint(data.status, data.lastError);
          setHeroPill("当前状态：" + data.status, hint.tone);
          setBanner(hint.title, hint.text, hint.tone);
        } catch (error) {
          setHeroPill("bot 状态读取失败", "error");
          setBanner("读取失败", error instanceof Error ? error.message : "网络请求失败", "error");
        }
      };

      const openDetail = async (deliveryId) => {
        if (!deliveryId) return;
        detailState.textContent = "正在加载 " + deliveryId + " ...";
        detailSummary.innerHTML = "";
        detailJson.textContent = "{}";
        if (!detailDialog.open) detailDialog.showModal();
        try {
          const response = await fetch("/admin/deliveries/" + encodeURIComponent(deliveryId), {
            headers: authHeaders()
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "加载详情失败");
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
        }
      };

      const loadRecentLogs = async () => {
        try {
          const response = await fetch(
            "/admin/deliveries?limit=" + encodeURIComponent(String(logsLimit)),
            { headers: authHeaders() }
          );
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          const items = payload.data.items || [];
          if (!items.length) {
            recentLogBody.innerHTML = '<tr><td colspan="7" class="tiny">暂无投递日志。</td></tr>';
            return;
          }
          recentLogBody.innerHTML = items
            .map((item) => {
              const preview = item.text.length > 84 ? item.text.slice(0, 84) + "..." : item.text;
              const rel = formatRelativeTime(item.createdAt);
              return '<tr>'
                + '<td data-label="时间"><div class="tabular" title="' + escapeHtml(item.createdAt) + '">' + escapeHtml(formatTimestamp(item.createdAt)) + '</div><div class="tiny">' + (rel ? escapeHtml(rel) + ' · ' : '') + '<code>' + escapeHtml(item.deliveryId.slice(0, 8)) + '</code></div></td>'
                + '<td data-label="状态"><span class="badge ' + badgeClass(item.status) + '">' + escapeHtml(item.status) + '</span></td>'
                + '<td data-label="Source"><code>' + escapeHtml(item.source) + '</code></td>'
                + '<td data-label="消息预览">' + escapeHtml(preview) + '</td>'
                + '<td data-label="尝试" class="tabular">' + escapeHtml(String(item.attempts)) + '</td>'
                + '<td data-label="响应" class="tabular">' + escapeHtml(String(item.responseCode ?? "-")) + '</td>'
                + '<td data-label="操作"><div class="actions"><button type="button" class="secondary sm" data-view-id="' + escapeHtml(item.deliveryId) + '">查看</button>'
                + (item.status === "failed" ? '<button type="button" class="sm" data-quick-replay-id="' + escapeHtml(item.deliveryId) + '">重发</button>' : '')
                + '</div></td>'
                + '</tr>';
            })
            .join("");

          recentLogBody.querySelectorAll("button[data-view-id]").forEach((btn) => {
            btn.addEventListener("click", () => openDetail(btn.getAttribute("data-view-id")));
          });
          recentLogBody.querySelectorAll("button[data-quick-replay-id]").forEach((btn) => {
            btn.addEventListener("click", async () => {
              const id = btn.getAttribute("data-quick-replay-id");
              if (!id) return;
              btn.disabled = true;
              try {
                const res = await fetch("/admin/deliveries/" + encodeURIComponent(id) + "/replay", {
                  method: "POST",
                  headers: authHeaders()
                });
                const body = await res.json();
                if (!res.ok) throw new Error(body.message || "重发失败");
                showToast("已重新入队：" + id.slice(0, 8), "success");
                await loadRecentLogs();
              } catch (err) {
                showToast("重发失败：" + (err instanceof Error ? err.message : "网络异常"), "error");
              } finally {
                btn.disabled = false;
              }
            });
          });
        } catch (error) {
          recentLogBody.innerHTML = '<tr><td colspan="7" class="tiny">日志读取失败：'
            + escapeHtml(error instanceof Error ? error.message : "网络请求失败") + '</td></tr>';
        }
      };

      const activateBot = async () => {
        activateBtn.disabled = true;
        setHeroPill("正在激活 bot...", "info");
        try {
          const response = await fetch("/admin/bot/activate", {
            method: "POST",
            headers: authHeaders()
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          const ok = payload.data.status === "ready";
          setBanner("激活结果", payload.data.message, ok ? "success" : "warning");
          showToast(ok ? "Bot 已激活就绪" : payload.data.message, ok ? "success" : "info");
          await loadBotStatus();
        } catch (error) {
          const message = error instanceof Error ? error.message : "网络请求失败";
          setHeroPill("激活失败", "error");
          setBanner("激活失败", message, "error");
          showToast("激活失败：" + message, "error");
        } finally {
          activateBtn.disabled = false;
        }
      };

      const compensateQueued = async () => {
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
          await loadRecentLogs();
        } catch (error) {
          showToast("补偿失败：" + (error instanceof Error ? error.message : "网络请求失败"), "error");
        } finally {
          compensateBtn.disabled = false;
        }
      };

      const sendTestMessage = async () => {
        const text = sendText.value.trim();
        if (!text) {
          sendMessage.className = "message-box error";
          sendMessage.textContent = "请先输入要发送的文本内容。";
          sendText.focus();
          return;
        }

        sendBtn.disabled = true;
        sendMessage.className = "message-box";
        sendMessage.textContent = "正在提交发送请求...";

        try {
          const response = await fetch("/api/send", {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              text,
              dedupeKey: sendDedupe.value.trim() || undefined
            })
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          sendMessage.className = "message-box success";
          sendMessage.textContent = (payload.data.duplicate ? "命中幂等去重：" : "已入队：")
            + "deliveryId=" + payload.data.deliveryId + "，状态=" + payload.data.status;
          showToast(payload.data.duplicate ? "命中幂等去重，未重复发送" : "测试消息已入队", "success");
          sendText.value = "";
          charCount.textContent = "0 / 10000";
          await loadRecentLogs();
        } catch (error) {
          const msg = error instanceof Error ? error.message : "网络请求失败";
          sendMessage.className = "message-box error";
          sendMessage.textContent = "发送失败：" + msg;
          showToast("发送失败：" + msg, "error");
        } finally {
          sendBtn.disabled = false;
        }
      };

      const scheduleRefresh = () => {
        if (refreshTimer) {
          window.clearTimeout(refreshTimer);
          refreshTimer = null;
        }
        if (refreshSeconds <= 0) return;
        refreshTimer = window.setTimeout(async () => {
          await Promise.all([loadBotStatus(), loadRecentLogs()]);
          scheduleRefresh();
        }, refreshSeconds * 1000);
      };

      refreshSelect.addEventListener("change", () => {
        refreshSeconds = Number.parseInt(refreshSelect.value || "0", 10) || 0;
        refreshMetricValue.textContent = refreshSeconds > 0 ? refreshSeconds + " 秒" : "已关闭";
        scheduleRefresh();
      });

      sendText.addEventListener("input", () => {
        charCount.textContent = sendText.value.length + " / 10000";
      });

      sendText.addEventListener("keydown", (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
          event.preventDefault();
          sendTestMessage();
        }
      });

      clearFormBtn.addEventListener("click", () => {
        sendText.value = "";
        sendDedupe.value = "";
        charCount.textContent = "0 / 10000";
        sendText.focus();
      });

      copyBotIdBtn.addEventListener("click", () => {
        if (latestBotId) copyTextWithToast(latestBotId, "已复制 Bot ID");
      });

      detailCloseBtn.addEventListener("click", () => detailDialog.close());
      detailCopyBtn.addEventListener("click", () => copyTextWithToast(latestDetailJson, "已复制详情 JSON"));

      document.getElementById("refresh-all-btn").addEventListener("click", async () => {
        await Promise.all([loadBotStatus(), loadRecentLogs()]);
        showToast("总览数据已刷新", "success");
      });
      document.getElementById("refresh-status-btn").addEventListener("click", loadBotStatus);
      document.getElementById("refresh-logs-btn").addEventListener("click", loadRecentLogs);
      activateBtn.addEventListener("click", activateBot);
      compensateBtn.addEventListener("click", compensateQueued);
      sendBtn.addEventListener("click", sendTestMessage);

      loadBotStatus();
      loadRecentLogs();
      if (refreshSeconds > 0) scheduleRefresh();
  `;

  return renderAdminDocument({
    title: "iLink 管理总览",
    activePage: "dashboard",
    adminToken: input.adminToken,
    pageStyles: DASHBOARD_STYLES,
    bodyHtml,
    scriptCode
  });
};
