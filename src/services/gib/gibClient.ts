import axios from "axios";

import { USE_TEST_ENV } from "../../config/env";
import {
  GibApiError,
  GibSessionExpiredError,
  extractGibErrorMessage,
  isSessionExpiredMessage,
} from "./gibErrors";

export { USE_TEST_ENV };

export const BASE_URL = USE_TEST_ENV
  ? "https://earsivportaltest.efatura.gov.tr"
  : "https://earsivportal.efatura.gov.tr";

type FormValue = string | number | boolean | null | undefined;

function toFormUrlEncoded(data: Record<string, FormValue>) {
  return Object.entries(data)
    .map(([key, value]) => {
      return `${encodeURIComponent(key)}=${encodeURIComponent(
        String(value ?? "")
      )}`;
    })
    .join("&");
}

function makeCallId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export class GibClient {
  private token: string | null = null;
  private reauthenticate: (() => Promise<boolean>) | null = null;
  private reauthInFlight: Promise<boolean> | null = null;
  private onSessionExpired: (() => void) | null = null;
  private sessionExpiredNotified = false;

  getToken() {
    return this.token;
  }

  setToken(token: string) {
    this.token = token;
    this.sessionExpiredNotified = false;
  }

  clearToken() {
    this.token = null;
  }

  isLoggedIn() {
    return Boolean(this.token);
  }

  async postAssosLogin(params: Record<string, FormValue>) {
    return this.postForm("/earsiv-services/assos-login", params, 30000);
  }

  async logoutByToken(token: string) {
    return this.postAssosLogin({
      assoscmd: "logout",
      token,
    });
  }

  /**
   * Oturum düştüğünde yeniden giriş yapmayı deneyen fonksiyon.
   * true dönerse istek yeni token ile bir kez tekrarlanır.
   */
  setReauthenticator(fn: (() => Promise<boolean>) | null) {
    this.reauthenticate = fn;
  }

  /** Yeniden giriş de başarısız olduğunda çağrılır (ör. giriş ekranına dön). */
  setSessionExpiredHandler(fn: (() => void) | null) {
    this.onSessionExpired = fn;
  }

  async dispatch(
    cmd: string,
    pageName: string,
    payload: Record<string, any>
  ) {
    try {
      return await this.dispatchOnce(cmd, pageName, payload);
    } catch (error) {
      if (!(error instanceof GibSessionExpiredError)) {
        throw error;
      }

      const renewed = await this.renewSession();

      if (!renewed) {
        this.notifySessionExpired();
        throw error;
      }

      try {
        return await this.dispatchOnce(cmd, pageName, payload);
      } catch (retryError) {
        if (retryError instanceof GibSessionExpiredError) {
          this.notifySessionExpired();
        }
        throw retryError;
      }
    }
  }

  private async dispatchOnce(
    cmd: string,
    pageName: string,
    payload: Record<string, any>
  ) {
    if (!this.token) {
      throw new GibSessionExpiredError("Oturum bulunamadı. Lütfen giriş yapın.");
    }

    const data = await this.postForm(
      "/earsiv-services/dispatch",
      {
        callid: makeCallId(),
        token: this.token,
        cmd,
        pageName,
        jp: JSON.stringify(payload ?? {}),
      },
      30000
    );

    const errorMessage = extractGibErrorMessage(data);

    if (errorMessage) {
      if (isSessionExpiredMessage(errorMessage)) {
        throw new GibSessionExpiredError(errorMessage, data);
      }

      throw new GibApiError(errorMessage, data);
    }

    return data;
  }

  /** Eşzamanlı istekler tek bir yeniden giriş denemesini paylaşır. */
  private renewSession(): Promise<boolean> {
    if (!this.reauthenticate) {
      return Promise.resolve(false);
    }

    if (!this.reauthInFlight) {
      this.reauthInFlight = this.reauthenticate()
        .catch(() => false)
        .finally(() => {
          this.reauthInFlight = null;
        });
    }

    return this.reauthInFlight;
  }

  /** Eşzamanlı başarısız istekler kullanıcıya tek bir kez bildirilir. */
  private notifySessionExpired() {
    this.clearToken();

    if (this.sessionExpiredNotified) {
      return;
    }

    this.sessionExpiredNotified = true;
    this.onSessionExpired?.();
  }

  buildDownloadUrl(params: {
    ettn: string;
    onayDurumu: string;
    belgeTip: string;
  }) {
    if (!this.token) {
      throw new Error("Token yok. Önce giriş yapılmalı.");
    }

    if (!params.ettn) {
      throw new Error("Belge ETTN bilgisi bulunamadı.");
    }

    const query = new URLSearchParams({
      token: this.token,
      ettn: params.ettn,
      onayDurumu: params.onayDurumu || "Onaylandı",
      belgeTip: params.belgeTip || "FATURA",
      cmd: "EARSIV_PORTAL_BELGE_INDIR",
    });

    return `${BASE_URL}/earsiv-services/download?${query.toString()}`;
  }

  private async postForm(
    path: string,
    params: Record<string, FormValue>,
    timeout: number
  ) {
    const url = `${BASE_URL}${path}`;

    try {
      const response = await axios.post(url, toFormUrlEncoded(params), {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        timeout,
      });

      return response.data;
    } catch (error: any) {
      if (
        error.code === "ECONNABORTED" ||
        error.message?.includes("timeout")
      ) {
        throw new Error(
          "Bağlantı zaman aşımına uğradı. İnternet bağlantınızı kontrol edin."
        );
      }

      if (
        error.message?.includes("Network Error") ||
        error.code === "ERR_NETWORK"
      ) {
        throw new Error(
          "İnternet bağlantısı hatası. Lütfen bağlantınızı kontrol edin."
        );
      }

      throw error;
    }
  }
}