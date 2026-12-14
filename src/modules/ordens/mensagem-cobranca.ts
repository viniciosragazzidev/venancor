import { mensagemPropostaWhatsApp } from "./mensagem-whatsapp";

/** "2026-12-20" → "20/12". */
function diaMes(dataIso: string) {
  const [, mes, dia] = dataIso.split("-");
  return `${dia}/${mes}`;
}

/**
 * The usual proposal message plus the payment deadline (14/12/2026: clients thought they only had
 * to pay next month). The deadline goes right before "Qualquer dúvida…".
 */
export function mensagemCobrancaWhatsApp(
  dados: Parameters<typeof mensagemPropostaWhatsApp>[0] & { pagarAte: string | null },
) {
  const { pagarAte, ...proposta } = dados;
  const linhas = mensagemPropostaWhatsApp(proposta).split("\n");
  if (!pagarAte) return linhas.join("\n");
  const fim = linhas.length - 1;
  return [
    ...linhas.slice(0, fim),
    `O prazo para pagamento é até *${diaMes(pagarAte)}*.`,
    "",
    linhas[fim],
  ].join("\n");
}
