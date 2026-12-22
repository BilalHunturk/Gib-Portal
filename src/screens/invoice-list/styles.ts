import { StyleSheet } from "react-native";

import { colors, radius, spacing, touchTarget, typography } from "../../ui/theme";

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 120,
    gap: spacing.md,
  },

  // Başlık
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingLeft: spacing.sm,
    paddingRight: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.xs,
  },
  headerText: {
    flex: 1,
  },
  titleRow: {
    minHeight: touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  envBadge: {
    alignSelf: "center",
  },
  menuButton: {
    width: touchTarget,
    height: touchTarget,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderRadius: radius.md,
  },
  menuButtonPressed: {
    backgroundColor: colors.primarySoft,
  },
  menuBar: {
    width: 22,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.text,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.text,
  },
  subtitle: {
    color: colors.textMuted,
  },

  // Tarih filtresi
  filterCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "#e9ecf0",
    padding: spacing.lg,
    gap: spacing.md,
  },
  chipRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  chip: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  chipText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
  },
  dateRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  dateButton: {
    flex: 1,
    minHeight: touchTarget,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    gap: 2,
  },
  dateLabel: typography.hint,
  dateValue: {
    fontWeight: "800",
    fontSize: 15,
    color: colors.text,
  },

  // Arama ve durum
  toolbar: {
    gap: spacing.sm,
  },
  searchInput: {
    minHeight: touchTarget,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  resultCount: {
    ...typography.hint,
    color: colors.textMuted,
  },

  // Uyarılar
  error: {
    color: colors.danger,
    fontWeight: "600",
  },
  warningCard: {
    backgroundColor: colors.warningSoft,
    borderColor: "#f0d48a",
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  warningText: {
    color: colors.warning,
  },
  warningButton: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: "#f0d48a",
  },
  warningButtonText: {
    color: "#4a3600",
    fontWeight: "700",
  },
  disabledButton: {
    opacity: 0.5,
  },

  // Boş durum
  empty: {
    alignItems: "center",
    paddingVertical: spacing.xl * 2,
    gap: spacing.sm,
  },
  emptyTitle: {
    ...typography.title,
  },
  emptyText: {
    color: colors.textMuted,
    textAlign: "center",
  },

  // Fatura kartı
  item: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "#e9ecf0",
    padding: spacing.lg,
    gap: spacing.sm,
  },
  itemTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  itemNumber: {
    ...typography.hint,
    color: colors.textMuted,
    fontWeight: "600",
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
  },
  itemMeta: {
    color: colors.textMuted,
  },
  itemActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  itemSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },

  // Toplu onay seçimi
  selectRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexShrink: 1,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkboxMark: {
    color: colors.onPrimary,
    fontWeight: "800",
    fontSize: 14,
    lineHeight: 16,
  },
  selectAll: {
    alignSelf: "flex-start",
    minHeight: touchTarget,
    justifyContent: "center",
  },
  selectAllText: {
    color: colors.primary,
    fontWeight: "700",
  },
  bulkBar: {
    flexDirection: "row",
    gap: spacing.sm,
  },

  // Süren iş
  busyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    elevation: 6,
  },
  busyTextWrap: {
    flex: 1,
  },
  busyText: {
    color: colors.text,
    fontWeight: "700",
  },
  busySlow: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: "600",
  },
  busyCancel: {
    color: colors.primary,
    fontWeight: "800",
    paddingVertical: spacing.xs,
  },

  // Yeni fatura butonu
  fabWrap: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
  },
  fab: {
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
