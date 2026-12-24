import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";

import { mergeEdits } from "../utils/mergeEdits";

/**
 * Ayar ekranında düzenlenen kopya. Ekrana her dönüşte ve kaydederken kayıtlı
 * hale yeniden bakılır; ☰ ile başka ekrandan (ör. yedekten) gelen bilgiyi açık
 * kalmış ekrandaki eski değerler ezmez.
 *
 * `read` her çizimde aynı işlev olmalı (modül düzeyinde ya da useCallback).
 */
export function useEditedCopy<T extends object>(initial: T, read: () => Promise<T>) {
  const opened = useRef(initial);
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      read().then(
        (saved) => {
          if (!active) return;
          const before = opened.current;
          opened.current = saved;
          setValue((edited) => mergeEdits(before, edited, saved));
          setReady(true);
        },
        (err) => active && Alert.alert("Bilgiler okunamadı", String(err?.message ?? err))
      );
      return () => {
        active = false;
      };
    }, [read])
  );

  /** Kaydedilecek son hal. */
  const toSave = async () => mergeEdits(opened.current, value, await read());

  return { value, setValue, ready, toSave };
}
