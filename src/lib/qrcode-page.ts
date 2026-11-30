import { ICONS, renderAdminDocument } from "./admin-ui";
import { escapeHtml, serializeForScript } from "./html";

const QRCODE_STYLES = `
.qr-shell {
  width: min(960px, 100%);
  margin-inline: auto;
  display: grid;
  gap: 18px;
}

.qr-stepper {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.qr-step {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--muted);
  font-weight: 600;
}

.qr-step-badge {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-strong);
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;
}

.qr-step[data-state="active"] {
  border-color: var(--brand);
  color: var(--text);
  background: var(--surface-muted);
}

.qr-step[data-state="active"] .qr-step-badge {
  background: var(--brand);
  border-color: var(--brand);
  color: var(--brand-ink);
}

.qr-step[data-state="done"] {
  background: var(--success-bg);
  border-color: var(--success-border);
  color: var(--success-ink);
}

.qr-step[data-state="done"] .qr-step-badge {
  background: var(--success-ink);
  border-color: var(--success-ink);
  color: var(--surface);
}

.qr-grid {
  display: grid;
  grid-template-columns: minmax(270px, 340px) minmax(0, 1fr);
}

.qr-stage {
  padding: clamp(20px, 3vw, 30px);
  display: grid;
  place-items: center;
  gap: 12px;
  border-right: 1px solid var(--border);
  background: var(--surface-muted);
}

.qr-frame {
  position: relative;
  padding: 14px;
  border-radius: var(--radius-md);
  background: #ffffff;
  color: #0f172a;
  color-scheme: light;
  border: 1px solid #e2e8f0;
  box-shadow: 0 4px 18px rgba(15, 23, 42, 0.08);
  width: min(296px, 100%);
}

.qr-frame svg {
  display: block;
  width: 100%;
  height: auto;
}

.qr-expired-overlay {
  position: absolute;
  inset: 0;
  border-radius: var(--radius-md);
  background: rgba(15, 23, 42, 0.82);
  color: #f8fafc;
  display: grid;
  place-items: center;
  padding: 16px;
  text-align: center;
}

.qr-expired-overlay[hidden] {
  display: none;
}

.qr-countdown {
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.qr-countdown[data-urgent="true"] {
  color: var(--warning-ink);
}

.qr-content {
  padding: clamp(20px, 3vw, 30px);
  display: grid;
  align-content: start;
  gap: 16px;
  min-width: 0;
}

.meta-list {
  display: grid;
  gap: 8px;
}

.meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  font-size: 13px;
  min-width: 0;
}

.meta-row > div {
  min-width: 0;
  overflow-wrap: anywhere;
}

@media (max-width: 820px) {
  .qr-grid {
    grid-template-columns: 1fr;
  }
  .qr-stage {
    border-right: 0;
    border-bottom: 1px solid var(--border);
  }
  .qr-stepper {
    grid-template-columns: 1fr;
  }
}
`;

