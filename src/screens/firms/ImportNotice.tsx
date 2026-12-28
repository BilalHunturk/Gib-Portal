import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, colors, radius, spacing, touchTarget } from "../../ui";

export type Notice = { text: string; danger?: boolean; action?: { title: string; onPress: () => void } };

type Props = { notice: Notice; onClose: () => void };

const SHOW_MS = 8000;

/** Yukarıdan inip kendiliğinden kapanan bildirim. Listede yer kaplamaz; aynı iş başlıktaki düğmeden de yapılır. */
export function ImportNotice({ notice, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const slide = (toValue: number) => Animated.timing(progress, { toValue, duration: 200, useNativeDriver: true });
    slide(1).start();
    const timer = setTimeout(() => slide(0).start(({ finished }) => finished && close.current()), SHOW_MS);
    return () => clearTimeout(timer);
  }, [notice, progress]);

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.box,
        { top: insets.top + spacing.xs },
        { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-80, 0] }) }] },
      ]}
    >
      <Text style={[styles.text, notice.danger && { color: colors.danger }]}>{notice.text}</Text>
      <View style={styles.actions}>
        {notice.action ? (
          <Button
            title={notice.action.title}
            size="sm"
            onPress={() => {
              onClose();
              notice.action?.onPress();
            }}
          />
        ) : null}
        <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Bildirimi kapat">
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    elevation: 8,
  },
  text: { flex: 1, fontSize: 14, color: colors.text },
  actions: { flexDirection: "row", alignItems: "center" },
  close: { width: touchTarget, height: touchTarget, alignItems: "center", justifyContent: "center" },
  closeText: { fontSize: 16, color: colors.textMuted },
});
