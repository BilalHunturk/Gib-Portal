let tail: Promise<unknown> = Promise.resolve();

/**
 * Birkaç adımlı yazmaları sıraya koyar. withExclusiveTransactionAsync ayrı bir
 * bağlantı açar; o sürerken başka yazmalar beklemez, "database is locked" ile
 * düşer. Uzun süren aktarım bu yüzden ana bağlantıda, bu sırayla yazar.
 * İç içe çağrılmaz (kendini bekler).
 */
export function inWriteQueue<T>(task: () => Promise<T>): Promise<T> {
  const result = tail.then(task);
  tail = result.catch(() => undefined);
  return result;
}
