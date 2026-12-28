import DateTimePicker from "@react-native-community/datetimepicker";
import { useFocusEffect } from "@react-navigation/native";
import * as Crypto from "expo-crypto";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, BackHandler, ScrollView, StyleSheet, Text, Vibration, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { AgendaFirm, Changes, Visit } from "../../modules/agenda/agenda.types";
import { addVisit, confirmMonth, editVisit, removeVisit, sendToWaiting, toggleDone, tomorrowOf } from "../../modules/agenda/agendaActions";
import { Agenda, Undo, commit, loadAgenda, prepareMonth } from "../../modules/agenda/agendaDb";
import { dayVisits, leftovers, monthAction, waitingList } from "../../modules/agenda/agendaRules";
import { addDays, fromDay, longDayLabel, monthAccusative, monthName, toDay } from "../../modules/agenda/calendar";
import { requestBackup } from "../../modules/backup/driveBackup";
import { addManualFirm, deleteManualFirm } from "../../modules/firms/firmDb";
import { Button, FLOATING_BUTTON_HEIGHT, FloatingButton, colors, radius, spacing } from "../../ui";
import { styles as common } from "../treatment/common";
import { Action, ActionBar, actionsFor } from "./ActionBar";
import { DayRect, Rect, dropDay, hoveredIndex, leavesForStrip, placeBar } from "./dragGeometry";
import { NewVisitSheet } from "./NewVisitSheet";
import { UndoBar } from "./UndoBar";
import { VisitCard } from "./VisitCard";
import { VisitSheet } from "./VisitSheet";
import { WaitingPanel } from "./WaitingPanel";
import { WeekStrip, WeekStripHandle } from "./WeekStrip";

/** Ana sayfadan gelindiğinde bugün açılır; `waiting` ise bekleyenler, `visitId` ise o ziyaret de. `key` her dokunuşta değişir. */
export type AgendaTarget = { waiting: boolean; visitId?: string; key: number };

type Props = {
  target?: AgendaTarget;
  onOpenFirm: (firmId: string) => void;
  /** Kaydın Ek-1 formu; varsa o açılır, yoksa müşterisi dolu yeni form. */
  onOpenForm: (visit: Visit) => void;
};

type Menu = { visit: Visit; top: number; /** Parmak hâlâ ekranda. */ pressing: boolean };
type Drag = { item: { firm: AgendaFirm } | { visit: Visit }; x: number; y: number; from: { x: number; y: number } };

const UNDO_MS = 8000;
const now = () => new Date().toISOString();
const buzz = () => Vibration.vibrate(15);
const failed = (err: any) => Alert.alert("Ajanda kaydedilemedi", String(err?.message ?? err));

