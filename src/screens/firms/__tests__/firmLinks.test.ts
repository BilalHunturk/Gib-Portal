import { mapLink, telLink } from "../firmLinks";

it("telefondaki boşluk ve işaretler atılır, baştaki + kalır", () => {
  expect(telLink("0532 111 22 33")).toBe("tel:05321112233");
  expect(telLink("+90 (532) 111-22-33")).toBe("tel:+905321112233");
});

it("iki numara yazılmışsa ilki aranır", () => {
  expect(telLink("0532 111 22 33 / 0362 444 55 66")).toBe("tel:05321112233");
});

it("harita adresinde Türkçe harf ve & kaçışlanır", () => {
  const url = mapLink("Çiçek & Işık Sk. 5, İlkadım");
  expect(url.startsWith("https://www.google.com/maps/search/?api=1&query=")).toBe(true);
  expect(new URL(url).searchParams.get("query")).toBe("Çiçek & Işık Sk. 5, İlkadım");
});
