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
  background: rgba(15, 23, 42, 0.84);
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

.pin-card {
  padding: 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--warning-border);
  background: var(--warning-bg);
  color: var(--warning-ink);
  display: grid;
  gap: 12px;
}

.pin-card[hidden] {
  display: none;
}

.pin-form {
  display: grid;
  gap: 10px;
}

.pin-field {
  display: grid;
  gap: 6px;
}

.pin-label {
  display: block;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text);
}

.pin-hint {
  font-size: 12.5px;
  color: var(--warning-ink);
  line-height: 1.45;
}

.pin-row {
  display: flex;
  align-items: stretch;
  gap: 8px;
  flex-wrap: wrap;
}

.pin-input {
  flex: 1 1 180px;
  font-family: var(--font-mono);
  font-size: max(1.125rem, 1rem);
  letter-spacing: 0.28em;
  min-height: 48px;
  padding: 0.625rem 0.875rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-variant-numeric: tabular-nums;
}

.pin-input:user-invalid,
.pin-input[aria-invalid="true"] {
  border-color: var(--danger-solid);
}

.pin-submit {
  min-height: 48px;
  padding-inline: 18px;
}

.pin-error {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--danger-ink);
}

.pin-error[hidden] {
  display: none;
}

@media (pointer: coarse) {
  .pin-input,
  .pin-submit {
    min-height: 52px;
  }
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
  const encodedSessionId = escapeHtml(encodeURIComponent(input.sessionId));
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
            <span>手机确认并完成安全校验</span>
          </div>
          <div class="qr-step" id="qr-step-3" data-state="pending">
            <span class="qr-step-badge">3</span>
            <span>给 ClawBot 发消息并激活</span>
          </div>
        </div>

        <section class="card">
          <div class="qr-grid">
            <div class="qr-stage">
              <div class="qr-frame">
                ${input.svgMarkup}
                <div class="qr-expired-overlay" id="qr-expired-overlay" hidden>
                  <div>
                    <p id="qr-overlay-title" style="color:#f8fafc;font-weight:700;margin-bottom:10px">二维码已过期</p>
                    <a class="button" href="${refreshHref}">${ICONS.refresh}<span>重新获取二维码</span></a>
                  </div>
                </div>
              </div>
              <div class="qr-countdown" id="qr-countdown" aria-live="off">正在计算有效期...</div>
            </div>

            <div class="qr-content">
              <div>
                <h1>扫码登录 iLink</h1>
                <p>打开微信扫描左侧二维码，页面会自动轮询登录态；若微信要求输入手机端数字配对码（PIN），下方会自动展示校验表单。</p>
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

              <section class="pin-card" id="verify-pin-section" aria-labelledby="verify-pin-heading" hidden>
                <form
                  id="verify-pin-form"
                  class="pin-form"
                  method="POST"
                  action="/admin/bot/login/verify/${encodedSessionId}"
                  novalidate
                >
                  <div class="pin-field">
                    <label class="pin-label" id="verify-pin-heading" for="verify-pin-input">
                      手机微信配对码（PIN）<span aria-hidden="true"> *</span>
                    </label>
                    <p class="pin-hint" id="verify-pin-hint">
                      请输入手机微信界面上显示的数字配对码（仅数字，提交后将自动校验并继续登录）。
                    </p>
                    <div class="pin-row">
                      <input
                        class="pin-input"
                        type="text"
                        id="verify-pin-input"
                        name="verifyCode"
                        inputmode="numeric"
                        autocomplete="one-time-code"
                        autocorrect="off"
                        autocapitalize="none"
                        spellcheck="false"
                        enterkeyhint="done"
                        pattern="[0-9]{1,16}"
                        maxlength="16"
                        aria-describedby="verify-pin-hint verify-pin-error"
                        required
                      />
                      <button type="submit" class="pin-submit" id="verify-pin-submit">${ICONS.check}<span>提交配对码</span></button>
                    </div>
                    <p class="pin-error" id="verify-pin-error" role="status" aria-live="polite" hidden></p>
                  </div>
                </form>
              </section>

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
      const qrOverlayTitle = document.getElementById("qr-overlay-title");
      const expiresAtValue = document.getElementById("expires-at-value");
      const copySessionBtn = document.getElementById("copy-session-btn");
      const step1 = document.getElementById("qr-step-1");
      const step2 = document.getElementById("qr-step-2");
      const step3 = document.getElementById("qr-step-3");
      const verifyPinSection = document.getElementById("verify-pin-section");
      const verifyPinForm = document.getElementById("verify-pin-form");
      const verifyPinInput = document.getElementById("verify-pin-input");
      const verifyPinSubmit = document.getElementById("verify-pin-submit");
      const verifyPinError = document.getElementById("verify-pin-error");

      let polling = true;
      let pollTimer = null;
      let waitingForPinInput = false;
      let loggedIn = false;
      let countdownTimer = null;
      let pinEdited = false;

      expiresAtValue.textContent = formatTimestamp(expiresAtIso);

      const clearPollTimer = () => {
        if (pollTimer) {
          window.clearTimeout(pollTimer);
          pollTimer = null;
        }
      };

      const setPinError = (message) => {
        if (message) {
          verifyPinInput.setAttribute("aria-invalid", "true");
          verifyPinError.textContent = message;
          verifyPinError.hidden = false;
        } else {
          verifyPinInput.removeAttribute("aria-invalid");
          verifyPinError.textContent = "";
          verifyPinError.hidden = true;
        }
      };

      const showPinForm = (errorMessage) => {
        const wasHidden = verifyPinSection.hidden;
        verifyPinSection.hidden = false;
        waitingForPinInput = true;
        clearPollTimer();
        setPinError(errorMessage || "");
        if (wasHidden || errorMessage) {
          verifyPinInput.focus();
          if (errorMessage) {
            verifyPinInput.select();
          }
        }
      };

      const hidePinForm = () => {
        verifyPinSection.hidden = true;
        waitingForPinInput = false;
        pinEdited = false;
        verifyPinInput.value = "";
        setPinError("");
      };

      const showOverlay = (title) => {
        qrOverlayTitle.textContent = title;
        qrExpiredOverlay.hidden = false;
      };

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
          showOverlay("二维码已过期");
          hidePinForm();
          polling = false;
          clearPollTimer();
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
        clearPollTimer();
        if (polling && !waitingForPinInput) {
          pollTimer = window.setTimeout(fetchStatus, 2000);
        }
      };

      const setStatus = (text, tone) => {
        statusBox.className = "status-banner " + (tone || "");
        statusText.textContent = text;
      };

      const applyLoginStatus = (data) => {
        const status = data.status;

        if (status === "wait") {
          hidePinForm();
          step1.dataset.state = "active";
          step2.dataset.state = "pending";
          setStatus(data.message || "当前状态：等待扫码", "");
          return;
        }

        if (status === "scanned") {
          hidePinForm();
          step1.dataset.state = "done";
          step2.dataset.state = "active";
          setStatus(data.message || "当前状态：已扫码，请在微信上点击确认登录", "warning");
          return;
        }

        if (status === "need_verifycode") {
          step1.dataset.state = "done";
          step2.dataset.state = "active";
          const isMismatch = Boolean(data.verifyCodeError);
          setStatus(
            data.message || (isMismatch ? "配对码不匹配，请重新输入手机微信上显示的数字。" : "当前状态：需要输入手机微信显示的数字配对码"),
            isMismatch ? "error" : "warning"
          );
          showPinForm(isMismatch ? (data.message || "输入的数字不匹配，请重新输入。") : "");
          return;
        }

        if (status === "verify_code_blocked") {
          hidePinForm();
          setStatus(data.message || "当前状态：多次输入错误，当前二维码已锁定，请点击「刷新二维码」重试。", "error");
          showOverlay("配对码验证已锁定");
          polling = false;
          clearPollTimer();
          return;
        }

        if (status === "expired") {
          hidePinForm();
          setStatus("当前状态：二维码已过期，请点击「刷新二维码」重新获取。", "error");
          showOverlay("二维码已过期");
          polling = false;
          clearPollTimer();
          return;
        }

        if (status === "binded_redirect") {
          hidePinForm();
          loggedIn = true;
          step1.dataset.state = "done";
          step2.dataset.state = "done";
          step3.dataset.state = "active";
          activateBtn.disabled = false;
          setStatus(data.message || "当前状态：该微信已连接过当前服务，现有凭据仍有效。", "success");
          hintBox.textContent = "现有登录凭据仍有效，可直接点击「确认后激活」或返回管理主页。";
          showToast("已连接过当前服务，无需重复绑定", "success");
          polling = false;
          clearPollTimer();
          if (countdownTimer) window.clearTimeout(countdownTimer);
          updateCountdown();
          return;
        }

        if (status === "confirmed") {
          hidePinForm();
          loggedIn = true;
          step1.dataset.state = "done";
          step2.dataset.state = "done";
          step3.dataset.state = "active";
          activateBtn.disabled = false;
          setStatus("当前状态：登录已确认，请继续激活。", "success");
          hintBox.textContent = "下一步：先给「微信ClawBot」发一条消息，然后点击「确认后激活」。";
          showToast("微信登录已确认，可以开始激活", "success");
          polling = false;
          clearPollTimer();
          if (countdownTimer) window.clearTimeout(countdownTimer);
          updateCountdown();
        }
      };

      const fetchStatus = async () => {
        if (!polling || waitingForPinInput) return;
        try {
          const response = await fetch("/admin/bot/login/status/" + encodeURIComponent(sessionId), {
            headers: authHeaders()
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "未知错误");
          applyLoginStatus(payload.data);
        } catch (error) {
          setStatus("状态查询失败：" + (error instanceof Error ? error.message : "网络请求失败"), "error");
        } finally {
          schedulePoll();
        }
      };

      const validatePinValue = (raw) => {
        const value = raw.trim();
        if (!value) return "请输入手机微信上显示的数字配对码。";
        if (!/^[0-9]{1,16}$/.test(value)) return "配对码仅支持 1-16 位数字，请检查后重试。";
        return "";
      };

      verifyPinInput.addEventListener("input", () => {
        pinEdited = true;
        if (!validatePinValue(verifyPinInput.value)) {
          setPinError("");
        }
      });

      verifyPinInput.addEventListener("blur", () => {
        if (!pinEdited || verifyPinSection.hidden) return;
        setPinError(validatePinValue(verifyPinInput.value));
      });

      verifyPinForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const code = verifyPinInput.value.trim();
        const validationError = validatePinValue(code);
        if (validationError) {
          setPinError(validationError);
          verifyPinInput.focus();
          return;
        }

        verifyPinSubmit.disabled = true;
        setPinError("");
        setStatus("正在提交配对码校验...", "warning");
        try {
          const response = await fetch("/admin/bot/login/verify/" + encodeURIComponent(sessionId), {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ verifyCode: code })
          });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.message || "配对码校验失败");
          applyLoginStatus(payload.data);
          schedulePoll();
        } catch (error) {
          const message = error instanceof Error ? error.message : "网络请求失败";
          setStatus("配对码提交失败：" + message, "error");
          setPinError(message);
          verifyPinInput.focus();
        } finally {
          verifyPinSubmit.disabled = false;
        }
      });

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
