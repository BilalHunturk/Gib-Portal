import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Klavyenin ekranın altından kapladığı yükseklik (kapalıyken 0).
 *
 * Android'de uygulama edge-to-edge çizildiği için pencere klavyeyle küçülmez;
 * KeyboardAvoidingView de Modal içinde zıplıyor, ekranda ise kapalıydı. Bu
 * yüzden yükseklik doğrudan ölçülüp alt boşluk olarak verilir. RN'in Android'de
 * bildirdiği yükseklik nav bar'ı içermez; klavye nav bar'ın üstünde durduğu
 * için ikisi toplanır. iOS'ta bildirilen yükseklik zaten tamamıdır.
 */
export function useKeyboardInset(): number {
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (height <= 0) {
    return 0;
  }
  return Platform.OS === "android" ? height + insets.bottom : height;
}
