import { describe, expect, it } from "vitest";
import { analisarAbas, lerData, lerTelefone, lerValor, type AbaBruta } from "./planilha";

const HOJE = new Date("2026-12-05T12:00:00Z");
const cab = [
  "MÊS",
  "NOME COMPLETO ",
  "CPF",
  "NASCIMENTO ",
  "NOME DA MÃE",
  "TELEFONE ",
  "EMAIL ",
  "VALOR ",
  "OBS",
];

// CPFs válidos de teste (gerados por algoritmo, não são de pessoas).
const CPF_A = "529.982.247-25";
const CPF_B = "111.444.777-35";
const CPF_C = "123.456.789-09";

function aba(...linhas: unknown[][]): AbaBruta {
  return { nome: "TESTE", linhas: [["", "LAYOUT TESTE"], [], cab, ...linhas] };
}

describe("planilha de base", () => {
  it("agrupa titular e dependentes e soma o valor da família", () => {
    const [resultado] = analisarAbas(
      [
        aba(
          [
            46305,
            "ANA TESTE",
            CPF_A,
            28753,
            "MARIA TESTE",
            "21 97182-9783",
            "ana@teste.com",
            56.99,
            "OK",
          ],
          [null, "BEBE TESTE", CPF_B, "10/05/2020", "ANA TESTE", null, "DEP : FILHO", 56.99],
          [null, "OUTRO TESTE", CPF_C, 30000, "FULANA", "DEP 1", "DEP 1", null],
        ),
      ],
      HOJE,
    );
    expect(resultado.familias).toHaveLength(1);
    const familia = resultado.familias[0];
    expect(familia.erros).toEqual([]);
    expect(familia.titular.telefone).toBe("+5521971829783");
    expect(familia.dependentes.map((d) => d.parentesco)).toEqual(["filho", "outro"]);
    expect(familia.valorTotalCentavos).toBe(11398);
    expect(familia.dependentes[0].nascimento).toBe("2020-05-10");
  });

  it("aceita valor total só na linha do titular", () => {
    const [resultado] = analisarAbas(
      [
        aba(
          [null, "ANA TESTE", CPF_A, 28753, "X", "21 97182-9783", "ana@teste.com", 113.98],
          [null, "BEBE TESTE", CPF_B, 40000, "ANA TESTE", "DEP 1", "DEP 1", null],
        ),
      ],
      HOJE,
    );
    expect(resultado.familias[0].valorTotalCentavos).toBe(11398);
    expect(resultado.familias[0].dependentes[0].parentesco).toBe("filho");
  });

  it("ignora separador de mês, cancelados (com seus dependentes) e linhas sem CPF", () => {
    const [resultado] = analisarAbas(
      [
        aba(
          ["cancela", "CANCELADA TESTE", CPF_A, 28753, "X", "21 97182-9783", "c@teste.com", 56.99],
          [null, "DEP DA CANCELADA", CPF_B, 40000, "CANCELADA TESTE", "DEP 1", "DEP 1", 56.99],
          [null, "NOVEMBRO "],
          [null, "SEM CPF TESTE", "", 30000],
          [null, "ATIVA TESTE", CPF_C, 28753, "X", "21 97182-9783", "a@teste.com", 56.99],
        ),
      ],
      HOJE,
    );
    expect(resultado.familias.map((f) => f.titular.nome)).toEqual(["ATIVA TESTE"]);
    expect(resultado.ignoradas.map((i) => i.motivo)).toEqual([
      "Marcado como cancelado na planilha (CANCELADA TESTE)",
      "Sem CPF",
    ]);
  });

  it("bloqueia a família com CPF, telefone, e-mail, nascimento ou valor inválidos", () => {
    const [resultado] = analisarAbas(
      [aba([null, "RUIM TESTE", "111.111.111-11", "xx", "X", "123", "sem-arroba", null])],
      HOJE,
    );
    const { erros } = resultado.familias[0];
    expect(erros.join(" ")).toMatch(/CPF inválido/);
    expect(erros.join(" ")).toMatch(/nascimento inválido/);
    expect(erros.join(" ")).toMatch(/telefone inválido/);
    expect(erros.join(" ")).toMatch(/e-mail inválido/);
    expect(erros.join(" ")).toMatch(/Sem VALOR/);
  });

  it("avisa CPF repetido entre abas", () => {
    const linha = [null, "ANA TESTE", CPF_A, 28753, "X", "21 97182-9783", "ana@teste.com", 56.99];
    const resultado = analisarAbas(
      [
        { ...aba(linha), nome: "A" },
        { ...aba(linha), nome: "B" },
      ],
      HOJE,
    );
    expect(resultado[1].familias[0].avisos[0]).toMatch(/também aparece em A/);
  });

  it("aba sem cabeçalho não gera famílias", () => {
    const [resultado] = analisarAbas([{ nome: "X", linhas: [["nada"]] }], HOJE);
    expect(resultado.cabecalhoEncontrado).toBe(false);
    expect(resultado.familias).toEqual([]);
  });
});

describe("leitura de células", () => {
  it("datas: serial do Excel, texto dd/mm/aaaa e Date; futuras são inválidas", () => {
    expect(lerData(28753, HOJE)).toBe("1978-09-20");
    expect(lerData("08/12/1984", HOJE)).toBe("1984-12-08");
    expect(lerData(new Date("1990-01-02T00:00:00Z"), HOJE)).toBe("1990-01-02");
    expect(lerData("01/01/2030", HOJE)).toBeNull();
    expect(lerData("", HOJE)).toBeNull();
  });

  it("telefone vira E.164 e rejeita número incompleto", () => {
    expect(lerTelefone("(21) 99062-3108")).toBe("+5521990623108");
    expect(lerTelefone("2198318-0771")).toBe("+5521983180771");
    expect(lerTelefone("+55 21 98254-7214")).toBe("+5521982547214");
    expect(lerTelefone("9999-0000")).toBeNull();
  });

  it("valor aceita número, vírgula e ponto", () => {
    expect(lerValor(56.99)).toBe(5699);
    expect(lerValor("159,99")).toBe(15999);
    expect(lerValor("R$ 1.234,50")).toBe(123450);
    expect(lerValor(null)).toBe(0);
  });
});
