import React, { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput } from "react-native";

import type { AgendaFirm } from "../../modules/agenda/agenda.types";
import { fold } from "../../modules/firms/firmRules";
import { formatTrDate } from "../../modules/treatment/formHtml";
import { Button, colors, spacing, touchTarget } from "../../ui";
import { styles as common } from "../treatment/common";
import { BottomSheet } from "./BottomSheet";

type Props = {
  title: string;
  /** Önce bekleyenler, sonra en son çalışılanlar. */
  firms: AgendaFirm[];
  onPick: (target: AgendaFirm | string) => void;
  /** Yazılan adı Firmalar'a da ekler. */
  onAddFirm: (ad: string) => void;
  onClose: () => void;
};

/** "+ Firma ekle": listeden seç ya da adı yaz. */
export function NewVisitSheet({ title, firms, onPick, onAddFirm, onClose }: Props) {
  const [text, setText] = useState("");
  const query = fold(text);
  const shown = useMemo(() => {
    const words = query.split(" ").filter(Boolean);
    return firms.filter((f) => words.every((w) => fold(`${f.ad} ${f.adres}`).includes(w))).slice(0, 30);
  }, [firms, query]);
  const ad = text.replace(/\s+/g, " ").trim();
  const exact = firms.some((f) => fold(f.ad) === query);

  return (
    <BottomSheet title={title} onClose={onClose}>
      <TextInput
        style={common.input}
        value={text}
        onChangeText={setText}
        placeholder="Firma adı yazın"
        placeholderTextColor={colors.textSubtle}
        autoFocus
        autoCorrect={false}
      />
      <FlatList
        style={{ maxHeight: 230, flexGrow: 0 }}
        data={shown}
        keyExtractor={(f) => f.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.primarySoft }]}
            onPress={() => onPick(item)}
            accessibilityRole="button"
          >
            <Text style={styles.name} numberOfLines={1}>
              {item.ad}
            </Text>
            {item.adres || item.sonGidis ? (
              <Text style={common.muted} numberOfLines={1}>
                {[item.sonGidis ? `son gidiş ${formatTrDate(item.sonGidis)}` : "", item.adres].filter(Boolean).join(" · ")}
              </Text>
            ) : null}
          </Pressable>
        )}
      />
      {ad && !exact ? (
        <>
          <Button title={`"${ad}" firmasını ekle ve yaz`} onPress={() => onAddFirm(ad)} />
          <Button title="Yalnız ajandaya yaz" variant="ghost" size="sm" onPress={() => onPick(ad)} />
        </>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: touchTarget, justifyContent: "center", paddingVertical: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.border },
  name: { fontSize: 16, fontWeight: "700", color: colors.text },
});
