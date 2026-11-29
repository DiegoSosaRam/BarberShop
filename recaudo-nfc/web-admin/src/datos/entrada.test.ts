import { describe, expect, it } from "vitest";
import { normalizarUid, pesosACentavos, sinAcentos } from "./entrada";

describe("pesosACentavos: cómo escribe la gente un monto", () => {
  it.each([
    ["50", 5000], ["50.5", 5050], ["50,5", 5050], ["50,50", 5050], ["$50", 5000], [" 50 ", 5000],
    ["1,100", 110000], ["1,100.50", 110050], ["1.100,50", 110050], ["1.100.000", 110000000],
    ["-20", -2000], ["-$11.00", -1100], ["0.1", 10], ["50 MXN", 5000],
  ])("%s -> %i centavos", (txt, esperado) => expect(pesosACentavos(txt)).toBe(esperado));

  it.each(["", "abc", "1.999", "5O", "12,34,5", "--5", "1e3"])("rechaza %j", (txt) =>
    expect(pesosACentavos(txt)).toBeNull());
});

describe("normalización", () => {
  it("UID copiado de una app lectora", () => expect(normalizarUid("04:a2:3b 1c-5d")).toBe("04A23B1C5D"));
  it("no inventa: una O sigue siendo O", () => expect(normalizarUid("O4A2")).toBe("O4A2"));
  it("búsqueda sin acentos", () => expect(sinAcentos("María JOSÉ Ñúñez")).toBe("maria jose nunez"));
});
