jest.mock("expo-file-system/legacy", () => ({
  FileSystemUploadType: { BINARY_CONTENT: 0 },
  uploadAsync: jest.fn(),
  downloadAsync: jest.fn(),
}));

import { DriveError, createDriveApi, quoteDriveString } from "../driveApi";

function response(status: number, body: unknown) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return { status, ok: status >= 200 && status < 300, text: async () => text, json: async () => JSON.parse(text) };
}

describe("driveApi", () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    (global as any).fetch = fetchMock;
  });

  it("escapes quotes in Drive query strings", () => {
    expect(quoteDriveString("Ek-1 Formları")).toBe("'Ek-1 Formları'");
    expect(quoteDriveString("O'Neil")).toBe("'O\\'Neil'");
  });

  it("retries once with a fresh token after 401", async () => {
    const tokens = { get: jest.fn().mockResolvedValueOnce("old").mockResolvedValueOnce("new"), invalidate: jest.fn() };
    fetchMock.mockResolvedValueOnce(response(401, {})).mockResolvedValueOnce(response(200, { files: [{ id: "F" }] }));

    const id = await createDriveApi(tokens).findFolder("Ek-1 Formları", "root");

    expect(id).toBe("F");
    expect(tokens.invalidate).toHaveBeenCalledWith("old");
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer new");
    const url = decodeURIComponent(fetchMock.mock.calls[1][0]);
    expect(url).toContain("name = 'Ek-1 Formları'");
    expect(url).toContain("'root' in parents");
  });

  it("reports a full Drive as a readable error with its status", async () => {
    const tokens = { get: jest.fn().mockResolvedValue("t"), invalidate: jest.fn() };
    fetchMock.mockResolvedValue(response(403, { error: { message: "The user's Drive storage quota has been exceeded." } }));

    const err = await createDriveApi(tokens).uploadText("id", "{}", "application/json").catch((e) => e);

    expect(err).toBeInstanceOf(DriveError);
    expect(err.status).toBe(403);
    expect(err.message).toBe("Google Drive depolama alanı dolu.");
  });

  it("internet yokken teknik metin yerine anlaşılır bir mesaj verir", async () => {
    const tokens = { get: jest.fn().mockResolvedValue("t"), invalidate: jest.fn() };
    fetchMock.mockRejectedValue(
      new Error('fetch failed: java.net.UnknownHostException: Unable to resolve host "www.googleapis.com"')
    );

    const err = await createDriveApi(tokens).findFolder("x", "root").catch((e) => e);

    expect(err).toBeInstanceOf(DriveError);
    expect(err.message).toBe("İnternete bağlanılamadı. Bağlantınızı kontrol edip yeniden deneyin.");
  });

  it("bağlantıyla ilgisi olmayan hatayı değiştirmez", async () => {
    const tokens = { get: jest.fn().mockRejectedValue(new Error("Google hesabı bağlı değil.")), invalidate: jest.fn() };

    await expect(createDriveApi(tokens).findFolder("x", "root")).rejects.toThrow("Google hesabı bağlı değil.");
  });

  it("follows nextPageToken when listing a folder", async () => {
    const tokens = { get: jest.fn().mockResolvedValue("t"), invalidate: jest.fn() };
    fetchMock
      .mockResolvedValueOnce(response(200, { files: [{ id: "a", name: "form-a.json" }], nextPageToken: "P2" }))
      .mockResolvedValueOnce(response(200, { files: [{ id: "b", name: "form-b.json" }] }));

    const files = await createDriveApi(tokens).listChildren("DATA");

    expect(files.map((f) => f.id)).toEqual(["a", "b"]);
    expect(fetchMock.mock.calls[1][0]).toContain("pageToken=P2");
  });
});
