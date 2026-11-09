import dayjs from "dayjs";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";

import { ChunkProgress } from "../../../services/gib";
import { Button } from "../../../ui";
import { styles } from "../styles";

const MONTH_SHORTCUTS = [
  { label: "Bu ay", offset: 0 },
  { label: "Geçen ay", offset: -1 },
];

type DateRangeFilterProps = {
  startDate: Date;
  endDate: Date;
  loading: boolean;
  progress: ChunkProgress | null;
  onStartDateChange: (date: Date) => void;
  onEndDateChange: (date: Date) => void;
  onRefresh: () => void;
  onSelectMonth: (monthOffset: number) => void;
};

export function DateRangeFilter({
  startDate,
  endDate,
  loading,
  progress,
  onStartDateChange,
  onEndDateChange,
  onRefresh,
  onSelectMonth,
}: DateRangeFilterProps) {
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const buttonTitle =
    loading && progress && progress.total > 1
      ? `Listeleniyor (${progress.completed}/${progress.total} hafta)`
      : "Faturaları listele";

  return (
    <>
      <View style={styles.filterCard}>
        <View style={styles.chipRow}>
          {MONTH_SHORTCUTS.map((shortcut) => (
            <Pressable
              key={shortcut.offset}
              style={[styles.chip, loading && styles.disabledButton]}
              onPress={() => onSelectMonth(shortcut.offset)}
              disabled={loading}
              accessibilityRole="button"
            >
              <Text style={styles.chipText}>{shortcut.label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.dateRow}>
          <Pressable
            style={styles.dateButton}
            onPress={() => setShowStartPicker(true)}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Başlangıç tarihini seç"
          >
            <Text style={styles.dateLabel}>Başlangıç</Text>
            <Text style={styles.dateValue}>{dayjs(startDate).format("DD.MM.YYYY")}</Text>
          </Pressable>

          <Pressable
            style={styles.dateButton}
            onPress={() => setShowEndPicker(true)}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Bitiş tarihini seç"
          >
            <Text style={styles.dateLabel}>Bitiş</Text>
            <Text style={styles.dateValue}>{dayjs(endDate).format("DD.MM.YYYY")}</Text>
          </Pressable>
        </View>

        <Button
          title={buttonTitle}
          onPress={onRefresh}
          loading={loading && !(progress && progress.total > 1)}
          disabled={loading}
        />
      </View>

      {showStartPicker ? (
        <DateTimePicker
          value={startDate}
          mode="date"
          display="default"
          maximumDate={endDate}
          onChange={(_, selectedDate) => {
            setShowStartPicker(false);
            if (selectedDate) {
              onStartDateChange(selectedDate);
            }
          }}
        />
      ) : null}

      {showEndPicker ? (
        <DateTimePicker
          value={endDate}
          mode="date"
          display="default"
          minimumDate={startDate}
          maximumDate={new Date()}
          onChange={(_, selectedDate) => {
            setShowEndPicker(false);
            if (selectedDate) {
              onEndDateChange(selectedDate);
            }
          }}
        />
      ) : null}
    </>
  );
}
