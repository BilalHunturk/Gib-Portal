import { useEffect, useState } from "react";

/** `active` bu süreden uzun sürerse true olur; kullanıcıya "yavaş" demek için. */
export function useSlowNotice(active: boolean, afterMs = 8000): boolean {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setSlow(true), afterMs);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [active, afterMs]);

  return active && slow;
}
