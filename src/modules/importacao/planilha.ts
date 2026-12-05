import { cpfValido } from "@/lib/validators";

/**
 * Parser (puro) da planilha de base da operadora: uma aba por produto, cabeçalho NOME / CPF /
 * NASCIMENTO / MÃE / TELEFONE / EMAIL / VALOR, titulares seguidos dos seus dependentes.
 * Não toca em banco nem em arquivo: recebe as células já lidas (ver ler-xlsx.ts).
 */

export type CelulaBruta = unknown;
export interface AbaBruta {
  nome: string;
  /** linhas[0] = linha 1 da aba; cada linha é indexada por coluna (A = 0). */
  linhas: CelulaBruta[][];
}

export type Parentesco = "conjuge" | "filho" | "pai_mae" | "outro";

export interface PessoaPlanilha {
  linha: number;
  nome: string;
  cpf: string;
  nascimento: string | null;
  nomeMae: string | null;
  /** E.164 (+55...), ou null quando ausente/inválido. */
  telefone: string | null;
  email: string | null;
  valorCentavos: number;
}

export interface FamiliaPlanilha {
  aba: string;
  titular: PessoaPlanilha;
  dependentes: Array<PessoaPlanilha & { parentesco: Parentesco }>;
  /** Soma do VALOR do titular e dos dependentes (centavos). */
  valorTotalCentavos: number;
  avisos: string[];
  /** Com erro, a família não pode ser importada até a planilha ser corrigida. */
  erros: string[];
}

export interface AbaAnalisada {
  nome: string;
  titulo: string | null;
  cabecalhoEncontrado: boolean;
  familias: FamiliaPlanilha[];
  ignoradas: Array<{ linha: number; motivo: string }>;
}

const MESES = [
  "JANEIRO",
  "FEVEREIRO",
  "MARCO",
  "ABRIL",
  "MAIO",
  "JUNHO",
  "JULHO",
  "AGOSTO",
  "SETEMBRO",
  "OUTUBRO",
  "NOVEMBRO",
  "DEZEMBRO",
];

export function normalizar(valor: unknown): string {
  return texto(valor)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

function texto(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (valor instanceof Date) return valor.toISOString();
  return String(valor).replace(/\s+/g, " ").trim();
}

function digitos(valor: unknown): string {
  return texto(valor).replace(/\D/g, "");
}

function excelParaIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1) return null;
  const data = new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86_400_000);
  return data.toISOString().slice(0, 10);
}

