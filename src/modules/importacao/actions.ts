"use server";

import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { clientes, operadoras, planos } from "@/db/schema";
import { requireAdmin } from "@/lib/require-admin";
import { ErroNegocio, executarAcaoPainel, type ResultadoAcao } from "@/lib/resultado-acao";
import { importarFamilias, type ImportacaoInput, type ResultadoFamilia } from "./executar";
import { lerXlsx } from "./ler-xlsx";
import { analisarAbas, type AbaAnalisada } from "./planilha";
import { sugerirPlano } from "./sugerir-plano";

const TAMANHO_MAXIMO = 5 * 1024 * 1024;

export interface AnaliseImportacao {
  arquivo: string;
  planos: Array<{ id: string; rotulo: string }>;
  abas: Array<AbaAnalisada & { planoSugeridoId: string | null; cpfsJaCadastrados: string[] }>;
}

/** Lê o .xlsx e devolve a prévia (nada é gravado). */
export async function analisarPlanilha(
  formData: FormData,
): Promise<ResultadoAcao<AnaliseImportacao>> {
  await requireAdmin();
  return executarAcaoPainel("painel.importacao.analisar", async () => {
    const arquivo = formData.get("arquivo");
    if (!(arquivo instanceof File) || arquivo.size === 0)
      throw new ErroNegocio("Escolha o arquivo .xlsx.");
    if (!/\.xlsx$/i.test(arquivo.name))
      throw new ErroNegocio("O arquivo precisa ser .xlsx (Excel).");
    if (arquivo.size > TAMANHO_MAXIMO)
      throw new ErroNegocio("Arquivo grande demais (máximo 5 MB).");

    let abas;
    try {
      abas = analisarAbas(await lerXlsx(await arquivo.arrayBuffer()));
    } catch {
      throw new ErroNegocio("Não consegui ler o arquivo. Confirme que é um .xlsx válido.");
    }

    const planosAtivos = await db
      .select({
        id: planos.id,
        nome: planos.nome,
        codigo: planos.codigo,
        operadora: operadoras.nome,
      })
      .from(planos)
      .innerJoin(operadoras, eq(operadoras.id, planos.operadoraId))
      .where(eq(planos.ativo, true))
      .orderBy(asc(operadoras.nome), asc(planos.nome));
    const opcoes = planosAtivos.map((p) => ({ id: p.id, rotulo: `${p.operadora} · ${p.nome}` }));

    const cpfs = [...new Set(abas.flatMap((a) => a.familias.map((f) => f.titular.cpf)))];
    const cadastrados = new Set<string>();
    for (let i = 0; i < cpfs.length; i += 500) {
      const lote = await db
        .select({ cpf: clientes.cpf })
        .from(clientes)
        .where(inArray(clientes.cpf, cpfs.slice(i, i + 500)));
      lote.forEach((c) => cadastrados.add(c.cpf));
    }

    return {
      arquivo: arquivo.name,
      planos: opcoes,
      abas: abas.map((aba) => ({
        ...aba,
        planoSugeridoId: sugerirPlano(
          aba,
          planosAtivos.map((p) => ({ id: p.id, rotulo: `${p.operadora} ${p.nome} ${p.codigo}` })),
        ),
        cpfsJaCadastrados: aba.familias
          .map((f) => f.titular.cpf)
          .filter((cpf) => cadastrados.has(cpf)),
      })),
    };
  });
}

/** Cria clientes, dependentes e ordens (links de pagamento) de um bloco de famílias. */
export async function importarBloco(
  entrada: ImportacaoInput,
): Promise<ResultadoAcao<ResultadoFamilia[]>> {
  const admin = await requireAdmin();
  return executarAcaoPainel("painel.importacao.importar", () =>
    importarFamilias(entrada, admin.id),
  );
}

export type { ResultadoFamilia };
