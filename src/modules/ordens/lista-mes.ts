import { asc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { clientes, ordens, planos } from "@/db/schema";
import { requireAdmin } from "@/lib/require-admin";

import { competenciaDaOrdem } from "./cobranca-mes";
import type { MetodoPagamento } from "./edicao-lote";

export interface CobrancaListada {
  ordemId: string;
  numero: number;
  status: string;
  cliente: string;
  plano: string;
  valor: number;
  vencimentoPagamento: string | null;
  expiraEm: string;
  formasPagamento: MetodoPagamento[];
}

/** Orders of the month, plus every month that has orders (newest first). Default: the newest. */
export async function listarCobrancasDoMes(pedido: string | null) {
  await requireAdmin();
  const linhas = await db
    .select({ ordem: ordens, cliente: clientes.nome, plano: planos.nome })
    .from(ordens)
    .innerJoin(clientes, eq(clientes.id, ordens.clienteId))
    .innerJoin(planos, eq(planos.id, ordens.planoId))
    .orderBy(asc(clientes.nome), asc(ordens.numero));
  const comMes = linhas.map((linha) => ({ ...linha, mes: competenciaDaOrdem(linha.ordem) }));
  const meses = [...new Set(comMes.map((linha) => linha.mes))].sort().reverse();
  const mes = pedido && meses.includes(pedido) ? pedido : (meses[0] ?? null);
  const cobrancas: CobrancaListada[] = comMes
    .filter((linha) => linha.mes === mes)
    .map(({ ordem, cliente, plano }) => ({
      ordemId: ordem.id,
      numero: ordem.numero,
      status: ordem.status,
      cliente,
      plano,
      valor: ordem.valorCobrado,
      vencimentoPagamento: ordem.vencimentoPagamento,
      expiraEm: ordem.expiraEm.toISOString(),
      formasPagamento: ordem.formasPagamento,
    }));
  return { mes, meses, cobrancas };
}
