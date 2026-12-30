import {
  addDoor, addEquipment, addLabel, canFinish, deleteItem, emptyDrawing, finishChain, hitTest, moveItem,
  nodePosition, pointOnWall, removeLastPoint, setLabelText, tapWall,
} from "../planDrawing";
import type { PlanDrawing } from "../plan.types";

const TOL = 12;
const draw = (d: PlanDrawing, ...points: [number, number][]) =>
  points.reduce((acc, [x, y]) => tapWall(acc, { x, y }, TOL), d);
/** 0,0 – 400,200 dış duvar */
const outer = () => finishChain(draw(emptyDrawing(), [0, 0], [400, 0], [400, 200], [0, 200]));
const pos = (d: PlanDrawing, i: number) => nodePosition(d, d.nodes[i].id);
const ends = (d: PlanDrawing, i: number) => [nodePosition(d, d.walls[i].a), nodePosition(d, d.walls[i].b)];

describe("duvar çizimi", () => {
  it("her noktayı bir öncekine bağlar", () => {
    const d = draw(emptyDrawing(), [0, 0], [400, 0], [400, 200]);
    expect(d.chain).toHaveLength(3);
    expect(d.walls).toHaveLength(2);
    expect(ends(d, 1)).toEqual([{ x: 400, y: 0 }, { x: 400, y: 200 }]);
  });

  it("boştan başlayan şekli Tamamla ile kapatır", () => {
    const d = outer();
    expect(d.walls).toHaveLength(4);
    expect(ends(d, 3)).toEqual([{ x: 0, y: 200 }, { x: 0, y: 0 }]);
    expect(d.chain).toEqual([]);
  });

  it("boştan başlayan şekil 3 noktadan azken tamamlanmaz", () => {
    const d = draw(emptyDrawing(), [0, 0], [400, 0]);
    expect(canFinish(d)).toBe(false);
    expect(finishChain(d)).toBe(d);
    expect(canFinish(draw(d, [400, 200]))).toBe(true);
  });

  it("ilk noktaya dokununca kapanır", () => {
    const d = draw(emptyDrawing(), [0, 0], [400, 0], [400, 200], [0, 200], [3, 4]);
    expect(d.walls).toHaveLength(4);
    expect(d.nodes).toHaveLength(4);
    expect(d.chain).toEqual([]);
  });

  it("aynı yere iki kez dokunmak duvar eklemez", () => {
    const d = draw(emptyDrawing(), [0, 0], [400, 0]);
    expect(draw(d, [402, 1])).toBe(d);
    const first = draw(emptyDrawing(), [0, 0]);
    expect(draw(first, [1, 1])).toBe(first);
  });

  it("yataya yakın çizgiyi düzleştirir, belirgin çaprazı korur", () => {
    expect(pos(draw(emptyDrawing(), [0, 0], [300, 25]), 1)).toEqual({ x: 300, y: 0 });
    expect(pos(draw(emptyDrawing(), [0, 0], [200, 100]), 1)).toEqual({ x: 200, y: 100 });
  });

  it("eğik çizilen dörtgeni dikdörtgene çevirmez", () => {
    // Telefonda 1:1 görünümdeki dokunma payı.
    const shape = finishChain([[114, 139], [213, 139], [236, 215], [114, 238]].reduce(
      (acc, [x, y]) => tapWall(acc, { x, y }, 22), emptyDrawing()
    ));
    expect(shape.nodes.map((n) => nodePosition(shape, n.id))).toEqual([
      { x: 120, y: 140 }, { x: 220, y: 140 }, { x: 240, y: 220 }, { x: 120, y: 240 },
    ]);
  });

  it("parmak kaymasıyla hafif eğri çizilen odayı dikdörtgen yapar", () => {
    const shape = finishChain([[21, 22], [328, 30], [316, 236], [30, 228]].reduce(
      (acc, [x, y]) => tapWall(acc, { x, y }, 22), emptyDrawing()
    ));
    expect(shape.nodes.map((n) => nodePosition(shape, n.id))).toEqual([
      { x: 20, y: 20 }, { x: 320, y: 20 }, { x: 320, y: 240 }, { x: 20, y: 240 },
    ]);
  });

  it("var olan duvara bağlanan eğik duvar eğik, neredeyse düz olan düz kalır", () => {
    const inner = (y: number) => {
      const d = [[100, 0], [100, 100], [0, y]].reduce((acc, [x, py]) => tapWall(acc, { x, y: py }, 22), outer());
      return ends(d, 5)[1].y;
    };
    expect(inner(125)).toBe(120);
    expect(inner(106)).toBe(100);
  });

  it("yakınlaştırınca küçük eğimler de korunur", () => {
    const d = [[0, 0], [60, 8]].reduce((acc, [x, y]) => tapWall(acc, { x, y }, 7), emptyDrawing());
    expect(pos(d, 1)).toEqual({ x: 60, y: 10 });
  });

  it("kenardan başlayıp kenarda biten oda ortak duvarları yeniden çizmez", () => {
    const d = finishChain(draw(outer(), [200, 4], [200, 100], [5, 103]));
    expect(d.walls).toHaveLength(6);
    expect(ends(d, 4)).toEqual([{ x: 200, y: 0 }, { x: 200, y: 100 }]);
    expect(ends(d, 5)).toEqual([{ x: 200, y: 100 }, { x: 0, y: 100 }]);
    expect(d.chain).toEqual([]);
  });

  it("köşeden başlayan oda o köşeyi kullanır ve dışarıya da çizilebilir", () => {
    const d = finishChain(draw(outer(), [398, 3], [500, 0], [500, 100], [402, 100]));
    expect(d.walls).toHaveLength(7);
    expect(d.walls[4].a).toBe(d.walls[0].b);
    expect(nodePosition(d, d.walls[6].b)).toEqual({ x: 400, y: 100 });
  });

  it("kenardan başlayıp boşta biten duvar açık kalır", () => {
    const d = finishChain(draw(outer(), [200, 0], [200, 100]));
    expect(d.walls).toHaveLength(5);
    expect(d.chain).toEqual([]);
  });

  it("geri alma geçmişi yokken yarım şeklin son noktasını siler", () => {
    const d = draw(outer(), [200, 0], [200, 100]);
    const one = removeLastPoint(d);
    expect(one.walls).toHaveLength(4);
    expect(one.chain).toHaveLength(1);
    const none = removeLastPoint(one);
    expect(none.chain).toEqual([]);
    expect(none.nodes).toHaveLength(4);
    expect(removeLastPoint(none)).toBe(none);
  });

  it("yarım şeklin son noktası silinirken var olan köşe silinmez", () => {
    const d = removeLastPoint(draw(outer(), [0, 0]));
    expect(d.nodes).toHaveLength(4);
    expect(d.walls).toHaveLength(4);
  });
});

