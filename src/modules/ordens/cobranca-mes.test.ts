import { describe, expect, it } from "vitest";

import {
  competenciaDaOrdem,
  nomeMes,
  type OrdemOrigem,
  selecionarCobrancasDoMes,
  somarMeses,
  valorDoMes,
} from "./cobranca-mes";

const ordem = (dados: Partial<OrdemOrigem>): OrdemOrigem => ({
  id: String(dados.numero ?? 1),
  numero: 1,
  clienteId: "c1",
  planoId: "p1",
  status: "paga",
  competencia: null,
  criadoEm: new Date("2026-12-05T14:00:00Z"),
  vigenciaInicio: null,
  valorCobradoTipo: "personalizado",
  valorCobrado: 5699,
  valorMensal: 5699,
  desconto: 0,
  ...dados,
});

describe("cobranças do mês", () => {
  it("vira o ano e usa o mês de Brasília", () => {
    expect(somarMeses("2026-12", 1)).toBe("2027-01");
    expect(somarMeses("2027-01", -1)).toBe("2026-12");
    expect(nomeMes("2027-01")).toBe("janeiro de 2027");
    const virada = { competencia: null, criadoEm: new Date("2027-01-01T01:00:00Z") };
    expect(competenciaDaOrdem(virada)).toBe("2026-12");
    expect(competenciaDaOrdem({ ...virada, competencia: "2027-01" })).toBe("2027-01");
  });

  it("não cobra a adesão de novo e mantém o valor combinado", () => {
    expect(valorDoMes(ordem({ valorCobrado: 14799, valorMensal: 15999 }))).toBe(14799);
    expect(
      valorDoMes(
        ordem({
          valorCobradoTipo: "primeira_mensalidade_adesao",
          valorCobrado: 31998,
          valorMensal: 15999,
        }),
      ),
    ).toBe(15999);
    expect(
      valorDoMes(ordem({ valorCobradoTipo: "mensalidade_so", valorMensal: 15999, desconto: 1200 })),
    ).toBe(14799);
  });

  it("só entra quem pagou o mês anterior", () => {
    const r = selecionarCobrancasDoMes(
      [
        ordem({ numero: 1 }),
        ordem({ numero: 2, clienteId: "c2", status: "rascunho" }),
        ordem({ numero: 3, clienteId: "c3", criadoEm: new Date("2026-11-05T14:00:00Z") }),
      ],
      "2027-01",
    );
    expect(r.map((x) => x.origem.numero)).toEqual([1]);
    expect(r[0].jaTem).toBeNull();
  });

  it("marca quem já tem o mês, inclusive mensalidade paga adiantada", () => {
    const adiantada = ordem({ numero: 5, vigenciaInicio: "2027-01-09" });
    expect(selecionarCobrancasDoMes([ordem({}), adiantada], "2027-01")).toEqual([
      { origem: adiantada, jaTem: adiantada },
    ]);
    const gerada = ordem({ numero: 6, status: "rascunho", competencia: "2027-01" });
    expect(selecionarCobrancasDoMes([ordem({}), gerada], "2027-01")[0].jaTem).toBe(gerada);
    const cancelada = { ...gerada, status: "cancelada" };
    expect(selecionarCobrancasDoMes([ordem({}), cancelada], "2027-01")[0].jaTem).toBeNull();
  });

  it("quem pagou só a adesão com vigência no mês ainda deve a mensalidade", () => {
    const adesao = ordem({ valorCobradoTipo: "adesao_so", vigenciaInicio: "2027-01-10" });
    expect(selecionarCobrancasDoMes([adesao], "2027-01")[0].jaTem).toBeNull();
  });
});
