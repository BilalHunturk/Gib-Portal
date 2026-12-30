import React, { useEffect, useMemo, useRef, useState } from "react";
import { GestureResponderEvent, PanResponder, StyleSheet, View } from "react-native";
import Svg, { Circle, G, Line, Polygon, Text as SvgText } from "react-native-svg";

import { PlanDrawing, equipmentCode } from "../../modules/plan/plan.types";
import { ItemRef, hitTest, nodePosition, pointOnWall, wallEnds } from "../../modules/plan/planDrawing";
import { doorArrow, drawingBounds } from "../../modules/plan/planShapes";
import { GRID, Point } from "../../modules/plan/planSnap";
import { placeTexts } from "../../modules/plan/planTexts";
import { Button, colors } from "../../ui";
import { EquipmentSymbol } from "./EquipmentSymbol";

/** Parmakla dokunma payı (ekran noktası); yakınlaştırınca çizimde daha hassas olur. */
const TOUCH = 22;
const TAP_SLOP = 10;
const LONG_PRESS_MS = 350;
const MIN_SCALE = 0.3;
const MAX_SCALE = 6;

type Viewport = { scale: number; tx: number; ty: number };
type Size = { width: number; height: number };
/** Kullanıcının bıraktığı görünüm; sekme değişip çizim alanı yeniden kurulunca buradan devam edilir. */
export type CanvasView = { view: Viewport; panned: boolean };

type Props = {
  drawing: PlanDrawing;
  /** Köşe noktaları gösterilsin mi (duvar aracı). */
  showNodes: boolean;
  onTap: (at: Point, tol: number) => void;
  /** Basılı tutulup sürüklenen öğe; `done` bırakıldığında gelir. */
  onMove: (item: ItemRef, at: Point, tol: number, done: boolean) => void;
  onMoveCancel: () => void;
  /** Henüz görünüm yoksa boştur; o zaman çizim ekrana sığdırılarak açılır. */
  lastView: React.MutableRefObject<CanvasView | null>;
};

const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

/** Çizimin tamamını ekrana sığdıran görünüm; boş çizimde 1:1. */
function fitView(d: PlanDrawing, size: Size): Viewport {
  const bounds = drawingBounds(d);
  if (!bounds || d.nodes.length + d.labels.length + d.equipment.length < 2) return { scale: 1, tx: 0, ty: 0 };
  const { minX, maxX, minY, maxY } = bounds;
  const pad = 40;
  const scale = clampScale(
    Math.min(1.5, (size.width - pad * 2) / Math.max(1, maxX - minX), (size.height - pad * 2) / Math.max(1, maxY - minY))
  );
  return {
    scale,
    tx: size.width / 2 - ((minX + maxX) / 2) * scale,
    ty: size.height / 2 - ((minY + maxY) / 2) * scale,
  };
}

function itemPosition(d: PlanDrawing, item: ItemRef): Point {
  switch (item.kind) {
    case "equipment":
      return d.equipment.find((e) => e.id === item.id)!;
    case "label":
      return d.labels.find((l) => l.id === item.id)!;
    case "door": {
      const door = d.doors.find((x) => x.id === item.id)!;
      return pointOnWall(d, door.wallId, door.t);
    }
    case "node":
      return nodePosition(d, item.id);
    case "wall":
      return pointOnWall(d, item.id, 0.5);
  }
}

