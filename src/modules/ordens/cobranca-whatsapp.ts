import { and, asc, eq, inArray } from "drizzle-orm";

import { formatarCentavos } from "@/components/admin/format";
import { db } from "@/db/client";
import { clientes, ordens, planos } from "@/db/schema";
import { requireAdmin } from "@/lib/require-admin";
import { decifrarToken } from "@/lib/tokens";

import { competenciaDaOrdem } from "./cobranca-mes";
import { urlCliente } from "./link";
import { decidirLinkAtual } from "./link-estavel";
import { mensagemCobrancaWhatsApp } from "./mensagem-cobranca";
import { linkWhatsApp } from "./mensagem-whatsapp";

const STATUS_NAO_PAGOS = [
  "rascunho",
  "enviada",
  "visualizada",
  "assinada",
  "aguardando_pagamento",
] as const;

export interface CobrancaWhatsApp {
  ordemId: string;
  numero: number;
  status: string;
  cliente: string;
  whatsapp: string;
  plano: string;
  valor: string;
  expiraEm: string;
  pagarAte: string | null;
  /** wa.me link with the ready message; null when the order needs action in the panel first. */
  whatsappUrl: string | null;
  motivoSemLink: string | null;
  /** The stored link cannot be read by this server: "Gerar links que faltam" fixes it. */
  linkIlegivel: boolean;
}

/**
 * Unpaid orders with a ready WhatsApp message each (link + payment deadline), for the person who
 * calls the clients one by one. Read-only: it never renews or replaces a link.
 */
export async function listarCobrancasWhatsApp(
  mes: string | null = null,
): Promise<CobrancaWhatsApp[]> {
  await requireAdmin();
  const linhas = await db
    .select({ ordem: ordens, cliente: clientes, plano: { nome: planos.nome } })
    .from(ordens)
    .innerJoin(clientes, eq(clientes.id, ordens.clienteId))
    .innerJoin(planos, eq(planos.id, ordens.planoId))
    .where(and(inArray(ordens.status, [...STATUS_NAO_PAGOS])))
    .orderBy(asc(clientes.nome), asc(ordens.numero));
  const agora = new Date();
  const doMes = mes ? linhas.filter(({ ordem }) => competenciaDaOrdem(ordem) === mes) : linhas;
  return doMes.map(({ ordem, cliente, plano }) => {
    const valor = formatarCentavos(ordem.valorCobrado);
    const base = {
      ordemId: ordem.id,
      numero: ordem.numero,
      status: ordem.status,
      cliente: cliente.nome,
      whatsapp: cliente.whatsapp,
      plano: plano.nome,
      valor,
      expiraEm: ordem.expiraEm.toISOString(),
      pagarAte: ordem.vencimentoPagamento,
    };
    const token = decifrarToken(ordem.tokenCifrado, ordem.tokenHash);
    if (!token)
      return {
        ...base,
        whatsappUrl: null,
        motivoSemLink: "Sem link: use “Gerar links que faltam” no topo da página.",
        linkIlegivel: true,
      };
    if (decidirLinkAtual({ status: ordem.status, expiraEm: ordem.expiraEm, agora }) === "vencido")
      return {
        ...base,
        whatsappUrl: null,
        motivoSemLink: "Link vencido: abra a ordem e use “Gerar novo link”.",
        linkIlegivel: false,
      };
    const mensagem = mensagemCobrancaWhatsApp({
      nomeCliente: cliente.nome,
      plano: plano.nome,
      valor,
      valorSemDesconto:
        ordem.desconto > 0 ? formatarCentavos(ordem.valorCobrado + ordem.desconto) : null,
      formasPagamento: ordem.formasPagamento,
      link: urlCliente(token),
      exigeAssinatura: ordem.exigeAssinatura,
      pagarAte: ordem.vencimentoPagamento,
    });
    return {
      ...base,
      whatsappUrl: linkWhatsApp(cliente.whatsapp, mensagem),
      motivoSemLink: null,
      linkIlegivel: false,
    };
  });
}