/** Kâğıt ajandanın yerine: hafta şeridi, günün firmaları ve bekleyenler. */
export function AgendaScreen({ target: opened, onOpenFirm, onOpenForm }: Props) {
  const insets = useSafeAreaInsets();
  const [today, setToday] = useState(() => toDay(new Date()));
  const [day, setDay] = useState(today);
  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  /** Takvim: şeridin günü ya da taşınacak kayıt için. */
  const [picking, setPicking] = useState<{ visit: Visit | null } | null>(null);
  const [undo, setUndo] = useState<{ message: string; run?: Undo } | null>(null);

  const [waitingOpen, setWaitingOpen] = useState(false);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const strip = useRef<WeekStripHandle>(null);
  const page = useRef<View>(null);
  /** Hafta şeridinin alt kenarı; basılı tutma çubuğu bunun üstüne açılmaz. */
  const stripBottom = useRef(0);
  const zones = useRef<{ days: DayRect[]; page: Rect | null }>({ days: [], page: null });

  const load = useCallback(() => loadAgenda().then(setAgenda, (err) => Alert.alert("Ajanda okunamadı", String(err?.message ?? err))), []);

  useFocusEffect(
    useCallback(() => {
      const current = toDay(new Date());
      setToday((old) => {
        if (old !== current) setDay(current);
        return current;
      });
      void load();
      return () => {
        setMenu(null);
        setDrag(null);
        requestBackup();
      };
    }, [load])
  );

  // Gece yarısını arka planda geçtiyse yeni gün açılır.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      const current = toDay(new Date());
      if (state !== "active" || current === today) return;
      setToday(current);
      setDay(current);
    });
    return () => sub.remove();
  }, [today]);

  useEffect(() => {
    if (!opened) return;
    setDay(toDay(new Date()));
    setWaitingOpen(opened.waiting);
    setOpenId(opened.visitId ?? null);
  }, [opened]);

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  // Android geri tuşu önce açık çubuğu ya da paneli kapatır.
  const overlayOpen = menu !== null || waitingOpen;
  useFocusEffect(
    useCallback(() => {
      if (!overlayOpen) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        setMenu(null);
        setWaitingOpen(false);
        return true;
      });
      return () => sub.remove();
    }, [overlayOpen])
  );

  const visits = useMemo(() => agenda?.visits ?? [], [agenda]);
  const firms = useMemo(() => agenda?.firms ?? [], [agenda]);
  const offDays = useMemo(() => agenda?.offDays ?? [], [agenda]);
  const byId = useMemo(() => new Map(firms.map((f) => [f.id, f])), [firms]);
  const waiting = useMemo(() => waitingList({ today, firms, visits }), [today, firms, visits]);
  const action = useMemo(() => monthAction({ today, selected: day, firms, visits, deleted: agenda?.deleted, offDays }), [today, day, firms, visits, agenda, offDays]);
  const counts = useMemo(() => {
    const out = new Map<string, { fixed: number; draft: number }>();
    for (const v of visits) {
      const c = out.get(v.tarih) ?? { fixed: 0, draft: 0 };
      c[v.taslak ? "draft" : "fixed"] += 1;
      out.set(v.tarih, c);
    }
    return out;
  }, [visits]);
  const suggestions = useMemo(() => {
    const first = waiting.map((w) => w.firm);
    const ids = new Set(first.map((f) => f.id));
    return [...first, ...firms.filter((f) => !ids.has(f.id))];
  }, [waiting, firms]);

  const rows = dayVisits(visits, day);
  const missed = day === today ? leftovers(visits, today) : [];
  const openVisit = visits.find((v) => v.id === openId) ?? null;
  const firmOf = (visit: Visit) => (visit.firmId ? byId.get(visit.firmId) ?? null : null);

  /** Yazar, ekranı tazeler ve geri almayı sunar. */
  async function run(message: string, changes: Changes, alsoUndo?: () => Promise<void>) {
    try {
      const back = await commit(changes);
      await load();
      setUndo({
        message,
        run: async () => {
          await back();
          await alsoUndo?.();
        },
      });
    } catch (err) {
      failed(err);
    }
  }

  async function undoLast() {
    const last = undo;
    setUndo(null);
    try {
      await last?.run?.();
      await load();
    } catch (err) {
      failed(err);
    }
  }

  function write(target: AgendaFirm | string, date: string, alsoUndo?: () => Promise<void>) {
    const ad = typeof target === "string" ? target : target.ad;
    if (typeof target !== "string" && dayVisits(visits, date).some((v) => v.firmId === target.id)) {
      setUndo({ message: `${ad} o gün zaten yazılı.` });
      return;
    }
    const changes = addVisit(target, { tarih: date }, { id: Crypto.randomUUID(), now: now() });
    void run(`${ad}: ${longDayLabel(date)}`, changes, alsoUndo);
  }

  async function addFirm(ad: string) {
    setAdding(false);
    try {
      const { id, existed } = await addManualFirm({ ad }, Crypto.randomUUID());
      const firm: AgendaFirm = byId.get(id) ?? { id, ad, telefon: "", adres: "", siklik: "aylik", bekliyor: null, sonGidis: null };
      write(firm, day, existed ? undefined : () => deleteManualFirm(id));
    } catch (err) {
      failed(err);
    }
  }

  function move(visit: Visit, date: string) {
    if (date !== visit.tarih) void run(`${visit.ad}: ${longDayLabel(date)}`, editVisit(visit, { tarih: date }, now()));
  }

  function act(kind: Action, visit: Visit) {
    setMenu(null);
    setHovered(null);
    const firm = firmOf(visit);
    if (kind === "done") {
      void run(visit.durum === "yapildi" ? `${visit.ad}: yapılmadı` : `${visit.ad}: yapıldı`, toggleDone(visit, now()));
    } else if (kind === "tomorrow") move(visit, tomorrowOf(visit, today, offDays));
    else if (kind === "pickDay") setPicking({ visit });
    else if (kind === "waiting" && firm) void run(`${visit.ad} bekleyenlere alındı`, sendToWaiting(visit, firm, now()));
    else if (kind === "delete") void run(`${visit.ad} silindi`, removeVisit(visit, now()));
  }

  async function monthButton() {
    if (!action) return;
    if (action.kind === "onayla") {
      void run(`${monthName(action.month)}: ${action.count} kayıt onaylandı`, confirmMonth(visits, action.month, now()));
      return;
    }
    try {
      const { count, firstDay, undo: back } = await prepareMonth(action.month);
      await load();
      if (firstDay) setDay(firstDay); // taslaklar görülüp oradan onaylanır
      setUndo({ message: `${count} ziyaret ${monthName(action.month)} ayına taslak yazıldı`, run: back });
    } catch (err) {
      failed(err);
    }
  }

  // ---- Basılı tutma ve sürükleme. Parmak hareketi ekranın kökünde izlenir. ----

  function measureZones() {
    zones.current = { days: [], page: null };
    void strip.current?.measureDays().then((days) => {
      zones.current = { ...zones.current, days };
    });
    page.current?.measure((_x, _y, width, height, x, y) => {
      zones.current = { ...zones.current, page: { x, y, width, height } };
    });
  }

  function openMenu(visit: Visit, fingerY: number) {
    buzz();
    measureZones();
    setHovered(null);
    setMenu({ visit, top: placeBar(fingerY, stripBottom.current, size.height), pressing: true });
  }

  function startFirmDrag(firm: AgendaFirm, x: number, y: number) {
    buzz();
    measureZones();
    setDrag({ item: { firm }, x, y, from: { x, y } });
  }

  /** Bırakılırsa yazılacak gün. Kart yalnız şeritteki günlere, bekleyen firma sayfaya da bırakılır. */
  function targetOf({ item, x, y, from }: Drag): string | null {
    const { days, page: rect } = zones.current;
    // Basılı tutup kıpırdatmadan bırakan sürüklemekten vazgeçmiştir.
    const moved = Math.abs(x - from.x) + Math.abs(y - from.y) > 24;
    return dropDay(days, x, y, "firm" in item && rect && moved ? { date: day, rect } : null);
  }

  function onMove(x: number, y: number) {
    if (drag) return setDrag({ ...drag, x, y });
    if (!menu?.pressing) return;
    if (zones.current.days.length && leavesForStrip(menu.top, stripBottom.current, y)) {
      buzz();
      setMenu(null);
      setDrag({ item: { visit: menu.visit }, x, y, from: { x, y } });
      return;
    }
    const index = hoveredIndex(menu.top, size.width, x, y, actionsFor(firmOf(menu.visit) !== null).length);
    if (index !== hovered) setHovered(index);
  }

  function onRelease(x: number, y: number) {
    if (drag) {
      const target = targetOf({ ...drag, x, y });
      setDrag(null);
      if (!target) return;
      if ("visit" in drag.item) move(drag.item.visit, target);
      else {
        setWaitingOpen(false);
        write(drag.item.firm, target);
      }
      return;
    }
    if (!menu?.pressing) return;
    const actions = actionsFor(firmOf(menu.visit) !== null);
    const index = hoveredIndex(menu.top, size.width, x, y, actions.length);
    if (index !== null) act(actions[index], menu.visit);
    else setMenu({ ...menu, pressing: false }); // çubuk açık kalır, dokunarak seçilir
  }

  const target = drag ? targetOf(drag) : null;
  const still = menu === null && drag === null;

  return (
    <View
      style={[common.screen, { paddingTop: insets.top + spacing.xs }]}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      onTouchMove={(e) => onMove(e.nativeEvent.pageX, e.nativeEvent.pageY)}
      onTouchEnd={(e) => onRelease(e.nativeEvent.pageX, e.nativeEvent.pageY)}
      onTouchCancel={() => {
        setDrag(null);
        setMenu((m) => (m ? { ...m, pressing: false } : m));
      }}
    >
      <WeekStrip
        handle={strip}
        selected={day}
        today={today}
        counts={counts}
        target={target}
        onSelect={setDay}
        onShiftWeek={(delta) => setDay(addDays(day, delta * 7))}
        onPickDate={() => setPicking({ visit: null })}
      />

      <View
        ref={page}
        style={[{ flex: 1 }, target === day && drag && "firm" in drag.item && styles.pageTarget]}
        onLayout={(e) => {
          stripBottom.current = e.nativeEvent.layout.y;
        }}
      >
        <ScrollView contentContainerStyle={styles.page} scrollEnabled={still}>
          <View style={styles.dayRow}>
            <Text style={styles.dayTitle}>{longDayLabel(day)}</Text>
            {action ? (
              <Button
                title={`${monthAccusative(action.month)} ${action.kind === "onayla" ? "onayla" : "hazırla"}`}
                variant={action.kind === "onayla" ? "primary" : "secondary"}
                size="sm"
                onPress={monthButton}
              />
            ) : null}
          </View>
          {rows.map((v) => (
            <VisitCard key={v.id} visit={v} onPress={(x) => setOpenId(x.id)} onLongPress={openMenu} />
          ))}
          {agenda && !rows.length ? <Text style={common.muted}>Bu güne yazılmış firma yok.</Text> : null}
          {missed.length ? (
            <>
              <Text style={styles.missedTitle}>Önceki günlerden kalanlar</Text>
              {missed.map((v) => (
                <VisitCard key={v.id} visit={v} showDay onPress={(x) => setOpenId(x.id)} onLongPress={openMenu} />
              ))}
            </>
          ) : null}
        </ScrollView>
        {drag ? null : (
          <FloatingButton title="+ Firma ekle" accessibilityLabel={`${longDayLabel(day)} gününe firma ekle`} onPress={() => setAdding(true)} />
        )}
        <WaitingPanel
          items={waiting}
          open={waitingOpen}
          hidden={drag !== null}
          onToggle={() => setWaitingOpen((o) => !o)}
          onOpenFirm={onOpenFirm}
          onStartDrag={startFirmDrag}
        />
      </View>

      {undo && still ? (
        <View style={styles.undo}>
          <UndoBar message={undo.message} onUndo={undo.run ? undoLast : undefined} />
        </View>
      ) : null}

      {menu ? (
        <ActionBar
          actions={actionsFor(firmOf(menu.visit) !== null)}
          top={menu.top}
          done={menu.visit.durum === "yapildi"}
          hovered={hovered}
          onPick={(kind) => act(kind, menu.visit)}
          onClose={() => setMenu(null)}
        />
      ) : null}
      {drag ? (
        <View pointerEvents="none" style={[styles.ghost, { left: Math.max(4, drag.x - 90), top: drag.y - 64 }]}>
          <Text style={styles.ghostText} numberOfLines={1}>
            {"visit" in drag.item ? drag.item.visit.ad : drag.item.firm.ad}
          </Text>
        </View>
      ) : null}

      {adding ? (
        <NewVisitSheet
          title={longDayLabel(day)}
          firms={suggestions}
          onClose={() => setAdding(false)}
          onAddFirm={addFirm}
          onPick={(picked) => {
            setAdding(false);
            write(picked, day);
          }}
        />
      ) : null}
      {openVisit ? (
        <VisitSheet
          key={openVisit.id}
          visit={openVisit}
          firm={firmOf(openVisit)}
          onClose={(patch) => {
            setOpenId(null);
            if (patch) void run(`${openVisit.ad} kaydedildi`, editVisit(openVisit, patch, now()));
          }}
          onToggleDone={(patch) => {
            setOpenId(null);
            const done = openVisit.durum === "yapildi";
            void run(
              `${openVisit.ad}: ${done ? "yapılmadı" : "yapıldı"}`,
              editVisit(openVisit, { ...patch, durum: done ? "planlandi" : "yapildi" }, now())
            );
          }}
          onOpenForm={onOpenForm}
          onOpenFirm={onOpenFirm}
        />
      ) : null}
      {picking ? (
        <DateTimePicker
          value={fromDay(picking.visit?.tarih ?? day)}
          mode="date"
          firstDayOfWeek={1}
          onChange={(event, date) => {
            const { visit } = picking;
            setPicking(null);
            if (event.type !== "set" || !date) return;
            if (visit) move(visit, toDay(date));
            else setDay(toDay(date));
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Sağda bekleyenler sekmesine yer kalır.
  page: { paddingLeft: spacing.lg, paddingRight: 48, paddingTop: spacing.md, paddingBottom: 148, gap: spacing.sm },
  pageTarget: { backgroundColor: colors.primarySoft },
  dayRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dayTitle: { flex: 1, fontSize: 17, fontWeight: "800", color: colors.text },
  missedTitle: { fontSize: 15, fontWeight: "800", color: colors.warning, marginTop: spacing.lg },
  // Ekleme düğmesinin üstünde durur.
  undo: { position: "absolute", left: spacing.md, right: spacing.md, bottom: spacing.lg + FLOATING_BUTTON_HEIGHT + spacing.sm },
  ghost: {
    position: "absolute",
    width: 180,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    elevation: 12,
  },
  ghostText: { fontSize: 15, fontWeight: "700", color: colors.text },
});
