/**
 * Rules of "Gerar cobranças do mês" (22/12/2026): who gets next month's order and for how much.
 * Pure: the preview, the server action and the tests share them. Months are "AAAA-MM" in Brasília.
 */
import { hojeSaoPaulo } from "./novo-link";

/** The link may outlive the usual 30 days: January's charges are generated in December. */
export const LINK_MES_MAX_DIAS = 60;
export const MAX_ORDENS_MES_POR_CHAMADA = 10;

export const MES_ISO = /^\d{4}-(0[1-9]|1[0-2])$/;

export function mesDe(data: Date): string {
  return hojeSaoPaulo(data).slice(0, 7);
}

export function somarMeses(mes: string, quantidade: number): string {
  const [ano, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(ano, m - 1 + quantidade, 1)).toISOString().slice(0, 7);
}

/** "2027-01" → "janeiro de 2027". */
export function nomeMes(mes: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${mes}-15T12:00:00Z`));
}

/** The month an order charges for: the one it was generated for, or the month it was created. */
export function competenciaDaOrdem(ordem: { competencia: string | null; criadoEm: Date }): string {
  return ordem.competencia ?? mesDe(ordem.criadoEm);
}

export interface OrdemOrigem {
  id: string;
  numero: number;
  clienteId: string;
  planoId: string;
  status: string;
  competencia: string | null;
  criadoEm: Date;
  vigenciaInicio: string | null;
  valorCobradoTipo: string;
  valorCobrado: number;
  valorMensal: number;
  desconto: number;
}

/** A custom value is the client's monthly price; otherwise the monthly fee, never the adesão again. */
export function valorDoMes(
  ordem: Pick<OrdemOrigem, "valorCobradoTipo" | "valorCobrado" | "valorMensal" | "desconto">,
): number {
  return ordem.valorCobradoTipo === "personalizado"
    ? ordem.valorCobrado
    : ordem.valorMensal - ordem.desconto;
}

/**
 * One entry per client and plan that paid the previous month (its latest paid order). `jaTem` is
 * the order that already covers `mes`: one of that month, or a paid mensalidade whose coverage
 * starts in it (an adesão alone does not cover the month).
 */
export function selecionarCobrancasDoMes<T extends OrdemOrigem>(
  ordens: readonly T[],
  mes: string,
): Array<{ origem: T; jaTem: T | null }> {
  const anterior = somarMeses(mes, -1);
  const chave = (o: OrdemOrigem) => `${o.clienteId}:${o.planoId}`;
  const cobre = new Map<string, T>();
  const origens = new Map<string, T>();
  for (const ordem of ordens) {
    if (["cancelada", "expirada"].includes(ordem.status)) continue;
    const paga = ordem.status === "paga";
    const mesDaOrdem = competenciaDaOrdem(ordem);
    if (
      mesDaOrdem === mes ||
      (paga && ordem.valorCobradoTipo !== "adesao_so" && ordem.vigenciaInicio?.slice(0, 7) === mes)
    )
      cobre.set(chave(ordem), ordem);
    if (!paga || mesDaOrdem !== anterior) continue;
    const atual = origens.get(chave(ordem));
    if (!atual || ordem.numero > atual.numero) origens.set(chave(ordem), ordem);
  }
  return [...origens.values()].map((origem) => ({
    origem,
    jaTem: cobre.get(chave(origem)) ?? null,
  }));
}
