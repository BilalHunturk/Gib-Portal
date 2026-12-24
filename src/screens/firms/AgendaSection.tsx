import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useState } from "react";
import { Alert, Switch, Text, View } from "react-native";

import type { AgendaFirm, FirmPrefs, Visit } from "../../modules/agenda/agenda.types";
import { prefsOf } from "../../modules/agenda/agendaActions";
import { commit, loadAgenda } from "../../modules/agenda/agendaDb";
import { longDayLabel } from "../../modules/agenda/calendar";
import { formatTrDate } from "../../modules/treatment/formHtml";
import { Button, colors } from "../../ui";
import { Section, styles } from "../treatment/common";

const SHOWN = 6;

/** Firmanın ajandadaki yeri: aylık mı, bekliyor mu, ne zaman gidildi. */
export function AgendaSection({ firmId }: { firmId: string }) {
  const [data, setData] = useState<{ firm: AgendaFirm; visits: Visit[] } | null>(null);

  const load = useCallback(async () => {
    const { firms, visits } = await loadAgenda();
    const firm = firms.find((f) => f.id === firmId);
    const own = visits.filter((v) => v.firmId === firmId).sort((a, b) => (a.tarih < b.tarih ? 1 : -1));
    setData(firm ? { firm, visits: own } : null);
  }, [firmId]);

  const failed = (err: any) => Alert.alert("Ajanda okunamadı", String(err?.message ?? err));
  useFocusEffect(
    useCallback(() => {
      load().catch(failed);
    }, [load])
  );

  if (!data) return null;
  const { firm, visits } = data;

  function save(patch: Partial<FirmPrefs>) {
    commit({ prefs: [prefsOf(firm, patch, new Date().toISOString())] })
      .then(load)
      .catch(failed);
  }

  return (
    <Section title="Ajanda">
      <View style={[styles.row, { justifyContent: "space-between" }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: "700" }}>Her ay gidilir</Text>
          <Text style={styles.muted}>Ay hazırlanırken bu firma da yazılır.</Text>
        </View>
        <Switch
          value={firm.aylik}
          onValueChange={(aylik) => save({ aylik })}
          trackColor={{ true: colors.primary, false: colors.borderStrong }}
          thumbColor={colors.surface}
          accessibilityLabel="Her ay gidilir"
        />
      </View>
      <Text style={styles.muted}>{firm.sonGidis ? `Son gidiş: ${formatTrDate(firm.sonGidis)}` : "Henüz gidilmedi."}</Text>
      {visits.slice(0, SHOWN).map((v) => (
        <View key={v.id} style={[styles.row, { justifyContent: "space-between" }]}>
          <Text style={{ color: colors.text }}>{`${longDayLabel(v.tarih)}${v.saat ? ` ${v.saat}` : ""}`}</Text>
          <Text style={styles.muted}>{v.durum === "yapildi" ? "✓ yapıldı" : v.taslak ? "taslak" : "planlandı"}</Text>
        </View>
      ))}
      <Button
        title={firm.bekliyor ? "Bekleyenlerden çıkar" : "Bekleyenlere ekle"}
        variant="secondary"
        size="sm"
        onPress={() => save({ bekliyor: firm.bekliyor ? null : new Date().toISOString() })}
      />
    </Section>
  );
}
