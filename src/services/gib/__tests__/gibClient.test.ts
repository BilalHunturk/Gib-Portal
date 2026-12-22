jest.mock("axios", () => ({ __esModule: true, default: { post: jest.fn() } }));

import axios from "axios";

import { GibClient } from "../gibClient";
import {
  GibApiError,
  GibConnectionError,
  GibSessionExpiredError,
  extractGibErrorMessage,
  isSessionExpiredMessage,
} from "../gibErrors";

const post = (axios as unknown as { post: jest.Mock }).post;

const SESSION_EXPIRED = {
  error: "1",
  messages: [{ type: "4", text: "Oturum zamanaşımına uğradı, yeniden giriş yapmalısınız." }],
};

function tokenOf(call: unknown[]) {
  return new URLSearchParams(String(call[1])).get("token");
}

beforeEach(() => {
  post.mockReset();
});

describe("extractGibErrorMessage", () => {
  it("hata yoksa null döner", () => {
    expect(extractGibErrorMessage({ data: [] })).toBeNull();
    expect(extractGibErrorMessage(null)).toBeNull();
  });

  it("messages[].text alanlarını birleştirir", () => {
    expect(
      extractGibErrorMessage({
        error: "1",
        messages: [{ text: "Birinci" }, { text: "İkinci" }],
      })
    ).toBe("Birinci\nİkinci");
  });

  it("metin hata alanını kullanır, sayısal kodu göstermez", () => {
    expect(extractGibErrorMessage({ error: "Geçersiz VKN" })).toBe("Geçersiz VKN");
    expect(extractGibErrorMessage({ error: "1" })).toBe("GİB isteği başarısız oldu.");
  });

  it('error "0" hata sayılmaz', () => {
    expect(extractGibErrorMessage({ error: "0", data: { sonuc: "1" } })).toBeNull();
    expect(extractGibErrorMessage({ error: 0 })).toBeNull();
    expect(extractGibErrorMessage({ error: "" })).toBeNull();
  });

  it("oturum mesajlarını tanır", () => {
    expect(isSessionExpiredMessage(SESSION_EXPIRED.messages[0].text)).toBe(true);
    expect(isSessionExpiredMessage("Alıcı VKN hatalı")).toBe(false);
  });
});

describe("GibClient.dispatch", () => {
  it("iş hatasını GibApiError olarak fırlatır ve yeniden giriş denemez", async () => {
    const client = new GibClient();
    const reauth = jest.fn(async () => true);
    client.setToken("t1");
    client.setReauthenticator(reauth);
    post.mockResolvedValueOnce({ data: { error: "1", messages: [{ text: "Alıcı VKN hatalı" }] } });

    await expect(client.dispatch("CMD", "PAGE", {})).rejects.toThrow(GibApiError);
    expect(reauth).not.toHaveBeenCalled();
  });

  it("oturum düşünce yeniden giriş yapıp isteği yeni token ile tekrarlar", async () => {
    const client = new GibClient();
    client.setToken("old");
    client.setReauthenticator(async () => {
      client.setToken("new");
      return true;
    });
    post
      .mockResolvedValueOnce({ data: SESSION_EXPIRED })
      .mockResolvedValueOnce({ data: { data: ["ok"] } });

    await expect(client.dispatch("CMD", "PAGE", {})).resolves.toEqual({ data: ["ok"] });
    expect(post).toHaveBeenCalledTimes(2);
    expect(tokenOf(post.mock.calls[0])).toBe("old");
    expect(tokenOf(post.mock.calls[1])).toBe("new");
  });

  it("yeniden giriş başarısızsa bir kez bildirir ve hatayı fırlatır", async () => {
    const client = new GibClient();
    const onExpired = jest.fn();
    client.setToken("old");
    client.setReauthenticator(async () => false);
    client.setSessionExpiredHandler(onExpired);
    post.mockResolvedValue({ data: SESSION_EXPIRED });

    await expect(client.dispatch("A", "P", {})).rejects.toBeInstanceOf(GibSessionExpiredError);
    await expect(client.dispatch("B", "P", {})).rejects.toBeInstanceOf(GibSessionExpiredError);

    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(client.isLoggedIn()).toBe(false);
  });

  it("eşzamanlı istekler tek bir yeniden girişi paylaşır", async () => {
    const client = new GibClient();
    let reauthCount = 0;
    client.setToken("old");
    client.setReauthenticator(async () => {
      reauthCount += 1;
      await new Promise((r) => setTimeout(r, 10));
      client.setToken("new");
      return true;
    });
    post.mockImplementation(async (_url: string, body: string) => {
      const token = new URLSearchParams(body).get("token");
      return { data: token === "old" ? SESSION_EXPIRED : { data: [] } };
    });

    await Promise.all([
      client.dispatch("A", "P", {}),
      client.dispatch("B", "P", {}),
    ]);

    expect(reauthCount).toBe(1);
  });
});

describe("GİB'e ulaşılamaması", () => {
  const send = () => {
    const client = new GibClient();
    client.setToken("t");
    return client.dispatch("CMD", "PAGE", {}, { timeoutMs: 1000 });
  };
  afterEach(() => jest.restoreAllMocks());

  it("süre dolunca gelen Network Error'ı internet hatası sanmaz", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(0);
    post.mockImplementation(async () => {
      now.mockReturnValue(1000);
      throw Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" });
    });
    await expect(send()).rejects.toThrow("GİB zamanında cevap vermedi");
  });

  it("hemen gelen Network Error internet hatasıdır", async () => {
    post.mockRejectedValue(Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" }));
    await expect(send()).rejects.toThrow("İnternet bağlantınızı kontrol edin");
  });

  it.each([
    ["sunucu hatası", () => Promise.reject(Object.assign(new Error("503"), { response: { status: 503 } }))],
    ["hata sayfası", () => Promise.resolve({ data: "<html>Bakım</html>" })],
  ])("%s bağlantı hatası sayılır", async (_ad, answer) => {
    post.mockImplementation(answer);
    await expect(send()).rejects.toBeInstanceOf(GibConnectionError);
  });
});
