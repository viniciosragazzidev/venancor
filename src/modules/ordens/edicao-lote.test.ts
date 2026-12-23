import { describe, expect, it } from "vitest";

import { cobrancaFicaDesatualizada, erroDaEdicao, linkVenceAntes } from "./edicao-lote";

const agora = new Date("2026-12-23T15:00:00Z");
const ordem = {
  expiraEm: new Date("2027-01-30T23:59:59-03:00"),
  vencimentoPagamento: "2027-01-09",
};

describe("edição em lote", () => {
  it("exige um campo e valida cada um", () => {
    expect(erroDaEdicao({}, agora)).toMatch(/pelo menos um campo/);
    expect(erroDaEdicao({ vencimento: "" }, agora)).toMatch(/data de pagamento/);
    expect(erroDaEdicao({ vencimento: "2026-12-22" }, agora)).toMatch(/antes de hoje/);
    expect(erroDaEdicao({ linkAte: "" }, agora)).toMatch(/expiração/);
    expect(erroDaEdicao({ formasPagamento: [] }, agora)).toMatch(/forma de pagamento/);
    expect(erroDaEdicao({ vencimento: "2027-01-15" }, agora)).toBeNull();
    expect(erroDaEdicao({ formasPagamento: ["pix"] }, agora)).toBeNull();
  });

  it("aceita link acima de 30 dias, mas não antes do pagamento", () => {
    expect(erroDaEdicao({ linkAte: "2027-02-10" }, agora)).toBeNull();
    expect(erroDaEdicao({ vencimento: "2027-01-15", linkAte: "2027-01-10" }, agora)).toMatch(
      /pelo menos até/,
    );
  });

  it("aponta a ordem cujo link venceria antes do pagamento", () => {
    expect(linkVenceAntes(ordem, { vencimento: "2027-01-30" }, agora)).toBe(false);
    expect(linkVenceAntes(ordem, { vencimento: "2027-01-31" }, agora)).toBe(true);
    expect(linkVenceAntes(ordem, { vencimento: "2027-01-31", linkAte: "2027-02-05" }, agora)).toBe(
      false,
    );
    expect(linkVenceAntes(ordem, { linkAte: "2027-01-05" }, agora)).toBe(true);
    const antiga = { ...ordem, vencimentoPagamento: "2026-12-20" };
    expect(linkVenceAntes(antiga, { linkAte: "2027-01-05" }, agora)).toBe(false);
    expect(linkVenceAntes(antiga, { formasPagamento: ["pix"] }, agora)).toBe(false);
  });

  it("só cancela o Pix/boleto que ficou diferente", () => {
    const pix = { vencimento: "2027-01-09", metodo: "pix" };
    expect(cobrancaFicaDesatualizada(pix, { linkAte: "2027-02-05" })).toBe(false);
    expect(cobrancaFicaDesatualizada(pix, { vencimento: "2027-01-09" })).toBe(false);
    expect(cobrancaFicaDesatualizada(pix, { vencimento: "2027-01-15" })).toBe(true);
    expect(cobrancaFicaDesatualizada(pix, { formasPagamento: ["boleto"] })).toBe(true);
    expect(cobrancaFicaDesatualizada(pix, { formasPagamento: ["pix"] })).toBe(false);
  });
});
