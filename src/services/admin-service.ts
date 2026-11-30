import type {
  ActivateBotResponse,
  BotStatusView,
  LoginQrcodeResponse,
  LoginSession,
  LoginStatusResponse
} from "../contracts";
import { IlinkClient, resolveSafeRedirectBaseUrl } from "../ilink/client";
import { AppError, isIlinkApiError } from "../lib/errors";
import { createSessionId } from "../lib/id";
import { nowIso } from "../lib/time";
import { BotStateRepository } from "../storage/bot-state-repository";
import { LoginSessionRepository } from "../storage/login-session-repository";

const LOGIN_EXPIRES_IN_MS = 5 * 60 * 1000;

export interface AdminServiceOptions {
  defaultVerifyPin?: boolean;
}

export class DefaultAdminService {
  private readonly defaultVerifyPin: boolean;

  public constructor(
    private readonly ilinkClient: IlinkClient,
    private readonly botRepository: BotStateRepository,
    private readonly loginSessionRepository: LoginSessionRepository,
    options: AdminServiceOptions = {}
  ) {
    this.defaultVerifyPin = options.defaultVerifyPin ?? false;
  }

  public async createLoginQrcode(options: { verifyPin?: boolean } = {}): Promise<LoginQrcodeResponse> {
    const localTokenList = await this.getLocalTokenList();
    const verifyPin = options.verifyPin ?? this.defaultVerifyPin;
    const qrcode = await this.ilinkClient.getBotQrcode({
      localTokenList,
      verifyPin
    });
    const now = Date.now();
    const session: LoginSession = {
      sessionId: createSessionId(),
      qrcodeToken: qrcode.qrcode,
      qrcodeImgContent: qrcode.qrcodeImgContent,
      status: "wait",
      pollingBaseUrl: null,
      expiresAt: new Date(now + LOGIN_EXPIRES_IN_MS).toISOString(),
      botId: null,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString()
    };

    await this.loginSessionRepository.create(session);

    return {
      sessionId: session.sessionId,
      qrcode: session.qrcodeToken,
      qrcodeImgContent: session.qrcodeImgContent,
      expiresAt: session.expiresAt
    };
  }

  public async getLoginStatus(sessionId: string): Promise<LoginStatusResponse> {
    const session = await this.loginSessionRepository.getById(sessionId);
    if (!session) {
      throw new AppError(404, "session_not_found", "未找到对应的登录会话。");
    }

    const terminal = await this.resolveTerminalSession(session);
    if (terminal) {
      return terminal;
    }

    return this.pollRemoteLoginStatus(session);
  }

  public async verifyLoginCode(sessionId: string, verifyCode: string): Promise<LoginStatusResponse> {
    const normalizedCode = verifyCode.trim();
    if (!/^[A-Za-z0-9-]{1,32}$/.test(normalizedCode)) {
      throw new AppError(400, "invalid_verify_code", "verifyCode 必须是 1-32 位数字或字母。");
    }

    const session = await this.loginSessionRepository.getById(sessionId);
    if (!session) {
      throw new AppError(404, "session_not_found", "未找到对应的登录会话。");
    }

    const terminal = await this.resolveTerminalSession(session);
    if (terminal) {
      return terminal;
    }

    return this.pollRemoteLoginStatus(session, normalizedCode);
  }

  public async activateBot(): Promise<ActivateBotResponse> {
    const bot = await this.botRepository.getCurrent();
    if (!bot) {
      throw new AppError(404, "bot_not_logged_in", "当前还没有已登录的 bot。");
    }

    let updates;
    try {
      updates = await this.ilinkClient.getUpdates(bot);
    } catch (error) {
      if (isIlinkApiError(error) && error.category === "unauthorized") {
        await this.botRepository.updateStatus("needs_login", error.message);
      }
      throw error;
    }

    const firstContextToken = updates.messages.find(
      (message) => typeof message.context_token === "string" && message.context_token.trim() !== ""
    )?.context_token;

    const contextToken = firstContextToken ?? bot.contextToken;
    const getUpdatesBuf = updates.getUpdatesBuf ?? bot.getUpdatesBuf;

    if (contextToken) {
      await this.botRepository.updateActivation({
        contextToken,
        getUpdatesBuf,
        status: "ready",
        lastError: null
      });

      return {
        status: "ready",
        botId: bot.botId,
        updatedAt: nowIso(),
        message: "bot 已激活，可以开始接收 webhook 并发信。"
      };
    }

    const activationMessage = "尚未拿到可用的 context_token，请先给“微信ClawBot”发一条消息后再调用激活接口。";
    await this.botRepository.updateActivation({
      contextToken: null,
      getUpdatesBuf,
      status: "needs_activation",
      lastError: activationMessage
    });

    return {
      status: "needs_activation",
      botId: bot.botId,
      updatedAt: nowIso(),
      message: activationMessage
    };
  }

  public async getBotStatus(): Promise<BotStatusView> {
    return this.botRepository.getStatusView();
  }