export const renderQrcodeLoginPage = (input: {
  sessionId: string;
  expiresAt: string;
  svgMarkup: string;
  adminToken: string;
}): string => {
  const escapedSessionId = escapeHtml(input.sessionId);
  const escapedExpiresAt = escapeHtml(input.expiresAt);
  const encodedToken = escapeHtml(encodeURIComponent(input.adminToken));
  const refreshHref = `/admin/bot/login/qrcode/page?token=${encodedToken}`;
  const dashboardHref = `/admin/dashboard?token=${encodedToken}`;

  const bodyHtml = `
      <div class="qr-shell">
        <div class="qr-stepper" aria-label="登录激活步骤">
          <div class="qr-step" id="qr-step-1" data-state="active">
            <span class="qr-step-badge">1</span>
            <span>微信扫描二维码</span>
          </div>
          <div class="qr-step" id="qr-step-2" data-state="pending">
            <span class="qr-step-badge">2</span>
            <span>手机确认并给 ClawBot 发消息</span>
          </div>
          <div class="qr-step" id="qr-step-3" data-state="pending">
            <span class="qr-step-badge">3</span>
            <span>点击激活完成就绪</span>
          </div>
        </div>

        <section class="card">
          <div class="qr-grid">
            <div class="qr-stage">
              <div class="qr-frame">
                ${input.svgMarkup}
                <div class="qr-expired-overlay" id="qr-expired-overlay" hidden>
                  <div>
                    <p style="color:#f8fafc;font-weight:700;margin-bottom:10px">二维码已过期</p>
                    <a class="button" href="${refreshHref}">${ICONS.refresh}<span>重新获取二维码</span></a>
                  </div>
                </div>
              </div>
              <div class="qr-countdown" id="qr-countdown" aria-live="off">正在计算有效期...</div>
            </div>

            <div class="qr-content">
              <div>
                <h1>扫码登录 iLink</h1>
                <p>打开微信扫描左侧二维码，页面会自动轮询登录态；确认登录后可直接在此完成激活。</p>
              </div>

              <div class="meta-list">
                <div class="meta-row">
                  <div><strong>Session ID：</strong><code>${escapedSessionId}</code></div>
                  <button type="button" class="ghost sm" id="copy-session-btn" title="复制 Session ID">${ICONS.copy}</button>
                </div>
                <div class="meta-row">
                  <div><strong>过期时间：</strong><code id="expires-at-value" title="${escapedExpiresAt}">${escapedExpiresAt}</code></div>
                </div>
              </div>

              <div class="status-banner" id="status-box" aria-live="polite">
                <strong>登录状态</strong>
                <div id="status-text">当前状态：等待扫码</div>
              </div>

              <div class="actions">
                <button type="button" id="activate-btn" disabled>${ICONS.check}<span>确认后激活</span></button>
                <a class="button secondary" href="${refreshHref}">${ICONS.refresh}<span>刷新二维码</span></a>
                <a class="button secondary" href="${dashboardHref}">返回管理主页</a>
              </div>

              <p class="tiny" id="hint-box">提示：登录确认后，请先在微信给「微信ClawBot」发一条任意消息，再点击「确认后激活」以获取可用 context_token。</p>
            </div>
          </div>
        </section>
      </div>`;

  const scriptCode = `
      const sessionId = ${serializeForScript(input.sessionId)};
      const expiresAtIso = ${serializeForScript(input.expiresAt)};
      const statusBox = document.getElementById("status-box");
      const statusText = document.getElementById("status-text");
      const hintBox = document.getElementById("hint-box");
      const activateBtn = document.getElementById("activate-btn");
      const qrCountdown = document.getElementById("qr-countdown");
      const qrExpiredOverlay = document.getElementById("qr-expired-overlay");
      const expiresAtValue = document.getElementById("expires-at-value");
      const copySessionBtn = document.getElementById("copy-session-btn");
      const step1 = document.getElementById("qr-step-1");
      const step2 = document.getElementById("qr-step-2");
      const step3 = document.getElementById("qr-step-3");

      let polling = true;
      let loggedIn = false;
      let countdownTimer = null;

      expiresAtValue.textContent = formatTimestamp(expiresAtIso);

      const updateCountdown = () => {
        if (loggedIn) {
          qrCountdown.textContent = "登录已确认，可继续激活";
          qrCountdown.dataset.urgent = "false";
          return;
        }
        const remainingMs = Date.parse(expiresAtIso) - Date.now();
        if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
          qrCountdown.textContent = "二维码已过期";
          qrCountdown.dataset.urgent = "true";
          qrExpiredOverlay.hidden = false;
          polling = false;
          return;
        }
        const totalSec = Math.ceil(remainingMs / 1000);
        const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
        const secs = String(totalSec % 60).padStart(2, "0");
        qrCountdown.textContent = "有效期剩余 " + mins + ":" + secs;
        qrCountdown.dataset.urgent = totalSec <= 60 ? "true" : "false";
        countdownTimer = window.setTimeout(updateCountdown, 1000);
      };

      const schedulePoll = () => {
        if (polling) window.setTimeout(fetchStatus, 2000);
      };

      const setStatus = (text, tone) => {
        statusBox.className = "status-banner " + (tone || "");
        statusText.textContent = text;
      };

      const fetchStatus = async () => {
        if (!polling) return;
        try {
          const response = await fetch("/admin/bot/login/status/" + encodeURIComponent(sessionId), {
            headers: authHeaders()
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");

          const status = payload.data.status;
          if (status === "wait") {
            step1.dataset.state = "active";
            step2.dataset.state = "pending";
            setStatus("当前状态：等待扫码", "");
          }
          if (status === "scanned") {
            step1.dataset.state = "done";
            step2.dataset.state = "active";
            setStatus("当前状态：已扫码，请在微信上点击确认登录", "warning");
          }
          if (status === "expired") {
            setStatus("当前状态：二维码已过期，请点击「刷新二维码」重新获取。", "error");
            qrExpiredOverlay.hidden = false;
            polling = false;
          }
          if (status === "confirmed") {
            loggedIn = true;
            step1.dataset.state = "done";
            step2.dataset.state = "done";
            step3.dataset.state = "active";
            activateBtn.disabled = false;
            setStatus("当前状态：登录已确认，请继续激活。", "success");
            hintBox.textContent = "下一步：先给「微信ClawBot」发一条消息，然后点击「确认后激活」。";
            showToast("微信登录已确认，可以开始激活", "success");
            polling = false;
            if (countdownTimer) window.clearTimeout(countdownTimer);
            updateCountdown();
          }
        } catch (error) {
          setStatus("状态查询失败：" + (error instanceof Error ? error.message : "网络请求失败"), "error");
        } finally {
          schedulePoll();
        }
      };

      activateBtn.addEventListener("click", async () => {
        activateBtn.disabled = true;
        activateBtn.textContent = "激活中...";
        setStatus("正在尝试激活...", "");
        try {
          const response = await fetch("/admin/bot/activate", {
            method: "POST",
            headers: authHeaders()
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          const result = payload.data;
          if (result.status === "ready") {
            step3.dataset.state = "done";
            setStatus("激活成功：bot 已就绪，可以开始发信。", "success");
            hintBox.textContent = "现在可以返回管理主页发送测试消息，或接入外部 Webhook。";
            activateBtn.textContent = "已激活";
            showToast("Bot 已激活并就绪", "success");
            return;
          }
          setStatus("激活未完成：" + result.message, "warning");
          hintBox.textContent = result.message;
        } catch (error) {
          setStatus("激活失败：" + (error instanceof Error ? error.message : "网络请求失败"), "error");
        } finally {
          if (activateBtn.textContent !== "已激活") {
            activateBtn.disabled = !loggedIn;
            activateBtn.textContent = "确认后激活";
          }
        }
      });

      copySessionBtn.addEventListener("click", () => copyTextWithToast(sessionId, "已复制 Session ID"));

      updateCountdown();
      fetchStatus();
  `;

  return renderAdminDocument({
    title: "iLink 登录二维码",
    activePage: "qrcode",
    adminToken: input.adminToken,
    pageStyles: QRCODE_STYLES,
    bodyHtml,
    scriptCode
  });
};