describe("taşıma ve silme", () => {
  const withRoom = () => finishChain(draw(outer(), [200, 0], [200, 100], [0, 100]));

  it("dış köşe taşınınca bağlı odanın noktası duvarın üstünde kalır", () => {
    const d = withRoom();
    const corner = d.walls[0].b; // 400,0
    const moved = moveItem(d, { kind: "node", id: corner }, { x: 400, y: 40 }, TOL);
    expect(nodePosition(moved, corner)).toEqual({ x: 400, y: 40 });
    expect(nodePosition(moved, d.walls[4].a)).toEqual({ x: 200, y: 20 });
  });

  it("duvara bağlı nokta yalnızca duvar boyunca taşınır", () => {
    const d = withRoom();
    const attached = d.walls[4].a;
    const moved = moveItem(d, { kind: "node", id: attached }, { x: 240, y: 70 }, TOL);
    expect(nodePosition(moved, attached)).toEqual({ x: 240, y: 0 });
  });

  it("duvar sürüklenince oda dikdörtgen kalır, bağlı uç kendi duvarında kayar", () => {
    const d = withRoom();
    const right = moveItem(d, { kind: "wall", id: d.walls[1].id }, { x: 463, y: 130 }, TOL);
    expect(ends(right, 1)).toEqual([{ x: 460, y: 0 }, { x: 460, y: 200 }]);
    // Dış duvar uzasa da içerideki duvar ve kapı hizasını korur.
    expect(ends(right, 4)).toEqual([{ x: 200, y: 0 }, { x: 200, y: 100 }]);
    const door = moveItem(addDoor(d, { x: 300, y: 0 }, TOL), { kind: "wall", id: d.walls[1].id }, { x: 463, y: 130 }, TOL);
    expect(pointOnWall(door, door.doors[0].wallId, door.doors[0].t)).toEqual({ x: 300, y: 0 });
    const inner = moveItem(d, { kind: "wall", id: d.walls[5].id }, { x: 100, y: 141 }, TOL);
    expect(ends(inner, 5)).toEqual([{ x: 200, y: 140 }, { x: 0, y: 140 }]);
    expect(ends(inner, 4)[0]).toEqual({ x: 200, y: 0 });
  });

  it("duvar silinince bağlı noktalar yerinde kalır, kapısı silinir", () => {
    const d = addDoor(withRoom(), { x: 300, y: 2 }, TOL);
    expect(d.doors).toHaveLength(1);
    const attached = d.walls[4].a;
    const gone = deleteItem(d, { kind: "wall", id: d.walls[0].id });
    expect(nodePosition(gone, attached)).toEqual({ x: 200, y: 0 });
    expect(gone.walls).toHaveLength(5);
    expect(gone.doors).toEqual([]);
  });

  it("bütün duvarlar hangi sırayla silinirse silinsin kayıp nokta kalmaz", () => {
    let d = finishChain(draw(withRoom(), [100, 100], [100, 40], [200, 40]));
    while (d.walls.length) {
      d = deleteItem(d, { kind: "wall", id: d.walls[0].id });
      for (const w of d.walls) {
        expect(Number.isFinite(nodePosition(d, w.a).x + nodePosition(d, w.b).y)).toBe(true);
      }
    }
    expect(d.nodes).toEqual([]);
  });

  it("çizilmekte olan şeklin duvarı silinince şekil tamamlanmış sayılır", () => {
    const d = draw(outer(), [200, 0], [200, 100], [100, 100]);
    const gone = deleteItem(d, { kind: "wall", id: d.walls[4].id });
    expect(gone.chain).toEqual([]);
    expect(gone.walls).toHaveLength(5);
  });
});