  public async cleanupExpiredLoginSessions(olderThanHours = 24): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanHours * 60 * 60 * 1000).toISOString();
    return this.loginSessionRepository.deleteExpiredBefore(cutoff);
  }

  private async getLocalTokenList(): Promise<string[]> {
    if (typeof this.botRepository.getCurrent !== "function") {
      return [];
    }

    try {
      const bot = await this.botRepository.getCurrent();
      const token = bot?.botToken?.trim();
      return token ? [token] : [];
    } catch {
      return [];
    }
  }

  private async resolveTerminalSession(session: LoginSession): Promise<LoginStatusResponse | null> {
    if (session.status === "confirmed") {
      return {
        sessionId: session.sessionId,
        status: "confirmed",
        botId: session.botId,
        expiresAt: session.expiresAt
      };
    }

    if (session.status === "binded_redirect") {
      return {
        sessionId: session.sessionId,
        status: "binded_redirect",
        botId: session.botId,
        expiresAt: session.expiresAt,
        alreadyConnected: true,
        message: "该微信已连接过当前服务，现有凭据仍有效，无需重复绑定。"
      };
    }

    if (session.status === "verify_code_blocked") {
      return {
        sessionId: session.sessionId,
        status: "verify_code_blocked",
        botId: session.botId,
        expiresAt: session.expiresAt,
        message: "多次输入验证码错误，当前二维码已锁定，请刷新二维码重试。"
      };
    }

    if (Date.parse(session.expiresAt) <= Date.now()) {
      await this.loginSessionRepository.updateStatus(session.sessionId, "expired", nowIso(), session.botId);
      return {
        sessionId: session.sessionId,
        status: "expired",
        botId: session.botId,
        expiresAt: session.expiresAt
      };
    }

    return null;
  }

  private async pollRemoteLoginStatus(
    session: LoginSession,
    verifyCode?: string,
    allowRedirectFollow = true
  ): Promise<LoginStatusResponse> {
    const remote = await this.ilinkClient.getQrcodeStatus(session.qrcodeToken, {
      baseUrl: session.pollingBaseUrl,
      verifyCode
    });
    const updatedAt = nowIso();

    if (remote.status === "scaned_but_redirect") {
      const referenceBaseUrl =
        session.pollingBaseUrl ??
        (typeof this.ilinkClient.getBaseUrl === "function" ? this.ilinkClient.getBaseUrl() : "https://ilinkai.weixin.qq.com");
      const redirectedBaseUrl = resolveSafeRedirectBaseUrl(remote.redirectHost, referenceBaseUrl);

      if (redirectedBaseUrl) {
        await this.loginSessionRepository.updateStatus(
          session.sessionId,
          "scanned",
          updatedAt,
          session.botId,
          redirectedBaseUrl
        );

        if (verifyCode && allowRedirectFollow) {
          return this.pollRemoteLoginStatus(
            {
              ...session,
              status: "scanned",
              pollingBaseUrl: redirectedBaseUrl
            },
            verifyCode,
            false
          );
        }
      } else {
        await this.loginSessionRepository.updateStatus(session.sessionId, "scanned", updatedAt, session.botId);
      }

      return {
        sessionId: session.sessionId,
        status: "scanned",
        botId: session.botId,
        expiresAt: session.expiresAt,
        message: "已扫码，已切换至微信指定节点，请在手机上继续操作。"
      };
    }

    if (remote.status === "need_verifycode") {
      await this.loginSessionRepository.updateStatus(session.sessionId, "need_verifycode", updatedAt, session.botId);
      return {
        sessionId: session.sessionId,
        status: "need_verifycode",
        botId: session.botId,
        expiresAt: session.expiresAt,
        verifyCodeRequired: true,
        verifyCodeError: Boolean(verifyCode),
        message: verifyCode
          ? "输入的数字不匹配，请重新输入手机微信上显示的数字。"
          : "请在下方输入手机微信上显示的数字配对码，以继续连接。"
      };
    }

    if (remote.status === "verify_code_blocked") {
      await this.loginSessionRepository.updateStatus(
        session.sessionId,
        "verify_code_blocked",
        updatedAt,
        session.botId
      );
      return {
        sessionId: session.sessionId,
        status: "verify_code_blocked",
        botId: session.botId,
        expiresAt: session.expiresAt,
        message: "多次输入验证码错误，当前二维码已锁定，请刷新二维码重试。"
      };
    }

    if (remote.status === "binded_redirect") {
      let existingBotId = session.botId;
      if (!existingBotId && typeof this.botRepository.getStatusView === "function") {
        try {
          existingBotId = (await this.botRepository.getStatusView()).botId;
        } catch {
          existingBotId = null;
        }
      }

      await this.loginSessionRepository.updateStatus(
        session.sessionId,
        "binded_redirect",
        updatedAt,
        existingBotId
      );
      return {
        sessionId: session.sessionId,
        status: "binded_redirect",
        botId: existingBotId,
        expiresAt: session.expiresAt,
        alreadyConnected: true,
        message: "该微信已连接过当前服务，现有凭据仍有效，无需重复绑定。"
      };
    }

    if (remote.status === "confirmed") {
      if (!remote.botToken || !remote.botId || !remote.ilinkUserId) {
        throw new AppError(502, "ilink_invalid_login_response", "iLink 返回了不完整的登录结果。");
      }

      await this.botRepository.saveLoggedInBot({
        botId: remote.botId,
        botToken: remote.botToken,
        ilinkUserId: remote.ilinkUserId,
        baseUrl: remote.baseUrl ?? null
      });
      await this.loginSessionRepository.updateStatus(session.sessionId, "confirmed", updatedAt, remote.botId);

      return {
        sessionId: session.sessionId,
        status: "confirmed",
        botId: remote.botId,
        expiresAt: session.expiresAt
      };
    }

    await this.loginSessionRepository.updateStatus(session.sessionId, remote.status, updatedAt, session.botId);

    return {
      sessionId: session.sessionId,
      status: remote.status,
      botId: session.botId,
      expiresAt: session.expiresAt,
      ...(verifyCode && remote.status === "scanned"
        ? { message: "配对码校验通过，请在手机微信上点击确认登录。" }
        : {})
    };
  }
}

