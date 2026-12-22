import fs from "node:fs";
import path from "node:path";

import { trLower, trNormalize, trUpper } from "../trText";

it("bütün harflerde Türkçe çeviriyle aynı sonucu verir", () => {
  for (let code = 0; code < 0xd800; code++) {
    const char = String.fromCharCode(code);
    if (trLower(char) !== char.toLocaleLowerCase("tr-TR")) throw new Error(`küçük harf: ${code.toString(16)}`);
    if (trUpper(char) !== char.toLocaleUpperCase("tr-TR")) throw new Error(`büyük harf: ${code.toString(16)}`);
  }
  expect(trLower("IŞIK İNŞAAT ÇĞÖÜ")).toBe("ışık inşaat çğöü");
  expect(trUpper("ışık inşaat")).toBe("IŞIK İNŞAAT");
  expect(trNormalize("  ALİ   Can ")).toBe("ali can");
  expect(trNormalize(null)).toBe("");
});

it("uygulamada telefonda yavaş çalışan metin işlevleri kullanılmaz", () => {
  const src = path.resolve(__dirname, "../..");
  const slow = /\.toLocale(Lower|Upper)Case\(|\.localeCompare\(|\.toLocale(Date|Time)?String\(/;
  const offenders = (fs.readdirSync(src, { recursive: true }) as string[])
    .filter((file) => /\.tsx?$/.test(file) && !file.includes("__tests__"))
    .filter((file) =>
      fs
        .readFileSync(path.join(src, file), "utf8")
        .split("\n")
        .some((line) => slow.test(line) && !line.trimStart().startsWith("*"))
    );
  expect(offenders).toEqual([]);
});
