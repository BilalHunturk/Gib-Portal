import React, { ReactNode, forwardRef } from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";

import { colors, radius, spacing, touchTarget, typography } from "./theme";

type Props = TextInputProps & {
  /** Kalıcı etiket: kullanıcı yazarken alanın ne olduğu kaybolmaz. */
  label: string;
  error?: string;
  /** Hata yokken alanın altında gösterilen kısa açıklama. */
  hint?: string;
  /** Etiketin yanına eklenecek küçük metin, ör. "(zorunlu değil)". */
  optional?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  /** Girdinin sağına yerleşen öğe, ör. parola göster/gizle. */
  rightAccessory?: ReactNode;
};

export const Field = forwardRef<TextInput, Props>(function Field(
  { label, error, hint, optional, containerStyle, rightAccessory, style, multiline, ...inputProps },
  ref
) {
  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={styles.label}>
        {label}
        {optional ? <Text style={styles.optional}> (isteğe bağlı)</Text> : null}
      </Text>

      <View style={styles.inputRow}>
        <TextInput
          ref={ref}
          placeholderTextColor={colors.textSubtle}
          multiline={multiline}
          style={[
            styles.input,
            multiline && styles.multiline,
            error ? styles.inputError : null,
            rightAccessory ? styles.inputWithAccessory : null,
            style,
          ]}
          accessibilityLabel={label}
          {...inputProps}
        />
        {rightAccessory ? <View style={styles.accessory}>{rightAccessory}</View> : null}
      </View>

      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs + 2,
  },
  label: typography.label,
  optional: {
    ...typography.hint,
    fontWeight: "400",
  },
  inputRow: {
    justifyContent: "center",
  },
  inputWithAccessory: {
    paddingRight: 72,
  },
  accessory: {
    position: "absolute",
    right: spacing.sm,
  },
  input: {
    minHeight: touchTarget,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    fontSize: typography.body.fontSize,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  multiline: {
    minHeight: 84,
    textAlignVertical: "top",
  },
  inputError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  error: typography.error,
  hint: typography.hint,
});