export function PlanCanvas(props: Props) {
  const { drawing, showNodes, lastView } = props;
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<Viewport>(lastView.current?.view ?? { scale: 1, tx: 0, ty: 0 });
  const [active, setActive] = useState<ItemRef | null>(null);
  /** Kullanıcı görünümü değiştirdi mi; "Sığdır" yalnızca o zaman yer kaplar. */
  const [panned, setPanned] = useState(lastView.current?.panned ?? false);

  // PanResponder bir kez kurulur; güncel değerleri buradan okur.
  const live = useRef({ props, view });
  live.current = { props, view };

  function changeView(next: Viewport) {
    live.current.view = next;
    setView(next);
  }

  const gesture = useRef({
    origin: { x: 0, y: 0 },
    start: { x: 0, y: 0 } as Point,
    last: { x: 0, y: 0 } as Point,
    moved: false,
    multi: false,
    pinch: null as null | { dist: number; world: Point; scale: number },
    item: null as ItemRef | null,
    /** Tutulan öğenin parmağa göre yeri; öğe parmağın altına zıplamaz. */
    grab: { x: 0, y: 0 } as Point,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  });

  const responder = useMemo(() => {
    const toWorld = (p: Point): Point => {
      const v = live.current.view;
      return { x: (p.x - v.tx) / v.scale, y: (p.y - v.ty) / v.scale };
    };
    const tol = () => TOUCH / live.current.view.scale;
    const touchesOf = (e: GestureResponderEvent): Point[] => {
      const { origin } = gesture.current;
      const list = e.nativeEvent.touches.length ? e.nativeEvent.touches : [e.nativeEvent];
      return list.map((t) => ({ x: t.pageX - origin.x, y: t.pageY - origin.y }));
    };
    const heldAt = (p: Point): Point => {
      const w = toWorld(p);
      const { grab } = gesture.current;
      return { x: w.x + grab.x, y: w.y + grab.y };
    };

    function pickUp() {
      const g = gesture.current;
      const d = live.current.props.drawing;
      const world = toWorld(g.start);
      const hit = hitTest(d, world, tol());
      if (!hit) return;
      const at = itemPosition(d, hit);
      g.item = hit;
      g.grab = { x: at.x - world.x, y: at.y - world.y };
      setActive(hit);
    }

    function drop(done: boolean) {
      const g = gesture.current;
      clearTimeout(g.timer);
      if (!g.item) return;
      if (done && g.moved) live.current.props.onMove(g.item, heldAt(g.last), tol(), true);
      else live.current.props.onMoveCancel();
      g.item = null;
      setActive(null);
    }

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,

      onPanResponderGrant: (e) => {
        const g = gesture.current;
        const n = e.nativeEvent;
        g.origin = { x: n.pageX - n.locationX, y: n.pageY - n.locationY };
        g.start = { x: n.locationX, y: n.locationY };
        g.last = g.start;
        g.moved = false;
        g.multi = false;
        g.pinch = null;
        g.item = null;
        clearTimeout(g.timer);
        g.timer = setTimeout(pickUp, LONG_PRESS_MS);
      },

      onPanResponderMove: (e) => {
        const g = gesture.current;
        const touches = touchesOf(e);

        if (touches.length >= 2) {
          if (!g.multi) drop(false);
          g.multi = true;
          const [a, b] = touches;
          const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
          if (!g.pinch) {
            g.pinch = { dist, world: toWorld(mid), scale: live.current.view.scale };
            return;
          }
          const scale = clampScale((g.pinch.scale * dist) / g.pinch.dist);
          setPanned(true);
          changeView({ scale, tx: mid.x - g.pinch.world.x * scale, ty: mid.y - g.pinch.world.y * scale });
          return;
        }
        // Yakınlaştırmadan sonra kalan tek parmak ne nokta koyar ne kaydırır.
        if (g.multi) return;

        const p = touches[0];
        if (!g.moved && Math.hypot(p.x - g.start.x, p.y - g.start.y) > TAP_SLOP) {
          g.moved = true;
          if (!g.item) clearTimeout(g.timer);
        }
        if (!g.moved) return;
        if (g.item) {
          live.current.props.onMove(g.item, heldAt(p), tol(), false);
        } else {
          const v = live.current.view;
          setPanned(true);
          changeView({ ...v, tx: v.tx + p.x - g.last.x, ty: v.ty + p.y - g.last.y });
        }
        g.last = p;
      },

      onPanResponderRelease: () => {
        const g = gesture.current;
        // Uzun basılıp oynatılmayan dokunuş da dokunuştur.
        const wasTap = !g.moved && !g.multi;
        drop(true);
        if (wasTap) live.current.props.onTap(toWorld(g.start), tol());
      },
      onPanResponderTerminate: () => drop(false),
    });
  }, []);

  useEffect(() => () => clearTimeout(gesture.current.timer), []);

  useEffect(() => {
    if (size) lastView.current = { view, panned };
  }, [size, view, panned, lastView]);

  const toScreen = (p: Point): Point => ({ x: p.x * view.scale + view.tx, y: p.y * view.scale + view.ty });
  // İşaret ve yazılar uzaklaşınca okunur kalır, yakınlaşınca ekranı kaplamaz.
  const k = Math.min(1.6, Math.max(0.75, view.scale));
  const isActive = (kind: ItemRef["kind"], id: string) => active?.kind === kind && active.id === id;
  const heldLabel = active?.kind === "label" ? active.id : undefined;
  // Kaydırma yerleşimi değiştirmez; yalnız çizim ya da ölçek değişince hesaplanır.
  const texts = useMemo(
    () =>
      placeTexts(drawing, view.scale, { font: 13 * k, lineHeight: 15 * k, symbolR: 13 * k, doorK: k }, { heldLabel }),
    [drawing, view.scale, k, heldLabel]
  );
  const chainIds = drawing.chain.map((c) => c.node);

  return (
    <View
      style={styles.canvas}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (!size && !lastView.current) changeView(fitView(drawing, { width, height }));
        setSize({ width, height });
      }}
    >
      <View style={StyleSheet.absoluteFill} {...responder.panHandlers} accessibilityLabel="Kroki çizim alanı">
        {size ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg width={size.width} height={size.height}>
              <Grid view={view} size={size} />

              {drawing.walls.map((w) => {
                const [a, b] = wallEnds(drawing, w.id).map(toScreen);
                return (
                  <Line key={w.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={isActive("wall", w.id) ? colors.primary : "#111"} strokeWidth={isActive("wall", w.id) ? 5 : 2.5} strokeLinecap="round" />
                );
              })}

              {drawing.doors.map((door) => {
                const [a, b] = wallEnds(drawing, door.wallId);
                return (
                  <DoorArrow
                    key={door.id}
                    at={toScreen(pointOnWall(drawing, door.wallId, door.t))}
                    angle={Math.atan2(b.y - a.y, b.x - a.x)}
                    k={k * (isActive("door", door.id) ? 1.4 : 1)}
                  />
                );
              })}

              {showNodes
                ? drawing.nodes.map((n) => {
                    const p = toScreen(nodePosition(drawing, n.id));
                    const isLast = chainIds[chainIds.length - 1] === n.id;
                    const held = isActive("node", n.id);
                    return (
                      <Circle
                        key={n.id}
                        cx={p.x}
                        cy={p.y}
                        r={held ? 12 : isLast ? 8 : chainIds.includes(n.id) ? 6 : 4.5}
                        fill={isLast || held ? colors.primary : "#fff"}
                        stroke={colors.primary}
                        strokeWidth={2}
                      />
                    );
                  })
                : null}

              {drawing.labels.map((l) => {
                const { x, y, lines } = texts.labels[l.id];
                return lines.map((line, i) => (
                  <SvgText
                    key={`${l.id}-${i}`}
                    x={x + view.tx}
                    y={y + view.ty + 5 * k + (i - (lines.length - 1) / 2) * 15 * k}
                    fontSize={13 * k * (isActive("label", l.id) ? 1.3 : 1)}
                    fontWeight="600"
                    fill="#222"
                    textAnchor="middle"
                  >
                    {line}
                  </SvgText>
                ));
              })}

              {drawing.equipment.map((e) => {
                const p = toScreen(e);
                const code = texts.codes[e.id];
                const r = 13 * k * (isActive("equipment", e.id) ? 1.5 : 1);
                return (
                  <G key={e.id}>
                    <EquipmentSymbol type={e.type} x={p.x} y={p.y} r={r} />
                    <SvgText
                      x={code.x + view.tx}
                      y={code.y + view.ty + 5 * k}
                      fontSize={13 * k}
                      fontWeight="800"
                      fill="#111"
                      textAnchor={code.anchor}
                    >
                      {equipmentCode(e)}
                    </SvgText>
                  </G>
                );
              })}
            </Svg>
          </View>
        ) : null}
      </View>

      {size && panned ? (
        <View style={styles.fit}>
          <Button
            title="Sığdır"
            size="sm"
            variant="ghost"
            onPress={() => {
              changeView(fitView(drawing, size));
              setPanned(false);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Örnek belgedeki yeşil çift yönlü kapı oku, duvarın yönünde. */
function DoorArrow({ at, angle, k }: { at: Point; angle: number; k: number }) {
  return <Polygon points={doorArrow(at, angle, k)} fill="#0aa34f" />;
}

function Grid({ view, size }: { view: Viewport; size: Size }) {
  // Çok uzaklaşınca çizgiler sıklaşmasın.
  let step = GRID * view.scale;
  while (step < 14) step *= 2;
  const lines: React.ReactElement[] = [];
  for (let x = ((view.tx % step) + step) % step; x < size.width; x += step) {
    lines.push(<Line key={`x${lines.length}`} x1={x} y1={0} x2={x} y2={size.height} stroke="#e9edf2" strokeWidth={1} />);
  }
  for (let y = ((view.ty % step) + step) % step; y < size.height; y += step) {
    lines.push(<Line key={`y${lines.length}`} x1={0} y1={y} x2={size.width} y2={y} stroke="#e9edf2" strokeWidth={1} />);
  }
  return <G>{lines}</G>;
}

const styles = StyleSheet.create({
  canvas: { flex: 1, backgroundColor: "#fff", overflow: "hidden" },
  fit: { position: "absolute", right: 8, bottom: 8 },
});
