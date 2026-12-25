import { createSessionStore } from "../sessionStore";

const saved = { username: "u", password: "p" };
function setup(over: Partial<Parameters<typeof createSessionStore>[0]> = {}) {
  const gib = { login: jest.fn(async () => undefined), logout: jest.fn(async () => undefined) };
  const beforeLogout = jest.fn(async () => undefined);
  const store = createSessionStore({ gib, readCredentials: async () => saved, beforeLogout, ...over });
  return { gib, beforeLogout, store };
}

it("kayıtlı bilgi yoksa sessizce girişsiz açılır", async () => {
  const { store, gib } = setup({ readCredentials: async () => null });
  await store.autoLogin();
  expect(store.getState()).toEqual({ status: "out", error: "" });
  expect(gib.login).not.toHaveBeenCalled();
});

it("otomatik giriş olmazsa nedeni saklanır", async () => {
  const gib = { login: async () => { throw new Error("GİB yok"); }, logout: async () => undefined };
  const { store } = setup({ gib });
  await store.autoLogin();
  expect(store.getState()).toEqual({ status: "out", error: "GİB yok" });
});

it("oturum yalnız açıkken düşer", async () => {
  const { store } = setup();
  await store.autoLogin();
  expect(store.getState().status).toBe("in");
  store.expire();
  expect(store.getState().status).toBe("expired");
  store.loggedIn();
  expect(store.getState().status).toBe("in");
});

it("çıkış bitene kadar yeni giriş ekranı açılmaz", async () => {
  let finish = () => {};
  const gib = { login: async () => undefined, logout: () => new Promise<void>((r) => { finish = r; }) };
  const { store, beforeLogout } = setup({ gib });
  await store.autoLogin();
  const done = store.logout();
  await Promise.resolve();
  await Promise.resolve();
  expect(store.getState().status).toBe("leaving");
  store.expire();
  expect(store.getState().status).toBe("leaving");
  finish();
  await done;
  expect(store.getState().status).toBe("out");
  expect(beforeLogout).toHaveBeenCalledTimes(1);
});

it("çıkış hata verse de oturum kapanmış sayılır", async () => {
  const gib = { login: async () => undefined, logout: async () => { throw new Error("ağ"); } };
  const { store } = setup({ gib });
  await store.autoLogin();
  await expect(store.logout()).rejects.toThrow("ağ");
  expect(store.getState().status).toBe("out");
});
