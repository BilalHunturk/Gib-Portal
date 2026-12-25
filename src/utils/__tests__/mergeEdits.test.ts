import { isChanged, mergeEdits } from "../mergeEdits";

it("değiştirilen alan kalır, dokunulmayan alan sonradan kaydedileni alır", () => {
  const opened = { ad: "", kase: "", liste: ["a"] };
  const typed = { ad: "Yeni", kase: "", liste: ["a"] };
  const restored = { ad: "Yedek", kase: "resim", liste: ["b", "c"] };
  expect(mergeEdits(opened, typed, restored)).toEqual({ ad: "Yeni", kase: "resim", liste: ["b", "c"] });
  expect(mergeEdits(opened, { ...typed, liste: ["a", "z"] }, restored).liste).toEqual(["a", "z"]);
  expect(mergeEdits(opened, opened, restored)).toEqual(restored);
});

it("değişiklik yalnız içerik farklıysa sayılır", () => {
  expect(isChanged({ a: "1", b: ["x"] }, { a: "1", b: ["x"] })).toBe(false);
  expect(isChanged({ a: "1", b: ["x"] }, { a: "1", b: ["x", "y"] })).toBe(true);
});
