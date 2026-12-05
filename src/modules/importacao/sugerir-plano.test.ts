import { describe, expect, it } from "vitest";
import { sugerirPlano } from "./sugerir-plano";

const planos = [
  { id: "d1", rotulo: "Bradesco Bradesco Dental DOC 1" },
  { id: "d3", rotulo: "Bradesco Bradesco Dental DOC 3" },
  { id: "pb", rotulo: "Porto Seguro Porto Odonto Bronze 10" },
  { id: "po", rotulo: "Porto Seguro Porto Odonto Ouro 10" },
  { id: "amil", rotulo: "Amil Amil 400" },
];

describe("sugerirPlano", () => {
  it("casa a aba com o plano pelo nome", () => {
    expect(
      sugerirPlano({ nome: "BRADESCO DOC 3", titulo: "LAYOUT BRADESCO ODONTO DOC 3" }, planos),
    ).toBe("d3");
    expect(
      sugerirPlano({ nome: "BRADESCO  DOC 1", titulo: "LAYOUT BRADESCO ODONTO DOC 1" }, planos),
    ).toBe("d1");
    expect(
      sugerirPlano({ nome: "PORTO OURO 10", titulo: "LAYOUT PORTO ODONTO  OURO" }, planos),
    ).toBe("po");
    expect(
      sugerirPlano({ nome: "PORTO BRONZE 10", titulo: "LAYOURT PORTO ODONTO BRONZE" }, planos),
    ).toBe("pb");
  });

  it("DOC com número diferente do plano não é sugerido", () => {
    const so = [
      { id: "x", rotulo: "Bradesco Dental DOC WHITE" },
      { id: "y", rotulo: "Bradesco Dental Padrão Doc 1" },
    ];
    expect(
      sugerirPlano({ nome: "BRADESCO DOC 3", titulo: "LAYOUT BRADESCO ODONTO DOC 3" }, so),
    ).toBeNull();
    expect(sugerirPlano({ nome: "BRADESCO DOC 1", titulo: null }, so)).toBe("y");
  });

  it("usa o código do plano quando o número do DOC só aparece nele", () => {
    const reais = [
      { id: "top", rotulo: "Bradesco Dental Bradesco Dental Premium Top bradesco-dental-doc-3" },
      { id: "p1", rotulo: "Bradesco Dental Bradesco Dental Padrão Doc 1 bradesco-dental-doc-1" },
      { id: "w", rotulo: "Bradesco Dental DOC WHITE 501.398/25-4" },
    ];
    expect(
      sugerirPlano({ nome: "BRADESCO DOC 3", titulo: "LAYOUT BRADESCO ODONTO DOC 3" }, reais),
    ).toBe("top");
    expect(
      sugerirPlano({ nome: "BRADESCO  DOC 1", titulo: "LAYOUT BRADESCO ODONTO DOC 1" }, reais),
    ).toBe("p1");
  });

  it("não chuta quando nada combina o suficiente", () => {
    expect(sugerirPlano({ nome: "VIGÊNCIA", titulo: "VIGÊNCIA BRADESCO" }, planos)).toBeNull();
    expect(sugerirPlano({ nome: "OUTRA", titulo: null }, planos)).toBeNull();
  });
});
