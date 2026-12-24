import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { radius, spacing, touchTarget } from "../../ui";

/** Az önceki işlemi birkaç saniye geri almayı sunar; geri alma yoksa yalnız bilgi verir. */
export function UndoBar({ message, onUndo }: { message: string; onUndo?: () => void }) {
  return (
    <View style={styles.bar} accessibilityLiveRegion="polite">
      <Text style={styles.message} numberOfLines={2}>
        {message}
      </Text>
      {onUndo ? (
        <Pressable style={styles.button} onPress={onUndo} accessibilityRole="button">
          <Text style={styles.buttonText}>Geri al</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", minHeight: touchTarget + 4, paddingLeft: spacing.lg, borderRadius: radius.md, backgroundColor: "#2b3038", elevation: 6 },
  message: { flex: 1, color: "#ffffff", fontSize: 15 },
  button: { minHeight: touchTarget + 4, justifyContent: "center", paddingHorizontal: spacing.lg },
  buttonText: { color: "#8ab8ff", fontSize: 15, fontWeight: "800" },
});