describe("kapı, yazı ve ekipman", () => {
  it("kapı yalnızca duvara konur", () => {
    expect(addDoor(outer(), { x: 200, y: 100 }, TOL)).toEqual(outer());
    expect(addDoor(outer(), { x: 200, y: 195 }, TOL).doors[0]).toMatchObject({ t: 0.5 });
  });

  it("numaralar türe göre ayrı ilerler", () => {
    let d = addEquipment(emptyDrawing(), "canli", { x: 1, y: 1 }, []);
    d = addEquipment(d, "sinek", { x: 2, y: 2 }, d.equipment);
    d = addEquipment(d, "canli", { x: 3, y: 3 }, d.equipment);
    expect(d.equipment.map((e) => `${e.type}${e.no}`)).toEqual(["canli1", "sinek1", "canli2"]);
  });

  it("silinince numaralar kaymaz, yeni konan boş numarayı alır", () => {
    let d = emptyDrawing();
    for (const x of [1, 2, 3]) d = addEquipment(d, "canli", { x, y: 0 }, d.equipment);
    d = deleteItem(d, { kind: "equipment", id: d.equipment[1].id });
    expect(d.equipment.map((e) => e.no)).toEqual([1, 3]);
    d = addEquipment(d, "canli", { x: 9, y: 0 }, d.equipment);
    expect(d.equipment.map((e) => e.no)).toEqual([1, 3, 2]);
  });

  it("boş yazı eklenmez, boşaltılan yazı silinir", () => {
    expect(addLabel(emptyDrawing(), { x: 0, y: 0 }, "  ").labels).toEqual([]);
    const d = addLabel(emptyDrawing(), { x: 0, y: 0 }, " Depo ");
    expect(d.labels[0].text).toBe("Depo");
    expect(setLabelText(d, d.labels[0].id, "").labels).toEqual([]);
  });

  it("dokunulan yerde önce ekipmanı, sonra yazı, kapı, köşe ve duvarı bulur", () => {
    let d = outer();
    expect(hitTest(d, { x: 200, y: 4 }, TOL)?.kind).toBe("wall");
    expect(hitTest(d, { x: 4, y: 4 }, TOL)?.kind).toBe("node");
    d = addDoor(d, { x: 200, y: 0 }, TOL);
    expect(hitTest(d, { x: 200, y: 4 }, TOL)?.kind).toBe("door");
    d = addEquipment(d, "guve", { x: 200, y: 6 }, []);
    expect(hitTest(d, { x: 200, y: 4 }, TOL)?.kind).toBe("equipment");
    expect(hitTest(d, { x: 200, y: 100 }, TOL)).toBeNull();
  });
});
