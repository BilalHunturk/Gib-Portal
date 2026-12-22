import dayjs from "dayjs";
import { Text, View } from "react-native";

import { useSlowNotice } from "../../../ui";
import { styles } from "../styles";

type ListStatusNoticeProps = {
  loading: boolean;
  /** Telefonda saklı liste gösteriliyorsa kaydedildiği an. */
  cachedAt: string | null;
};

function when(savedAt: string) {
  const at = dayjs(savedAt);
  return at.isSame(dayjs(), "day") ? `saat ${at.format("HH:mm")}` : at.format("DD.MM.YYYY HH:mm");
}

/** Gösterilen listenin güncel olup olmadığını ve GİB'in yavaşladığını söyler. */
export function ListStatusNotice({ loading, cachedAt }: ListStatusNoticeProps) {
  const slow = useSlowNotice(loading, 10000);
  if (!cachedAt && !slow) return null;

  return (
    <View style={styles.warningCard} accessibilityLiveRegion="polite">
      {cachedAt ? (
        <Text style={styles.warningText}>
          {loading
            ? `Son görülen liste gösteriliyor (${when(cachedAt)}). GİB'den yenileniyor…`
            : `Bu liste güncel değil, son hali ${when(cachedAt)}. Yenilemek için "Faturaları listele"ye basın.`}
        </Text>
      ) : null}
      {slow ? <Text style={styles.warningText}>GİB yavaş cevap veriyor, bekleniyor.</Text> : null}
    </View>
  );
}
