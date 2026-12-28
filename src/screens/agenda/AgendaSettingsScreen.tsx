import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getOffDays, prepareMonth, saveOffDays } from "../../modules/agenda/agendaDb";
import { WEEKDAYS, addMonths, monthAccusative, monthName, monthOf, toDay } from "../../modules/agenda/calendar";
import { Button, spacing } from "../../ui";
import { Chip, ScreenHeader, Section, styles } from "../treatment/common";

const failed = (err: any) => Alert.alert("Olmadı", String(err?.message ?? err));

/** Kapalı günler ve gelecek ayı istenen günde hazırlama. */
export function AgendaSettingsScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [offDays, setOffDays] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const month = addMonths(monthOf(toDay(new Date())), 1);

  useFocusEffect(
    useCallback(() => {
      getOffDays().then(setOffDays).catch(failed);
    }, [])
  );

  function toggle(day: number) {
    const next = offDays.includes(day) ? offDays.filter((d) => d !== day) : [...offDays, day].sort();
    setOffDays(next);
    saveOffDays(next).catch(failed);
  }

  async function prepare() {
    setBusy(true);
    try {
      const { count, undo } = await prepareMonth(month);
      if (!count) Alert.alert("Eklenecek ziyaret yok", `${monthName(month)} ayında sırası gelen ve günü yazılmamış firma yok.`);
      else {
        Alert.alert(`${monthName(month)} hazır`, `${count} ziyaret taslak olarak yazıldı. Ajandada ${monthName(month)} ayına geçip bakın, sonra onaylayın.`, [
          { text: "Geri al", onPress: () => void undo().catch(failed) },
          { text: "Tamam" },
        ]);
      }
    } catch (err) {
      failed(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.md }]}>
      <ScreenHeader title="Ajanda ayarları" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <Section title="Kapalı günler">
          <Text style={styles.muted}>“Yarına” ve “Ayı hazırla” bu günlere yazmaz.</Text>
          <View style={styles.chipWrap}>
            {WEEKDAYS.map((name, i) => (
              <Chip key={name} label={name} selected={offDays.includes(i)} onPress={() => toggle(i)} />
            ))}
          </View>
        </Section>
        <Section title="Gelecek ay">
          <Text style={styles.muted}>
            Düzenli gidilen firmalar, seçtiğiniz ziyaret sıklığına göre gelecek aya taslak yazılır. Ayın son haftasında bu düğme ajandada da çıkar.
          </Text>
          <Button title={`${monthAccusative(month)} hazırla`} onPress={prepare} loading={busy} />
        </Section>
      </ScrollView>
    </View>
  );
}
