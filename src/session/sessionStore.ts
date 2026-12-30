/**
 * GİB oturumunun durumu. Uygulama oturum olmadan da çalışır; yalnız fatura ve
 * firma aktarımı oturum ister.
 *
 * checking: açılışta kayıtlı bilgilerle giriş deneniyor · in: açık · out: giriş yok
 * expired: kullanırken düştü (açık fatura ekranı kapanmaz) · leaving: çıkış yapılıyor
 */
export type GibStatus = "checking" | "in" | "out" | "expired" | "leaving";
export type GibState = {
  status: GibStatus;
  /** Otomatik giriş olmadıysa nedeni. */
  error: string;
  /** Hesapsız deneme modu; örnek faturalarla çalışılır, GİB'e bir şey gitmez. */
  demo: boolean;
};

type Gib = { login(username: string, password: string): Promise<unknown>; logout(): Promise<void>; startDemo(): void };
type Credentials = { username: string; password: string };

export type SessionDeps = {
  gib: Gib;
  /** "Beni hatırla" açıksa kayıtlı bilgiler. */
  readCredentials: () => Promise<Credentials | null>;
  /** Çıkıştan önce hesaba ait işleri durdurur ve saklı listeyi siler. */
  beforeLogout: () => Promise<void>;
};

export type SessionStore = ReturnType<typeof createSessionStore>;

export function createSessionStore({ gib, readCredentials, beforeLogout }: SessionDeps) {
  let state: GibState = { status: "checking", error: "", demo: false };
  const listeners = new Set<() => void>();

  function set(status: GibStatus, error = "", demo = false) {
    state = { status, error, demo };
    listeners.forEach((listener) => listener());
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** Kayıtlı bilgilerle girer. */
    async autoLogin(): Promise<void> {
      set("checking");
      let success = false;
      let error = "";
      try {
        const saved = await readCredentials();
        if (saved) {
          await gib.login(saved.username, saved.password);
          success = true;
        }
      } catch (err: any) {
        error = err?.message || "Lütfen tekrar deneyin.";
      }
      set(success ? "in" : "out", error);
    },

    loggedIn: () => set("in"),

    /** Yalnız oturum yokken başlar; düşmüş oturumun açık kalan gerçek faturalarıyla karışmasın. */
    startDemo() {
      if (state.status !== "out") return;
      gib.startDemo();
      set("in", "", true);
    },

    expire() {
      if (state.status === "in") set("expired");
    },

    /** Çıkış bitene kadar "leaving" kalır; bu sırada girilirse yeni oturum da silinirdi. */
    async logout(): Promise<void> {
      if (state.status !== "in" && state.status !== "expired") return;
      const { demo } = state;
      set("leaving", "", demo);
      try {
        // Denemede hesaba ait bir şey saklanmaz; gerçek hesabın saklı listesi silinmesin.
        if (!demo) await beforeLogout();
        await gib.logout();
      } finally {
        set("out");
      }
    },
  };
}
