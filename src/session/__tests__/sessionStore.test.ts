import { createSessionStore } from "../sessionStore";

const saved = { username: "u", password: "p" };
function setup(over: Partial<Parameters<typeof createSessionStore>[0]> = {}) {
  const gib = { login: jest.fn(async () => undefined), logout: jest.fn(async () => undefined), startDemo: jest.fn() };
  const beforeLogout = jest.fn(async () => undefined);
  const store = createSessionStore({ gib, readCredentials: async () => saved, beforeLogout, ...over });
  return { gib, beforeLogout, store };
}

it("kayıtlı bilgi yoksa sessizce girişsiz açılır", async () => {
  const { store, gib } = setup({ readCredentials: async () => null });
  await store.autoLogin();
  expect(store.getState()).toEqual({ status: "out", error: "", demo: false });
  expect(gib.login).not.toHaveBeenCalled();
});

it("otomatik giriş olmazsa nedeni saklanır", async () => {
  const gib = { login: async () => { throw new Error("GİB yok"); }, logout: async () => undefined, startDemo: () => undefined };
  const { store } = setup({ gib });
  await store.autoLogin();
  expect(store.getState()).toEqual({ status: "out", error: "GİB yok", demo: false });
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
  const gib = { login: async () => undefined, logout: () => new Promise<void>((r) => { finish = r; }), startDemo: () => undefined };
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
  const gib = { login: async () => undefined, logout: async () => { throw new Error("ağ"); }, startDemo: () => undefined };
  const { store } = setup({ gib });
  await store.autoLogin();
  await expect(store.logout()).rejects.toThrow("ağ");
  expect(store.getState().status).toBe("out");
});

it("deneme yalnız oturum yokken başlar ve hesabın saklı listesini silmeden kapanır", async () => {
  const { store, gib, beforeLogout } = setup({ readCredentials: async () => null });
  store.startDemo(); // açılış denetimi sürüyor
  expect(gib.startDemo).not.toHaveBeenCalled();
  await store.autoLogin();

  store.startDemo();
  expect(store.getState()).toEqual({ status: "in", error: "", demo: true });

  await store.logout();
  expect(store.getState()).toEqual({ status: "out", error: "", demo: false });
  expect(gib.logout).toHaveBeenCalledTimes(1);
  expect(beforeLogout).not.toHaveBeenCalled();
});

it("gerçek oturum açıkken ya da düşmüşken deneme başlamaz", async () => {
  const { store, gib } = setup();
  await store.autoLogin();
  store.startDemo();
  store.expire();
  store.startDemo();
  expect(store.getState()).toEqual({ status: "expired", error: "", demo: false });
  expect(gib.startDemo).not.toHaveBeenCalled();
});
