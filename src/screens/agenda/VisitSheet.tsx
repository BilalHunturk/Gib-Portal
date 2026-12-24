import React, { useState } from "react";
import { Alert, Linking, Text, View } from "react-native";

import type { AgendaFirm, Visit } from "../../modules/agenda/agenda.types";
import { longDayLabel } from "../../modules/agenda/calendar";
import { Button, Field, spacing } from "../../ui";
import { mapLink, telLink } from "../firms/firmLinks";
import { TimeField } from "../treatment/TimeField";
import { styles as common } from "../treatment/common";
import { BottomSheet } from "./BottomSheet";

type Patch = { saat: string; not: string };

type Props = {
  visit: Visit;
  firm: AgendaFirm | null;
  /** Değişen saat/not; değişiklik yoksa null. Pencere kapanırken çağrılır. */
  onClose: (patch: Patch | null) => void;
  onToggleDone: (patch: Patch) => void;
  onOpenForm: (visit: Visit) => void;
  onOpenFirm: (firmId: string) => void;
};

/** Karta dokununca: saat, not ve firmaya ait kısayollar. Kapanınca yazılanlar kaydedilir. */
export function VisitSheet({ visit, firm, onClose, onToggleDone, onOpenForm, onOpenFirm }: Props) {
  const [saat, setSaat] = useState(visit.saat);
  const [not, setNot] = useState(visit.not);
  const patch = { saat, not: not.trim() };
  const changed = patch.saat !== visit.saat || patch.not !== visit.not;
  const close = () => onClose(changed ? patch : null);

  function open(url: string, failure: string) {
    close();
    Linking.openURL(url).catch(() => Alert.alert(failure));
  }

  return (
    <BottomSheet title={visit.ad} onClose={close}>
      <Text style={common.muted}>{[longDayLabel(visit.tarih), firm?.adres].filter(Boolean).join("\n")}</Text>
      <Button
        title="İlaçlama formu (Ek-1)"
        onPress={() => {
          close();
          onOpenForm(visit);
        }}
      />
      {firm ? (
        <View style={common.row}>
          {firm.telefon ? <Button title="Ara" variant="secondary" size="sm" onPress={() => open(telLink(firm.telefon), "Arama açılamadı")} flex /> : null}
          {firm.adres ? <Button title="Harita" variant="secondary" size="sm" onPress={() => open(mapLink(firm.adres), "Harita açılamadı")} flex /> : null}
          <Button
            title="Firma"
            variant="secondary"
            size="sm"
            onPress={() => {
              close();
              onOpenFirm(firm.id);
            }}
            flex
          />
        </View>
      ) : null}
      <View style={[common.row, { alignItems: "flex-end" }]}>
        <TimeField label="Saat (zorunlu değil)" value={saat} onChange={setSaat} />
        {saat ? <Button title="Saati kaldır" variant="ghost" size="sm" onPress={() => setSaat("")} style={{ marginBottom: spacing.xs }} /> : null}
      </View>
      <Field label="Not" value={not} onChangeText={setNot} multiline />
      <View style={common.row}>
        <Button
          title={visit.durum === "yapildi" ? "Yapılmadı yap" : "Yapıldı"}
          variant="successOutline"
          onPress={() => onToggleDone(patch)}
          flex
        />
        <Button title="Tamam" onPress={close} flex />
      </View>
    </BottomSheet>
  );
}
