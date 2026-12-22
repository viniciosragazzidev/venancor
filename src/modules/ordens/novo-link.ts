/**
 * Dates chosen by the admin on "Gerar novo link" (13/12/2026): how long the new link lasts and,
 * optionally, the due date of the charge the client generates. Pure (no server imports) so the
 * panel dialog and the server action share the same rules. Dates are "AAAA-MM-DD" in Brasília.
 */

export const VALIDADE_LINK_PADRAO_DIAS = 7;
export const VALIDADE_LINK_MAX_DIAS = 30;
export const VENCIMENTO_MAX_DIAS = 60;
/** Without a chosen due date the charge is due 3 days after the client generates it. */
export const VENCIMENTO_AUTOMATICO_DIAS = 3;

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export function hojeSaoPaulo(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

export function somarDias(dataIso: string, dias: number): string {
  const d = new Date(`${dataIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** 23:59:59 of that day in Brasília (no daylight saving since 2019: always UTC-3). */
export function fimDoDiaSaoPaulo(dataIso: string): Date {
  return new Date(`${dataIso}T23:59:59-03:00`);
}

function dataValida(valor: string): boolean {
  if (!DATA_ISO.test(valor)) return false;
  const d = new Date(`${valor}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

export type DatasNovoLink = { linkAte: string; vencimento: string | null };

export function validarDatasNovoLink(
  datas: DatasNovoLink,
  agora = new Date(),
  linkMaxDias = VALIDADE_LINK_MAX_DIAS,
): { ok: true; expiraEm: Date; vencimento: string | null } | { ok: false; erro: string } {
  const hoje = hojeSaoPaulo(agora);
  if (!dataValida(datas.linkAte))
    return { ok: false, erro: "Informe a data de expiração do link." };
  if (datas.linkAte < hoje)
    return { ok: false, erro: "A expiração do link não pode ser antes de hoje." };
  if (datas.linkAte > somarDias(hoje, linkMaxDias))
    return {
      ok: false,
      erro: `O link pode valer no máximo ${linkMaxDias} dias a partir de hoje.`,
    };
  const vencimento = datas.vencimento?.trim() || null;
  if (vencimento !== null) {
    if (!dataValida(vencimento)) return { ok: false, erro: "A data de pagamento não é válida." };
    if (vencimento < hoje)
      return { ok: false, erro: "A data de pagamento não pode ser antes de hoje." };
    if (vencimento > somarDias(hoje, VENCIMENTO_MAX_DIAS))
      return {
        ok: false,
        erro: `A data de pagamento pode ser no máximo ${VENCIMENTO_MAX_DIAS} dias a partir de hoje.`,
      };
  }
  return { ok: true, expiraEm: fimDoDiaSaoPaulo(datas.linkAte), vencimento };
}

/**
 * Due date of a new charge: the date chosen on the order while it is still today or later;
 * otherwise (none chosen, or it already passed) 3 days from now.
 */
export function vencimentoDaCobranca(vencimentoEscolhido: string | null, agora = new Date()): Date {
  if (vencimentoEscolhido && vencimentoEscolhido >= hojeSaoPaulo(agora))
    return new Date(`${vencimentoEscolhido}T12:00:00Z`);
  return new Date(agora.getTime() + VENCIMENTO_AUTOMATICO_DIAS * 86_400_000);
}
