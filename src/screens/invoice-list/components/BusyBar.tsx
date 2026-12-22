import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { colors, useSlowNotice } from "../../../ui";
import { styles } from "../styles";

type BusyBarProps = {
  text: string;
  /** Verilmezse vazgeçilemeyen bir iştir. */
  onCancel?: () => void;
};

/** Süren iş ve vazgeçme düğmesi; GİB geç cevap verince bunu da söyler. */
export function BusyBar({ text, onCancel }: BusyBarProps) {
  const slow = useSlowNotice(true);

  return (
    <View style={styles.busyBar} accessibilityLiveRegion="polite">
      <ActivityIndicator size="small" color={colors.primary} />
      <View style={styles.busyTextWrap}>
        <Text style={styles.busyText}>{text}</Text>
        {slow ? <Text style={styles.busySlow}>GİB yavaş cevap veriyor, bekleniyor.</Text> : null}
      </View>
      {onCancel ? (
        <Pressable onPress={onCancel} hitSlop={12} accessibilityRole="button">
          <Text style={styles.busyCancel}>Vazgeç</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
