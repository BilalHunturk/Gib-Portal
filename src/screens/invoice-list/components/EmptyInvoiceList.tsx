import { Text, View } from "react-native";

import { styles } from "../styles";

type EmptyInvoiceListProps = {
  loading: boolean;
  error: string;
  /** Aralıkta hiç belge var mı (filtre öncesi)? */
  hasAnyDocument: boolean;
};

export function EmptyInvoiceList({ loading, error, hasAnyDocument }: EmptyInvoiceListProps) {
  if (loading || error) {
    return null;
  }

  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>
        {hasAnyDocument ? "Eşleşen fatura yok" : "Bu aralıkta fatura yok"}
      </Text>
      <Text style={styles.emptyText}>
        {hasAnyDocument
          ? "Aramayı veya durum filtresini değiştirin."
          : "Farklı bir tarih aralığı seçin ya da yeni bir fatura yazın."}
      </Text>
    </View>
  );
}
