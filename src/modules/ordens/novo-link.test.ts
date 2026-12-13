import { describe, expect, it } from "vitest";

import {
  fimDoDiaSaoPaulo,
  hojeSaoPaulo,
  somarDias,
  validarDatasNovoLink,
  vencimentoDaCobranca,
} from "./novo-link";

// 13/12/2026 22:30 em Brasília = 14/12 01:30 UTC: "hoje" ainda é 13/12.
const agora = new Date("2026-12-14T01:30:00Z");

describe("datas do novo link", () => {
  it("usa o dia de Brasília, não o de UTC", () => {
    expect(hojeSaoPaulo(agora)).toBe("2026-12-13");
  });

  it("soma dias atravessando o mês", () => {
    expect(somarDias("2026-12-28", 7)).toBe("2027-01-04");
  });

  it("o link vale até 23:59:59 do dia escolhido em Brasília", () => {
    expect(fimDoDiaSaoPaulo("2026-12-20").toISOString()).toBe("2026-12-21T02:59:59.000Z");
  });

  it("aceita link e pagamento válidos", () => {
    const r = validarDatasNovoLink({ linkAte: "2026-12-20", vencimento: "2026-12-18" }, agora);
    expect(r).toEqual({
      ok: true,
      expiraEm: fimDoDiaSaoPaulo("2026-12-20"),
      vencimento: "2026-12-18",
    });
  });

  it("pagamento vazio fica automático", () => {
    const r = validarDatasNovoLink({ linkAte: "2026-12-13", vencimento: "" }, agora);
    expect(r.ok && r.vencimento).toBeNull();
  });

  it("recusa datas no passado, longe demais ou inválidas", () => {
    expect(validarDatasNovoLink({ linkAte: "2026-12-12", vencimento: null }, agora).ok).toBe(false);
    expect(validarDatasNovoLink({ linkAte: "2027-01-13", vencimento: null }, agora).ok).toBe(false);
    expect(validarDatasNovoLink({ linkAte: "2026-02-30", vencimento: null }, agora).ok).toBe(false);
    expect(
      validarDatasNovoLink({ linkAte: "2026-12-20", vencimento: "2026-12-12" }, agora).ok,
    ).toBe(false);
    expect(
      validarDatasNovoLink({ linkAte: "2026-12-20", vencimento: "2027-02-12" }, agora).ok,
    ).toBe(false);
  });
});

describe("vencimento da cobrança", () => {
  it("usa a data escolhida enquanto ela não passou", () => {
    expect(vencimentoDaCobranca("2026-12-13", agora).toISOString().slice(0, 10)).toBe("2026-12-13");
  });

  it("sem data, ou com data vencida, cai em 3 dias", () => {
    const tresDias = new Date(agora.getTime() + 3 * 86_400_000).toISOString();
    expect(vencimentoDaCobranca(null, agora).toISOString()).toBe(tresDias);
    expect(vencimentoDaCobranca("2026-12-12", agora).toISOString()).toBe(tresDias);
  });
});
