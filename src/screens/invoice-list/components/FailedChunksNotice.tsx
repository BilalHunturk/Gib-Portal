import dayjs from "dayjs";
import { Pressable, Text, View } from "react-native";

import { ChunkFailure } from "../../../services/gib";
import { styles } from "../styles";

type FailedChunksNoticeProps = {
  failedChunks: ChunkFailure[];
  loading: boolean;
  onRetry: () => void;
};

function formatChunk(chunk: ChunkFailure) {
  return `${dayjs(chunk.start).format("DD.MM")}–${dayjs(chunk.end).format("DD.MM")}`;
}

export function FailedChunksNotice({
  failedChunks,
  loading,
  onRetry,
}: FailedChunksNoticeProps) {
  if (failedChunks.length === 0) {
    return null;
  }

  const ranges = failedChunks.map(formatChunk).join(", ");

  return (
    <View style={styles.warningCard}>
      <Text style={styles.warningText}>
        Bazı tarihler yüklenemedi ({ranges}). Liste eksik olabilir.
      </Text>

      <Pressable
        style={[styles.warningButton, loading && styles.disabledButton]}
        onPress={onRetry}
        disabled={loading}
      >
        <Text style={styles.warningButtonText}>Eksikleri tekrar dene</Text>
      </Pressable>
    </View>
  );
}
