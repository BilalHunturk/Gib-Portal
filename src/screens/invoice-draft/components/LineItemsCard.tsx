import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";

import { getGibTaxTypeLabel } from "../../../constants/gibTaxTypes";
import { getGibUnitLabel } from "../../../constants/gibUnits";
import { Disclosure, Field, SegmentedControl } from "../../../ui";
import { parseTrNumber } from "../../../utils/money";
import {
  calculateLineTotal,
  formatMoney,
} from "../domain/invoiceDraftCalculations";
import { lineErrorKey } from "../domain/invoiceDraftValidation";
import type { InvoiceDraftFormController } from "../hooks/useInvoiceDraftForm";
import { styles } from "../styles";
import type { DraftLineForm } from "../types";
import { trLower } from "../../../utils/trText";

type Props = {
  form: InvoiceDraftFormController;
  loading: boolean;
};

const KDV_OPTIONS = ["0", "1", "10", "20"] as const;
const decimalKeyboard = Platform.OS === "android" ? "numeric" : "decimal-pad";

/** Yazılan tutarın nasıl okunduğunu göster ("1.250" -> 1.250,00 TL). */
function amountHint(value: string) {
  const parsed = parseTrNumber(value);
  return parsed !== null && parsed > 0 ? `${formatMoney(parsed)} TL` : undefined;
}

