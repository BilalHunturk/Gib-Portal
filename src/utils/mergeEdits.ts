const differs = (a: unknown, b: unknown) => a !== b && JSON.stringify(a) !== JSON.stringify(b);

/** Kullanıcı ekranda açılan değerlerden herhangi birini değiştirdi mi? */
export function isChanged<T extends object>(opened: T, edited: T): boolean {
  return (Object.keys(edited) as (keyof T)[]).some((key) => differs(edited[key], opened[key]));
}

/**
 * Açık bir düzenleme ekranındaki değerleri, bu arada başka yerden kaydedilmiş
 * (ör. yedekten gelmiş) halle birleştirir: kullanıcının değiştirdiği alan kalır,
 * dokunmadığı alan yeni kaydı alır.
 */
export function mergeEdits<T extends object>(opened: T, edited: T, saved: T): T {
  const out = { ...saved };
  for (const key of Object.keys(edited) as (keyof T)[]) {
    if (differs(edited[key], opened[key])) out[key] = edited[key];
  }
  return out;
}
