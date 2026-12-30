import axios from "axios";

import { USE_TEST_ENV } from "../../config/env";
import type { DemoPortal } from "./demo/demoPortal";
import {
  GibApiError,
  GibConnectionError,
  GibSessionExpiredError,
  extractGibErrorMessage,
  isSessionExpiredMessage,
} from "./gibErrors";

export { USE_TEST_ENV };

export const BASE_URL = USE_TEST_ENV
  ? "https://earsivportaltest.efatura.gov.tr"
  : "https://earsivportal.efatura.gov.tr";

const LOGOUT_TIMEOUT_MS = 8000;

type FormValue = string | number | boolean | null | undefined;

export type DispatchOptions = {
  /** Varsayılan 30 sn. Toplu imza gibi uzun işlemler için artırılabilir. */
  timeoutMs?: number;
  /**
   * false ise oturum düştüğünde yeniden giriş yapılıp istek TEKRARLANMAZ.
   * Geri alınamaz işlemler (imza) için kullanılır.
   */
  retryOnSessionExpired?: boolean;
};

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
  private demoPortal: DemoPortal | null = null;

  /** Deneme modundaki sahte GİB; doluyken hiçbir istek ağa çıkmaz. */
  get demo(): DemoPortal | null {
    return this.demoPortal;
  }

  startDemo(portal: DemoPortal) {
    this.demoPortal = portal;
    this.setToken("deneme");
  }

  endDemo() {
    this.demoPortal = null;
    this.clearToken();
  }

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

  async postAssosLogin(params: Record<string, FormValue>, timeoutMs = 30000) {
    return this.postForm("/earsiv-services/assos-login", params, timeoutMs);
  }

  /** Eski oturumu kapatmak girişi ve çıkışı uzun süre bekletmesin. */
  async logoutByToken(token: string) {
    return this.postAssosLogin({ assoscmd: "logout", token }, LOGOUT_TIMEOUT_MS);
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
    payload: Record<string, any>,
    options: DispatchOptions = {}
  ) {
    const timeoutMs = options.timeoutMs ?? 30000;

    try {
      return await this.dispatchOnce(cmd, pageName, payload, timeoutMs);
    } catch (error) {
      if (!(error instanceof GibSessionExpiredError)) {
        throw error;
      }

      if (options.retryOnSessionExpired === false) {
        // Sessizce tekrar denemiyoruz; oturumu yenileyip kullanıcıya bırakıyoruz.
        const renewed = await this.renewSession();
        if (!renewed) {
          this.notifySessionExpired();
        }
        throw error;
      }

      const renewed = await this.renewSession();

      if (!renewed) {
        this.notifySessionExpired();
        throw error;
      }

      try {
        return await this.dispatchOnce(cmd, pageName, payload, timeoutMs);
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
    payload: Record<string, any>,
    timeoutMs: number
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
      timeoutMs
    );

    if (!data || typeof data !== "object") {
      // Yoğunken JSON yerine hata sayfası dönebiliyor; boş liste ya da "olmadı" sayılmamalı.
      throw new GibConnectionError(
        "GİB beklenmeyen bir cevap verdi. Sistem yoğun olabilir; biraz sonra tekrar deneyin."
      );
    }

    const errorMessage = extractGibErrorMessage(data);

    if (errorMessage) {
      if (__DEV__ && process.env.NODE_ENV !== "test") {
        // Sadece komut adı ve hata metni; payload kişisel veri içerebilir.
        console.warn(`[GİB] ${cmd} (${pageName}) hata: ${errorMessage}`);
      }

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
    if (this.demoPortal) {
      return this.demoPortal.request(params);
    }

    const url = `${BASE_URL}${path}`;
    const startedAt = Date.now();

    try {
      const response = await axios.post(url, toFormUrlEncoded(params), {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        timeout,
      });

      return response.data;
    } catch (error: any) {
      const isNetworkError =
        error.message?.includes("Network Error") || error.code === "ERR_NETWORK";

      if (
        error.code === "ECONNABORTED" ||
        error.message?.includes("timeout") ||
        // React Native süre dolunca da "Network Error" veriyor; geçen süreden anlaşılır.
        (isNetworkError && Date.now() - startedAt >= timeout * 0.9)
      ) {
        throw new GibConnectionError(
          "GİB zamanında cevap vermedi. Sistem yavaş olabilir; biraz sonra tekrar deneyin."
        );
      }

      if (isNetworkError) {
        throw new GibConnectionError(
          "GİB'e bağlanılamadı. İnternet bağlantınızı kontrol edin."
        );
      }

      const status = Number(error.response?.status);
      if (status >= 500) {
        throw new GibConnectionError(
          `GİB şu an hizmet veremiyor (${status}). Biraz sonra tekrar deneyin.`
        );
      }

      throw error;
    }
  }
}