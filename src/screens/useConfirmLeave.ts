import { useNavigation, usePreventRemove } from "@react-navigation/native";
import { useRef } from "react";
import { Alert } from "react-native";

/**
 * Kaydedilmemiş bilgi varken ekrandan çıkmayı sorar (ekrandaki ok ve telefonun
 * geri tuşu). Dönen işlev, kaydettikten sonra sormadan çıkmaya izin verir.
 */
export function useConfirmLeave(unsaved: boolean, message: string): () => void {
  const navigation = useNavigation();
  const allowed = useRef(false);

  usePreventRemove(unsaved, ({ data }) => {
    if (allowed.current) {
      navigation.dispatch(data.action);
      return;
    }
    Alert.alert("Kaydetmeden çıkılsın mı?", message, [
      { text: "Burada kal", style: "cancel" },
      { text: "Çık", style: "destructive", onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  return () => {
    allowed.current = true;
  };
}
