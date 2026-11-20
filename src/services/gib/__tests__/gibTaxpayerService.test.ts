jest.mock("axios", () => ({ __esModule: true, default: { post: jest.fn() } }));

import { GibClient } from "../gibClient";
import { GibTaxpayerService, parseTaxpayer } from "../gibTaxpayerService";

function setup(response: unknown) {
  const client = new GibClient();
  const dispatch = jest.spyOn(client, "dispatch");
  if (response instanceof Error) {
    dispatch.mockRejectedValueOnce(response);
  } else {
    dispatch.mockResolvedValueOnce(response as any);
  }
  return { service: new GibTaxpayerService(client), dispatch };
}

describe("parseTaxpayer", () => {
  it("reads a company (VKN) answer", () => {
    expect(
      parseTaxpayer({ data: { unvan: " ABC GIDA LTD. ŞTİ. ", vergiDairesi: "19 MAYIS" } })
    ).toEqual({ unvan: "ABC GIDA LTD. ŞTİ.", adi: "", soyadi: "", vergiDairesi: "19 MAYIS" });
  });

  it("reads a person (TCKN) answer", () => {
    expect(parseTaxpayer({ data: { adi: "AYŞE", soyadi: "KAYA", vergiDairesi: "" } })).toEqual({
      unvan: "",
      adi: "AYŞE",
      soyadi: "KAYA",
      vergiDairesi: "",
    });
  });

  it("returns null when nothing useful came back", () => {
    expect(parseTaxpayer({ data: null })).toBeNull();
    expect(parseTaxpayer({ data: { unvan: "", adi: "", soyadi: "" } })).toBeNull();
    expect(parseTaxpayer(undefined)).toBeNull();
  });
});

describe("GibTaxpayerService.lookup", () => {
  it("sends the number to the portal's lookup command", async () => {
    const { service, dispatch } = setup({ data: { unvan: "X A.Ş.", vergiDairesi: "Y" } });

    await expect(service.lookup("1234567890")).resolves.toMatchObject({ unvan: "X A.Ş." });
    expect(dispatch).toHaveBeenCalledWith(
      "SICIL_VEYA_MERNISTEN_BILGILERI_GETIR",
      "RG_BASITFATURA",
      { vknTcknn: "1234567890" }
    );
  });

  it("skips invalid numbers and the anonymous consumer TCKN", async () => {
    const { service, dispatch } = setup({ data: {} });

    await expect(service.lookup("123")).resolves.toBeNull();
    await expect(service.lookup("11111111111")).resolves.toBeNull();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("returns null instead of throwing when the portal fails", async () => {
    const { service } = setup(new Error("network"));
    await expect(service.lookup("12345678901")).resolves.toBeNull();
  });
});
