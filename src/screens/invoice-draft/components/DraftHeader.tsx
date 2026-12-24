import React from "react";
import { Pressable, Text, View } from "react-native";

import { MenuButton } from "../../../navigation/MenuButton";
import { EnvBadge } from "../../../ui";
import { styles } from "../styles";

type Props = {
  loading: boolean;
  onBack: () => void;
  /** Düzenlenen taslağın numarası ve tarihi; yeni faturada boş. */
  editing?: string;
};

export function DraftHeader({ loading, onBack, editing }: Props) {
  return (
    <View style={styles.topHeader}>
      <Pressable
        style={styles.headerBackButton}
        onPress={onBack}
        disabled={loading}
      >
        <Text style={styles.headerBackText}>‹</Text>
      </Pressable>

      <View style={styles.headerTitleBlock}>
        <Text style={styles.title}>{editing ? "Faturayı Düzenle" : "Fatura Yaz"}</Text>
        <Text style={styles.subtitle}>
          {editing ?? "Taslak oluşturun, ardından SMS ile onaylayın."}
        </Text>
      </View>

      <EnvBadge />
      <MenuButton disabled={loading} />
    </View>
  );
}
