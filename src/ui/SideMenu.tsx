import React, { useEffect, useRef, useState } from "react";
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, radius, spacing, touchTarget } from "./theme";

export type SideMenuItem = {
  label: string;
  onPress: () => void;
  /** Zaten açık olan ekran; dokununca yalnızca menü kapanır. */
  current?: boolean;
  disabled?: boolean;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Çizgiyle ayrılan gruplar. */
  groups: SideMenuItem[][];
  /** Menünün en altında, diğerlerinden ayrı duran satır (ör. Çıkış). */
  footer?: SideMenuItem;
};

const PANEL_WIDTH = 288;
const DURATION = 180;

/** ☰ sağ üstte olduğu için sağdan açılan menü. Boş yere dokununca veya geri tuşuyla kapanır. */
export function SideMenu({ visible, onClose, groups, footer }: Props) {
  const insets = useSafeAreaInsets();
  const progress = useRef(new Animated.Value(0)).current;
  // Kapanış animasyonu bitene kadar ekranda kalır.
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) setMounted(true);
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: DURATION,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => animation.stop();
  }, [visible, progress]);

  if (!mounted) return null;

  function renderItem(item: SideMenuItem) {
    return (
      <Pressable
        key={item.label}
        onPress={() => {
          onClose();
          if (!item.current) item.onPress();
        }}
        disabled={item.disabled}
        accessibilityRole="menuitem"
        accessibilityState={{ selected: item.current, disabled: item.disabled }}
        style={({ pressed }) => [
          styles.item,
          (pressed || item.current) && styles.itemActive,
          item.disabled && styles.itemDisabled,
        ]}
      >
        <Text style={[styles.itemText, item.current && styles.itemTextCurrent]}>{item.label}</Text>
      </Pressable>
    );
  }

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[styles.backdrop, { opacity: progress }]}>
        <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Menüyü kapat" />
      </Animated.View>
      <Animated.View
        style={[
          styles.panel,
          { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.md },
          {
            transform: [
              { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [PANEL_WIDTH, 0] }) },
            ],
          },
        ]}
      >
        <ScrollView style={styles.fill}>
          {groups.map((group, index) => (
            <View key={index} style={index > 0 && styles.divided}>
              {group.map(renderItem)}
            </View>
          ))}
        </ScrollView>
        {footer ? <View style={styles.divided}>{renderItem(footer)}</View> : null}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(20, 26, 33, 0.45)",
  },
  panel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    width: PANEL_WIDTH,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
  },
  divided: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  item: {
    minHeight: touchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  itemActive: { backgroundColor: colors.primarySoft },
  itemDisabled: { opacity: 0.5 },
  itemText: { fontSize: 16, fontWeight: "600", color: colors.text },
  itemTextCurrent: { color: colors.primary, fontWeight: "800" },
});
