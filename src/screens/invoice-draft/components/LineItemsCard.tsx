import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";

import { getGibTaxTypeLabel } from "../../../constants/gibTaxTypes";
import { getGibUnitLabel } from "../../../constants/gibUnits";
import {
  calculateLineTotal,
  formatMoney,
} from "../domain/invoiceDraftCalculations";
import type { InvoiceDraftFormController } from "../hooks/useInvoiceDraftForm";
import { styles } from "../styles";

type Props = {
  form: InvoiceDraftFormController;
  loading: boolean;
};

export function LineItemsCard({ form, loading }: Props) {
  const [expandedLines, setExpandedLines] = useState<string[]>(() =>
    form.lines.length > 0 ? [form.lines[0].id] : []
  );
  const previousLineCountRef = useRef(form.lines.length);

  useEffect(() => {
    const currentIds = form.lines.map((line) => line.id);
    setExpandedLines((currentExpanded) =>
      currentExpanded.filter((id) => currentIds.includes(id))
    );

    if (form.lines.length > previousLineCountRef.current) {
      const newLine = form.lines[form.lines.length - 1];
      if (newLine) {
        setExpandedLines((currentExpanded) => [...currentExpanded, newLine.id]);
      }
    }

    previousLineCountRef.current = form.lines.length;
  }, [form.lines]);

  function toggleLineExpanded(id: string) {
    setExpandedLines((currentExpanded) =>
      currentExpanded.includes(id)
        ? currentExpanded.filter((item) => item !== id)
        : [...currentExpanded, id]
    );
  }
  return (
    <View style={styles.card}>
      <View style={styles.cardHeaderRow}>
        <Text style={styles.cardTitle}>Mal / Hizmet Kalemleri</Text>

        <Pressable style={styles.addSmallButton} onPress={form.addLine} disabled={loading}>
          <Text style={styles.addSmallButtonText}>+ Kalem</Text>
        </Pressable>
      </View>

      {form.lines.map((line, index) => {
        const lineTotal = calculateLineTotal(line);
        const isExpanded = expandedLines.includes(line.id);
        const summaryLabel = `${line.malHizmet || "Kalem"} · ${line.miktar || "0"} adet · ${formatMoney(
          lineTotal.genelToplam
        )} TL`;

        return (
          <View key={line.id} style={styles.lineCard}>
            <View style={styles.lineHeaderRow}>
              <Pressable
                style={styles.lineHeader}
                onPress={() => toggleLineExpanded(line.id)}
                disabled={loading}
              >
                <Text style={styles.lineTitle}>{index + 1}. Kalem</Text>
                <Text style={styles.lineHeaderIcon}>
                  {isExpanded ? "▼" : "▶"}
                </Text>
              </Pressable>

              {form.lines.length > 1 ? (
                <Pressable
                  style={styles.removeButton}
                  onPress={() => form.removeLine(line.id)}
                  disabled={loading}
                >
                  <Text style={styles.removeButtonText}>Sil</Text>
                </Pressable>
              ) : null}
            </View>

            <Pressable
              style={styles.lineAccordionSummary}
              onPress={() => toggleLineExpanded(line.id)}
              disabled={loading}
            >
              <Text style={styles.lineAccordionSummaryText}>{summaryLabel}</Text>
            </Pressable>


            {isExpanded ? (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Mal / Hizmet"
                  value={line.malHizmet}
                  onChangeText={(value) => form.updateLine(line.id, "malHizmet", value)}
                />

                <View style={styles.lineInputRow}>
                  <TextInput
                    style={[styles.input, styles.lineInput]}
                    placeholder="Miktar"
                    value={line.miktar}
                    onChangeText={(value) => form.updateLine(line.id, "miktar", value)}
                    keyboardType={Platform.OS === "android" ? "numeric" : "decimal-pad"}
                  />

                  <Pressable
                    style={[styles.selectButton, styles.lineInput]}
                    onPress={() => form.setUnitPickerLineId(line.id)}
                    disabled={loading}
                  >
                    <Text style={styles.selectLabel}>Birim</Text>
                    <Text style={styles.selectValue}>{getGibUnitLabel(line.birim || "C62")}</Text>
                  </Pressable>
                </View>

                <View style={styles.lineAdjustment}>
                  <Text style={styles.selectLabel}>Satır düzeltmesi</Text>
                  <View style={styles.quickOptionRow}>
                    <Pressable
                      style={[
                        styles.quickOption,
                        line.iskontoArttm === "İskonto" && styles.quickOptionActive,
                      ]}
                      onPress={() => form.updateLine(line.id, "iskontoArttm", "İskonto")}
                      disabled={loading}
                    >
                      <Text
                        style={[
                          styles.quickOptionText,
                          line.iskontoArttm === "İskonto" && styles.quickOptionTextActive,
                        ]}
                      >
                        İskonto
                      </Text>
                    </Pressable>

                    <Pressable
                      style={[
                        styles.quickOption,
                        line.iskontoArttm === "Artırım" && styles.quickOptionActive,
                      ]}
                      onPress={() => form.updateLine(line.id, "iskontoArttm", "Artırım")}
                      disabled={loading}
                    >
                      <Text
                        style={[
                          styles.quickOptionText,
                          line.iskontoArttm === "Artırım" && styles.quickOptionTextActive,
                        ]}
                      >
                        Artırım
                      </Text>
                    </Pressable>
                  </View>

                  <TextInput
                    style={styles.input}
                    placeholder={`${line.iskontoArttm} oranı (%)`}
                    value={line.iskontoOrani}
                    onChangeText={(value) => form.updateLine(line.id, "iskontoOrani", value)}
                    keyboardType="decimal-pad"
                  />
                </View>

                <View style={styles.lineInputRow}>
                  <TextInput
                    style={[styles.input, styles.lineInput]}
                    placeholder="Birim Fiyat"
                    value={line.birimFiyat}
                    onChangeText={(value) => form.updateLine(line.id, "birimFiyat", value)}
                    keyboardType="decimal-pad"
                  />

                  <TextInput
                    style={[styles.input, styles.lineInput]}
                    placeholder="KDV %"
                    value={line.kdvOrani}
                    onChangeText={(value) => form.updateLine(line.id, "kdvOrani", value)}
                    keyboardType="decimal-pad"
                  />
                </View>

                <Pressable
                  style={styles.selectButton}
                  onPress={() => form.setTaxPickerLineId(line.id)}
                  disabled={loading}
                >
                  <Text style={styles.selectLabel}>Vergi Çeşidi</Text>
                  <Text style={styles.selectValue}>{getGibTaxTypeLabel(line.vergiCesidi)}</Text>
                </Pressable>

                <View style={styles.lineSummary}>
                  <Text style={styles.lineSummaryText}>
                    Ara Toplam: {formatMoney(lineTotal.araToplam)} TL
                  </Text>
                  {lineTotal.iskontoTutari > 0 ? (
                    <Text style={styles.lineSummaryText}>
                      {line.iskontoArttm}: {formatMoney(lineTotal.iskontoTutari)} TL
                    </Text>
                  ) : null}
                  <Text style={styles.lineSummaryText}>
                    Matrah: {formatMoney(lineTotal.matrah)} TL
                  </Text>
                  <Text style={styles.lineSummaryText}>
                    KDV: {formatMoney(lineTotal.kdvTutari)} TL
                  </Text>
                  <Text style={styles.lineSummaryTotal}>
                    Kalem Toplamı: {formatMoney(lineTotal.genelToplam)} TL
                  </Text>
                </View>
              </>
            ) : null}
          </View>
        );
      })}

      <Pressable style={styles.addLineButton} onPress={form.addLine} disabled={loading}>
        <Text style={styles.addLineButtonText}>+ Yeni Kalem Ekle</Text>
      </Pressable>
    </View>
  );
}
