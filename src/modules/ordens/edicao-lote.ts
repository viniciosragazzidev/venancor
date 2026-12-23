/**
 * Bulk edit of unpaid orders (23/12/2026): only the fields the admin picked change, the client's
 * link stays the same. Pure: the dialog, the server action and the tests share these rules.
 */
import { LINK_MES_MAX_DIAS } from "./cobranca-mes";
import { fimDoDiaSaoPaulo, hojeSaoPaulo, validarDatasNovoLink } from "./novo-link";

export const MAX_EDICAO_POR_CHAMADA = 10;
export const METODOS_PAGAMENTO = ["pix", "boleto", "cartao"] as const;
export type MetodoPagamento = (typeof METODOS_PAGAMENTO)[number];

/** A missing field is left as it is on each order. Dates are "AAAA-MM-DD" in Brasília. */
export interface EdicaoLote {
  vencimento?: string;
  linkAte?: string;
  formasPagamento?: MetodoPagamento[];
}

export const STATUS_EDITAVEIS = [
  "rascunho",
  "enviada",
  "visualizada",
  "assinada",
  "aguardando_pagamento",
] as const;

export function podeEditar(status: string): boolean {
  return (STATUS_EDITAVEIS as readonly string[]).includes(status);
}

/** Error message, or null when the edit is valid on its own. */
export function erroDaEdicao(edicao: EdicaoLote, agora = new Date()): string | null {
  const { vencimento, linkAte, formasPagamento } = edicao;
  if (vencimento === undefined && linkAte === undefined && formasPagamento === undefined)
    return "Marque pelo menos um campo para alterar.";
  if (vencimento === "") return "Informe a data de pagamento.";
  if (formasPagamento?.length === 0) return "Escolha pelo menos uma forma de pagamento.";
  const datas = validarDatasNovoLink(
    { linkAte: linkAte ?? hojeSaoPaulo(agora), vencimento: vencimento ?? null },
    agora,
    LINK_MES_MAX_DIAS,
  );
  if (!datas.ok) return datas.erro;
  if (vencimento && linkAte && linkAte < vencimento)
    return "O link precisa valer pelo menos até a data de pagamento.";
  return null;
}

/** With these dates the link would stop working before the (still open) payment date. */
export function linkVenceAntes(
  ordem: { expiraEm: Date | string; vencimentoPagamento: string | null },
  edicao: EdicaoLote,
  agora = new Date(),
): boolean {
  if (edicao.vencimento === undefined && edicao.linkAte === undefined) return false;
  const vencimento = edicao.vencimento ?? ordem.vencimentoPagamento;
  if (!vencimento || vencimento < hojeSaoPaulo(agora)) return false;
  const expiraEm = edicao.linkAte ? fimDoDiaSaoPaulo(edicao.linkAte) : new Date(ordem.expiraEm);
  return hojeSaoPaulo(expiraEm) < vencimento;
}

/** A Pix/boleto the client already generated that no longer matches the edited order. */
export function cobrancaFicaDesatualizada(
  cobranca: { vencimento: string | null; metodo: string },
  edicao: EdicaoLote,
): boolean {
  return (
    (edicao.vencimento !== undefined && cobranca.vencimento !== edicao.vencimento) ||
    (edicao.formasPagamento !== undefined &&
      !(edicao.formasPagamento as string[]).includes(cobranca.metodo))
  );
}
