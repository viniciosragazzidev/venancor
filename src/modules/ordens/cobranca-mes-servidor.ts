import { eq, inArray } from "drizzle-orm";

import { db } from "@/db/client";
import { clientes, dependentes, ordemBeneficiarios, ordens, planos } from "@/db/schema";
import { ErroNegocio } from "@/lib/resultado-acao";

import { nomeMes, selecionarCobrancasDoMes, valorDoMes } from "./cobranca-mes";
import { criarOrdemComo } from "./criar";
import { ordemParaDuplicacao } from "./formulario";
import { type ClienteOrdemLote, executarCriacaoOrdensLote } from "./lote";

export interface CobrancaDoMes {
  /** Order of the previous month that is copied. */
  ordemId: string;
  numero: number;
  cliente: string;
  plano: string;
  valor: number;
  valorAnterior: number;
  /** Number of the order that already covers the month: it is not generated again. */
  jaTemNumero: number | null;
}

async function selecionar(mes: string) {
  return selecionarCobrancasDoMes(await db.select().from(ordens), mes);
}

/** Who would get an order for `mes`. Callers check the admin. */
export async function preverCobrancasDoMes(mes: string): Promise<CobrancaDoMes[]> {
  const [selecao, listaClientes, listaPlanos] = await Promise.all([
    selecionar(mes),
    db.select({ id: clientes.id, nome: clientes.nome }).from(clientes),
    db.select({ id: planos.id, nome: planos.nome }).from(planos),
  ]);
  const nomeCliente = new Map(listaClientes.map((c) => [c.id, c.nome]));
  const nomePlano = new Map(listaPlanos.map((p) => [p.id, p.nome]));
  return selecao
    .map(({ origem, jaTem }) => ({
      ordemId: origem.id,
      numero: origem.numero,
      cliente: nomeCliente.get(origem.clienteId) ?? "Cliente",
      plano: nomePlano.get(origem.planoId) ?? "Plano",
      valor: valorDoMes(origem),
      valorAnterior: origem.valorCobrado,
      jaTemNumero: jaTem?.numero ?? null,
    }))
    .sort((a, b) => a.cliente.localeCompare(b.cliente, "pt-BR"));
}

/** Creates the drafts (nothing is sent). Rechecks the selection, so repeating it never duplicates. */
export async function gerarCobrancasDoMesComo(
  dados: { mes: string; ordemIds: string[]; expiraEm: Date; vencimento: string },
  adminId: string,
) {
  const permitidas = new Map(
    (await selecionar(dados.mes)).filter((s) => !s.jaTem).map((s) => [s.origem.id, s.origem]),
  );
  const ids = [...new Set(dados.ordemIds)];
  const nomes = await db
    .select({ id: ordens.id, nome: clientes.nome })
    .from(ordens)
    .innerJoin(clientes, eq(clientes.id, ordens.clienteId))
    .where(inArray(ordens.id, ids));
  const alvo: ClienteOrdemLote[] = nomes;
  return executarCriacaoOrdensLote(alvo, async ({ id }) => {
    const origem = permitidas.get(id);
    if (!origem) throw new ErroNegocio(`Já tem cobrança de ${nomeMes(dados.mes)}.`);
    const [beneficiarios, familia] = await Promise.all([
      db.select().from(ordemBeneficiarios).where(eq(ordemBeneficiarios.ordemId, id)),
      db.select().from(dependentes).where(eq(dependentes.clienteId, origem.clienteId)),
    ]);
    const copia = ordemParaDuplicacao(origem, beneficiarios, familia);
    if (copia.dependenteIds.length !== beneficiarios.filter((b) => !b.titular).length)
      throw new ErroNegocio("Os dependentes mudaram desde a última ordem. Crie esta à mão.");
    const { ordem } = await criarOrdemComo(
      {
        clienteId: copia.clienteId,
        planoId: origem.planoId,
        dependenteIds: copia.dependenteIds,
        contratoModeloId: copia.contratoModeloId ?? undefined,
        valorCobradoTipo: "personalizado",
        valorPersonalizado: valorDoMes(origem),
        descontoObs: `Mensalidade de ${nomeMes(dados.mes)}`,
        formasPagamento: copia.formasPagamento,
        maxParcelas: copia.maxParcelas,
        diaVencimento: origem.diaVencimento,
        // Quem já pagou o mês anterior já contratou: paga direto, sem assinar de novo.
        exigeAssinatura: false,
      },
      adminId,
      undefined,
      {
        competencia: dados.mes,
        expiraEm: dados.expiraEm,
        vencimentoPagamento: dados.vencimento,
      },
    );
    return { ordemId: ordem.id, numero: ordem.numero };
  });
}
