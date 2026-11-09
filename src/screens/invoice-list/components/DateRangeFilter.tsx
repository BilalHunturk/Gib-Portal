import dayjs from "dayjs";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";

import { ChunkProgress } from "../../../services/gib";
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

  return (
    <>
      <View style={styles.filterCard}>
        <View style={styles.filterTitleRow}>
          <Text style={styles.filterTitle}>Tarih Aralığı</Text>

          <View style={styles.chipRow}>
            {MONTH_SHORTCUTS.map((shortcut) => (
              <Pressable
                key={shortcut.offset}
                style={[styles.chip, loading && styles.disabledButton]}
                onPress={() => onSelectMonth(shortcut.offset)}
                disabled={loading}
              >
                <Text style={styles.chipText}>{shortcut.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.dateRow}>
          <Pressable
            style={styles.dateButton}
            onPress={() => setShowStartPicker(true)}
            disabled={loading}
          >
            <Text style={styles.dateLabel}>Başlangıç</Text>
            <Text style={styles.dateValue}>
              {dayjs(startDate).format("DD/MM/YYYY")}
            </Text>
          </Pressable>

          <Pressable
            style={styles.dateButton}
            onPress={() => setShowEndPicker(true)}
            disabled={loading}
          >
            <Text style={styles.dateLabel}>Bitiş</Text>
            <Text style={styles.dateValue}>
              {dayjs(endDate).format("DD/MM/YYYY")}
            </Text>
          </Pressable>
        </View>

        <Pressable
          style={[styles.refreshButton, loading && styles.disabledButton]}
          onPress={onRefresh}
          disabled={loading}
        >
          <Text style={styles.refreshButtonText}>
            {loading
              ? progress && progress.total > 1
                ? `Listeleniyor (${progress.completed}/${progress.total} hafta)`
                : "Listeleniyor..."
              : "Faturaları Listele"}
          </Text>
        </Pressable>
      </View>

      {showStartPicker ? (
        <DateTimePicker
          value={startDate}
          mode="date"
          display="default"
          onChange={(_, selectedDate) => {
            if (selectedDate) {
              onStartDateChange(selectedDate);
            }
            setShowStartPicker(false);
          }}
        />
      ) : null}

      {showEndPicker ? (
        <DateTimePicker
          value={endDate}
          mode="date"
          display="default"
          onChange={(_, selectedDate) => {
            if (selectedDate) {
              onEndDateChange(selectedDate);
            }
            setShowEndPicker(false);
          }}
        />
      ) : null}
    </>
  );
}
