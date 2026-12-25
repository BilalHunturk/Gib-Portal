import * as FileSystem from "expo-file-system/legacy";

/** Google Drive REST v3 — yalnızca yedeklemenin ihtiyaç duyduğu çağrılar. */

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const FOLDER_MIME = "application/vnd.google-apps.folder";

export class DriveError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export type TokenProvider = {
  get: () => Promise<string>;
  invalidate: (token: string) => Promise<void>;
};

export type DriveFile = { id: string; name: string; modifiedTime?: string };

export type DriveApi = {
  findFolder: (name: string, parentId: string) => Promise<string | null>;
  createFolder: (name: string, parentId: string) => Promise<string>;
  createFile: (name: string, parentId: string, mimeType: string) => Promise<string>;
  uploadText: (fileId: string, text: string, mimeType: string) => Promise<void>;
  uploadLocalFile: (fileId: string, localUri: string, mimeType: string) => Promise<void>;
  listChildren: (parentId: string) => Promise<DriveFile[]>;
  downloadText: (fileId: string) => Promise<string>;
  downloadToFile: (fileId: string, localUri: string) => Promise<void>;
};

const NETWORK_ERROR =
  /UnknownHost|resolve host|Network request failed|NETWORK_?ERROR|SocketException|SocketTimeout|ConnectException|SSL\w*Exception|timed? ?out|connection (abort|reset|closed)|Failed to connect/i;

/** Bağlantı kopukluğunun teknik metni kullanıcıya gösterilmez; başka hatalarda null. */
export function networkErrorMessage(err: unknown): string | null {
  const text = err instanceof Error ? err.message : String(err);
  return NETWORK_ERROR.test(text) ? "İnternete bağlanılamadı. Bağlantınızı kontrol edip yeniden deneyin." : null;
}

/** Drive sorgusu içindeki tek tırnaklı metin. */
export function quoteDriveString(value: string): string {
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

function statusMessage(status: number, body: string): string {
  let detail = "";
  try {
    detail = JSON.parse(body)?.error?.message ?? "";
  } catch {
    detail = body.slice(0, 200);
  }
  if (status === 403 && /storage quota|quota/i.test(detail)) return "Google Drive depolama alanı dolu.";
  if (status === 403) return `Drive erişimi reddedildi${detail ? `: ${detail}` : ""}`;
  return `Drive hatası (${status})${detail ? `: ${detail}` : ""}`;
}

export function createDriveApi(tokens: TokenProvider): DriveApi {
  async function call<T extends { status: number }>(
    send: (auth: Record<string, string>) => Promise<T>,
    bodyOf: (res: T) => Promise<string> | string
  ): Promise<T> {
    try {
      return await callWithToken(send, bodyOf);
    } catch (err) {
      const offline = err instanceof DriveError ? null : networkErrorMessage(err);
      if (offline) throw new DriveError(offline, 0);
      throw err;
    }
  }

  /** 401'de anahtarı yenileyip bir kez daha dener. */
  async function callWithToken<T extends { status: number }>(
    send: (auth: Record<string, string>) => Promise<T>,
    bodyOf: (res: T) => Promise<string> | string
  ): Promise<T> {
    let token = await tokens.get();
    let res = await send({ Authorization: `Bearer ${token}` });
    if (res.status === 401) {
      await tokens.invalidate(token);
      token = await tokens.get();
      res = await send({ Authorization: `Bearer ${token}` });
    }
    if (res.status < 200 || res.status >= 300) {
      throw new DriveError(statusMessage(res.status, await bodyOf(res)), res.status);
    }
    return res;
  }

  const fetchCall = (url: string, init: RequestInit = {}) =>
    call(
      (auth) => fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), ...auth } }),
      (res) => res.text()
    );

  async function createItem(name: string, parentId: string, mimeType: string): Promise<string> {
    const res = await fetchCall(`${API}/files?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({ name, mimeType, parents: [parentId] }),
    });
    const json = await res.json();
    if (!json?.id) throw new DriveError("Drive dosya kimliği dönmedi.", 500);
    return json.id as string;
  }

  return {
    async findFolder(name, parentId) {
      const q = [
        `name = ${quoteDriveString(name)}`,
        `mimeType = '${FOLDER_MIME}'`,
        `${quoteDriveString(parentId)} in parents`,
        "trashed = false",
      ].join(" and ");
      const res = await fetchCall(`${API}/files?q=${encodeURIComponent(q)}&fields=files(id)&spaces=drive&pageSize=10`);
      const json = await res.json();
      return (json?.files?.[0]?.id as string | undefined) ?? null;
    },

    createFolder: (name, parentId) => createItem(name, parentId, FOLDER_MIME),
    createFile: (name, parentId, mimeType) => createItem(name, parentId, mimeType),

    async uploadText(fileId, text, mimeType) {
      await fetchCall(`${UPLOAD}/files/${encodeURIComponent(fileId)}?uploadType=media`, {
        method: "PATCH",
        headers: { "Content-Type": `${mimeType}; charset=UTF-8` },
        body: text,
      });
    },

    async uploadLocalFile(fileId, localUri, mimeType) {
      await call(
        (auth) =>
          FileSystem.uploadAsync(`${UPLOAD}/files/${encodeURIComponent(fileId)}?uploadType=media`, localUri, {
            httpMethod: "PATCH",
            uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
            headers: { "Content-Type": mimeType, ...auth },
          }),
        (res) => res.body ?? ""
      );
    },

    async listChildren(parentId) {
      const files: DriveFile[] = [];
      let pageToken = "";
      do {
        const q = `${quoteDriveString(parentId)} in parents and trashed = false`;
        const url =
          `${API}/files?q=${encodeURIComponent(q)}&fields=nextPageToken,files(id,name,modifiedTime)` +
          `&spaces=drive&pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
        const json = await (await fetchCall(url)).json();
        files.push(...((json?.files ?? []) as DriveFile[]));
        pageToken = json?.nextPageToken ?? "";
      } while (pageToken);
      return files;
    },

    async downloadText(fileId) {
      const res = await fetchCall(`${API}/files/${encodeURIComponent(fileId)}?alt=media`);
      return res.text();
    },

    async downloadToFile(fileId, localUri) {
      await call(
        (auth) => FileSystem.downloadAsync(`${API}/files/${encodeURIComponent(fileId)}?alt=media`, localUri, { headers: auth }),
        () => ""
      );
    },
  };
}