export function LineItemsCard({ form, loading }: Props) {
  const [expandedLines, setExpandedLines] = useState<string[]>(() =>
    form.lines.length > 0 ? [form.lines[0].id] : []
  );
  const [openDiscounts, setOpenDiscounts] = useState<string[]>([]);
  const [openTaxes, setOpenTaxes] = useState<string[]>([]);
  const previousLineCountRef = useRef(form.lines.length);
  const errors = form.fieldErrors;

  useEffect(() => {
    const currentIds = form.lines.map((line) => line.id);
    setExpandedLines((current) => current.filter((id) => currentIds.includes(id)));

    if (form.lines.length > previousLineCountRef.current) {
      const newLine = form.lines[form.lines.length - 1];
      if (newLine) {
        setExpandedLines((current) => [...current, newLine.id]);
      }
    }

    previousLineCountRef.current = form.lines.length;
  }, [form.lines]);

  function toggle(list: string[], setList: (next: string[]) => void, id: string) {
    setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  function lineError(line: DraftLineForm, field: keyof Omit<DraftLineForm, "id">) {
    return errors[lineErrorKey(line.id, field)];
  }

  return (
    <View style={styles.card}>
      <View style={styles.cardHeaderRow}>
        <Text style={styles.cardTitle}>Mal / Hizmet</Text>
        <Pressable style={styles.addSmallButton} onPress={form.addLine} disabled={loading}>
          <Text style={styles.addSmallButtonText}>+ Kalem</Text>
        </Pressable>
      </View>

      {form.lines.map((line, index) => {
        const lineTotal = calculateLineTotal(line);
        const isExpanded = expandedLines.includes(line.id);
        const hasError = Object.keys(errors).some((key) => key.startsWith(`line.${line.id}.`));
        const discountRate = parseTrNumber(line.iskontoOrani) ?? 0;
        const discountSummary =
          discountRate > 0 ? `%${line.iskontoOrani} ${trLower(line.iskontoArttm)}` : "Yok";
        const hasOtherTax = Boolean(line.vergiCesidi && line.vergiCesidi.trim());

        return (
          <View key={line.id} style={[styles.lineCard, hasError && styles.lineCardError]}>
            <View style={styles.lineHeaderRow}>
              <Pressable
                style={styles.lineHeader}
                onPress={() => toggle(expandedLines, setExpandedLines, line.id)}
                disabled={loading}
                accessibilityRole="button"
                accessibilityState={{ expanded: isExpanded }}
              >
                <Text style={styles.lineHeaderIcon}>{isExpanded ? "▾" : "▸"}</Text>
                <View style={styles.lineHeaderText}>
                  <Text style={styles.lineTitle} numberOfLines={1}>
                    {line.malHizmet.trim() || `${index + 1}. kalem`}
                  </Text>
                  <Text style={[styles.lineSubtitle, hasError && styles.errorText]}>
                    {hasError
                      ? "Eksik veya hatalı alan var"
                      : `${line.miktar || "0"} ${trLower(getGibUnitLabel(line.birim || "C62"))} · KDV %${line.kdvOrani || "0"}`}
                  </Text>
                </View>
                <Text style={styles.lineAmount}>{formatMoney(lineTotal.genelToplam)} TL</Text>
              </Pressable>

              {form.lines.length > 1 ? (
                <Pressable
                  style={styles.removeButton}
                  onPress={() => form.removeLine(line.id)}
                  disabled={loading}
                  hitSlop={8}
                >
                  <Text style={styles.removeButtonText}>Sil</Text>
                </Pressable>
              ) : null}
            </View>

            {isExpanded ? (
              <View style={styles.lineBody}>
                <Field
                  label="Mal / hizmet adı"
                  placeholder="Ör. Danışmanlık hizmeti"
                  value={line.malHizmet}
                  onChangeText={(value) => form.updateLine(line.id, "malHizmet", value)}
                  error={lineError(line, "malHizmet")}
                  editable={!loading}
                />

                <View style={styles.lineInputRow}>
                  <Field
                    label="Miktar"
                    value={line.miktar}
                    onChangeText={(value) => form.updateLine(line.id, "miktar", value)}
                    keyboardType={decimalKeyboard}
                    error={lineError(line, "miktar")}
                    containerStyle={styles.lineInput}
                    editable={!loading}
                  />

                  <View style={[styles.lineInput, styles.selectField]}>
                    <Text style={styles.selectFieldLabel}>Birim</Text>
                    <Pressable
                      style={styles.selectButton}
                      onPress={() => form.setUnitPickerLineId(line.id)}
                      disabled={loading}
                    >
                      <Text style={styles.selectValue}>{getGibUnitLabel(line.birim || "C62")}</Text>
                    </Pressable>
                  </View>
                </View>

                <Field
                  label="Birim fiyat (TL, KDV hariç)"
                  placeholder="0,00"
                  value={line.birimFiyat}
                  onChangeText={(value) => form.updateLine(line.id, "birimFiyat", value)}
                  keyboardType={decimalKeyboard}
                  error={lineError(line, "birimFiyat")}
                  hint={amountHint(line.birimFiyat)}
                  editable={!loading}
                />

                <View style={styles.selectField}>
                  <Text style={styles.selectFieldLabel}>KDV oranı</Text>
                  <SegmentedControl
                    compact
                    options={KDV_OPTIONS.map((rate) => ({ value: rate, label: `%${rate}` }))}
                    value={line.kdvOrani as (typeof KDV_OPTIONS)[number]}
                    onChange={(rate) => form.updateLine(line.id, "kdvOrani", rate)}
                    disabled={loading}
                  />
                  {lineError(line, "kdvOrani") ? (
                    <Text style={styles.errorText}>{lineError(line, "kdvOrani")}</Text>
                  ) : null}
                </View>

                <Disclosure
                  title="İskonto / artırım"
                  summary={discountSummary}
                  open={openDiscounts.includes(line.id)}
                  onToggle={() => toggle(openDiscounts, setOpenDiscounts, line.id)}
                  hasError={Boolean(lineError(line, "iskontoOrani"))}
                >
                  <SegmentedControl
                    compact
                    options={[
                      { value: "İskonto", label: "İskonto" },
                      { value: "Artırım", label: "Artırım" },
                    ]}
                    value={line.iskontoArttm}
                    onChange={(value) => form.updateLine(line.id, "iskontoArttm", value)}
                    disabled={loading}
                  />
                  <Field
                    label={`${line.iskontoArttm} oranı (%)`}
                    value={line.iskontoOrani}
                    onChangeText={(value) => form.updateLine(line.id, "iskontoOrani", value)}
                    keyboardType={decimalKeyboard}
                    error={lineError(line, "iskontoOrani")}
                    hint={
                      lineTotal.iskontoTutari > 0
                        ? `${line.iskontoArttm}: ${formatMoney(lineTotal.iskontoTutari)} TL`
                        : undefined
                    }
                    editable={!loading}
                  />
                </Disclosure>

                <Disclosure
                  title="Diğer vergi"
                  summary={hasOtherTax ? getGibTaxTypeLabel(line.vergiCesidi) : "Yok"}
                  open={openTaxes.includes(line.id)}
                  onToggle={() => toggle(openTaxes, setOpenTaxes, line.id)}
                >
                  <Pressable
                    style={styles.selectButton}
                    onPress={() => form.setTaxPickerLineId(line.id)}
                    disabled={loading}
                  >
                    <Text style={styles.selectLabel}>Vergi çeşidi</Text>
                    <Text style={styles.selectValue}>{getGibTaxTypeLabel(line.vergiCesidi)}</Text>
                  </Pressable>
                </Disclosure>

                <View style={styles.lineSummary}>
                  <View style={styles.summaryRow}>
                    <Text style={styles.lineSummaryText}>Matrah</Text>
                    <Text style={styles.lineSummaryText}>{formatMoney(lineTotal.matrah)} TL</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.lineSummaryText}>KDV</Text>
                    <Text style={styles.lineSummaryText}>{formatMoney(lineTotal.kdvTutari)} TL</Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.lineSummaryTotal}>Kalem toplamı</Text>
                    <Text style={styles.lineSummaryTotal}>{formatMoney(lineTotal.genelToplam)} TL</Text>
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        );
      })}

      <Pressable style={styles.addLineButton} onPress={form.addLine} disabled={loading}>
        <Text style={styles.addLineButtonText}>+ Yeni kalem ekle</Text>
      </Pressable>
    </View>
  );
}