export function lerData(valor: unknown, hoje = new Date()): string | null {
  let iso: string | null = null;
  if (valor instanceof Date)
    iso = Number.isNaN(valor.getTime()) ? null : valor.toISOString().slice(0, 10);
  else if (typeof valor === "number") iso = excelParaIso(valor);
  else {
    const t = texto(valor);
    const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
    if (br) iso = `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
    else if (/^\d{4}-\d{2}-\d{2}/.test(t)) iso = t.slice(0, 10);
    else if (/^\d{5}$/.test(t)) iso = excelParaIso(Number(t));
  }
  if (!iso) return null;
  const ano = Number(iso.slice(0, 4));
  if (ano < 1900 || iso > hoje.toISOString().slice(0, 10)) return null;
  const confere = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(confere.getTime()) || confere.toISOString().slice(0, 10) !== iso ? null : iso;
}

/** "21 97182-9783", "(21) 99062-3108", "+55 21 ..." → "+5521971829783". */
export function lerTelefone(valor: unknown): string | null {
  let d = digitos(valor);
  if (d.length === 12 || d.length === 13) {
    if (d.startsWith("55")) d = d.slice(2);
  }
  if (d.length !== 10 && d.length !== 11) return null;
  if (d.startsWith("0")) return null;
  // Celular tem 9 depois do DDD; fixo (10 dígitos) começa em 2-5.
  if (d.length === 11 && d[2] !== "9") return null;
  return `+55${d}`;
}

export function lerValor(valor: unknown): number {
  if (typeof valor === "number") return Math.round(valor * 100);
  const t = texto(valor).replace(/[^\d,.-]/g, "");
  if (!t) return 0;
  const normal = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const numero = Number(normal);
  return Number.isFinite(numero) ? Math.round(numero * 100) : 0;
}

function lerEmail(valor: unknown): string | null {
  const e = texto(valor).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

interface Colunas {
  linhaCabecalho: number;
  data: number;
  nome: number;
  cpf: number;
  nascimento: number;
  mae: number;
  telefone: number;
  email: number;
  valor: number;
}

function acharColunas(linhas: CelulaBruta[][]): Colunas | null {
  for (let i = 0; i < Math.min(linhas.length, 15); i += 1) {
    const cabecalho = (linhas[i] ?? []).map(normalizar);
    const cpf = cabecalho.findIndex((c) => c === "CPF");
    const nome = cabecalho.findIndex(
      (c) => c === "NOME" || c.startsWith("NOME COMPLETO") || c === "NOME DO BENEFICIARIO",
    );
    if (cpf < 0 || nome < 0) continue;
    const achar = (teste: (c: string) => boolean) => cabecalho.findIndex(teste);
    return {
      linhaCabecalho: i,
      data: 0,
      nome,
      cpf,
      nascimento: achar((c) => c.startsWith("NASC")),
      mae: achar((c) => c.includes("MAE")),
      telefone: achar((c) => c.includes("TELEFONE") || c.includes("CELULAR")),
      email: achar((c) => c.includes("EMAIL") || c.includes("E-MAIL")),
      valor: achar((c) => c.startsWith("VALOR")),
    };
  }
  return null;
}

function parentescoDe(marca: string, nomeMae: string | null, nomeTitular: string): Parentesco {
  const m = normalizar(marca);
  if (/FILH/.test(m)) return "filho";
  if (/CONJUGE|ESPOS|MARIDO|COMPANHEIR/.test(m)) return "conjuge";
  if (/\b(PAI|MAE)\b/.test(m)) return "pai_mae";
  if (nomeMae && normalizar(nomeMae) === normalizar(nomeTitular)) return "filho";
  return "outro";
}

export function analisarAbas(abas: AbaBruta[], hoje = new Date()): AbaAnalisada[] {
  const analisadas = abas.map((aba) => analisarAba(aba, hoje));
  // CPF de titular repetido entre abas/linhas: só avisa (a mesma pessoa pode estar em dois produtos).
  const vistos = new Map<string, string>();
  for (const aba of analisadas) {
    for (const familia of aba.familias) {
      const onde = `${aba.nome}, linha ${familia.titular.linha}`;
      const anterior = vistos.get(familia.titular.cpf);
      if (anterior) familia.avisos.push(`CPF também aparece em ${anterior}.`);
      else vistos.set(familia.titular.cpf, onde);
    }
  }
  return analisadas;
}

function analisarAba(aba: AbaBruta, hoje: Date): AbaAnalisada {
  const resultado: AbaAnalisada = {
    nome: aba.nome,
    titulo: null,
    cabecalhoEncontrado: false,
    familias: [],
    ignoradas: [],
  };
  const colunas = acharColunas(aba.linhas);
  const primeiraLinha = (aba.linhas[0] ?? []).map(texto).filter(Boolean);
  resultado.titulo = primeiraLinha[0] ?? null;
  if (!colunas) return resultado;
  resultado.cabecalhoEncontrado = true;

  const celula = (linha: CelulaBruta[], coluna: number) =>
    coluna >= 0 ? linha[coluna] : undefined;
  const colunaObs = Math.max(colunas.valor, colunas.email, colunas.telefone) + 1;
  let atual: FamiliaPlanilha | null = null;
  let cancelada = false;

  for (let i = colunas.linhaCabecalho + 1; i < aba.linhas.length; i += 1) {
    const linha = aba.linhas[i] ?? [];
    const numero = i + 1;
    const nome = texto(celula(linha, colunas.nome));
    if (!nome) continue;
    const cpfBruto = texto(celula(linha, colunas.cpf));
    if (!digitos(cpfBruto)) {
      if (!MESES.includes(normalizar(nome)))
        resultado.ignoradas.push({ linha: numero, motivo: "Sem CPF" });
      continue;
    }

    const telefoneBruto = texto(celula(linha, colunas.telefone));
    const emailBruto = texto(celula(linha, colunas.email));
    const marcaDep = /^DEP/i.test(telefoneBruto)
      ? telefoneBruto
      : /^DEP/i.test(emailBruto)
        ? emailBruto
        : "";
    const semContato = !telefoneBruto && !emailBruto;
    const ehDependente = Boolean(marcaDep) || (semContato && atual !== null);

    const nomeMae = texto(celula(linha, colunas.mae)) || null;
    const pessoa: PessoaPlanilha = {
      linha: numero,
      nome,
      cpf: digitos(cpfBruto),
      nascimento: lerData(celula(linha, colunas.nascimento), hoje),
      nomeMae,
      telefone: lerTelefone(telefoneBruto),
      email: lerEmail(emailBruto),
      valorCentavos: lerValor(celula(linha, colunas.valor)),
    };
    const marcaLinha = `${texto(linha[colunas.data])} ${texto(linha[colunaObs])}`;

    if (ehDependente) {
      if (cancelada) continue;
      if (!atual) {
        resultado.ignoradas.push({ linha: numero, motivo: "Dependente sem titular acima" });
        continue;
      }
      atual.dependentes.push({
        ...pessoa,
        parentesco: parentescoDe(marcaDep, nomeMae, atual.titular.nome),
      });
      atual.valorTotalCentavos += pessoa.valorCentavos;
      validarPessoa(atual, pessoa, `Dependente ${nome}`, false);
      continue;
    }

    cancelada = /CANCEL/i.test(marcaLinha);
    if (cancelada) {
      atual = null;
      resultado.ignoradas.push({
        linha: numero,
        motivo: `Marcado como cancelado na planilha (${nome})`,
      });
      continue;
    }
    atual = {
      aba: aba.nome,
      titular: pessoa,
      dependentes: [],
      valorTotalCentavos: pessoa.valorCentavos,
      avisos: [],
      erros: [],
    };
    validarPessoa(atual, pessoa, "Titular", true);
    resultado.familias.push(atual);
  }

  for (const familia of resultado.familias) {
    if (familia.valorTotalCentavos <= 0) familia.erros.push("Sem VALOR na planilha.");
  }
  return resultado;
}

function validarPessoa(
  familia: FamiliaPlanilha,
  pessoa: PessoaPlanilha,
  rotulo: string,
  titular: boolean,
) {
  if (pessoa.nome.length < 3)
    familia.erros.push(`${rotulo}: nome inválido (linha ${pessoa.linha}).`);
  if (!cpfValido(pessoa.cpf))
    familia.erros.push(`${rotulo}: CPF inválido (linha ${pessoa.linha}).`);
  if (!pessoa.nascimento)
    familia.erros.push(`${rotulo}: nascimento inválido (linha ${pessoa.linha}).`);
  if (titular) {
    if (!pessoa.telefone)
      familia.erros.push(`${rotulo}: telefone inválido (linha ${pessoa.linha}).`);
    if (!pessoa.email) familia.erros.push(`${rotulo}: e-mail inválido (linha ${pessoa.linha}).`);
  }
}
