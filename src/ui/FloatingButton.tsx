import React from "react";
import { StyleSheet } from "react-native";

import { Button } from "./Button";
import { spacing } from "./theme";

export const FLOATING_BUTTON_HEIGHT = 52;

type Props = { title: string; onPress: () => void; accessibilityLabel?: string };

/** Sağ altta, alt menünün üstünde duran ekleme düğmesi; liste kaysa da yerinde kalır. */
export function FloatingButton(props: Props) {
  return <Button {...props} style={styles.button} />;
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    right: spacing.lg,
    bottom: spacing.lg,
    minHeight: FLOATING_BUTTON_HEIGHT,
    borderRadius: FLOATING_BUTTON_HEIGHT / 2,
    paddingHorizontal: spacing.xl,
    elevation: 5,
  },
});
