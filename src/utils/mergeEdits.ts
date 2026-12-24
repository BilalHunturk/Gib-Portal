/**
 * Açık bir düzenleme ekranındaki değerleri, bu arada başka yerden kaydedilmiş
 * (ör. yedekten gelmiş) halle birleştirir: kullanıcının değiştirdiği alan kalır,
 * dokunmadığı alan yeni kaydı alır.
 */
export function mergeEdits<T extends object>(opened: T, edited: T, saved: T): T {
  const out = { ...saved };
  for (const key of Object.keys(edited) as (keyof T)[]) {
    if (JSON.stringify(edited[key]) !== JSON.stringify(opened[key])) out[key] = edited[key];
  }
  return out;
}
