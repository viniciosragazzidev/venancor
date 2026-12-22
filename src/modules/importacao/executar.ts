import { and, eq, gte, isNull, notInArray, or } from "drizzle-orm";
import { z } from "zod";
import { formatarCentavos } from "@/components/admin/format";
import { db } from "@/db/client";
import { clientes, dependentes, metodoPagamento, ordens, parentesco, planos } from "@/db/schema";
import { cpfSchema, e164Schema } from "@/lib/validators";
import {
  erroEhInesperado,
  ErroNegocio,
  mensagemParaPainel,
  registrarErroInesperado,
} from "@/lib/resultado-acao";
import { mesDe } from "@/modules/ordens/cobranca-mes";
import { criarOrdemComo } from "@/modules/ordens/criar";
import { linkWhatsApp, mensagemPropostaWhatsApp } from "@/modules/ordens/mensagem-whatsapp";

export const MAX_FAMILIAS_POR_CHAMADA = 15;

/** Início do mês corrente em Brasília (UTC-3): a cobrança é mensal, então só pula quem já tem a deste mês. */
function inicioDoMes() {
  const agora = new Date(Date.now() - 3 * 3_600_000);
  return new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1, 3));
}

const texto = z.string().trim().min(1).max(160);
const dataIso = z.iso.date();

const pessoaSchema = z.object({
  nome: texto,
  cpf: cpfSchema,
  nascimento: dataIso,
  nomeMae: z.string().trim().max(160).nullable().optional(),
  valorCentavos: z.int().min(0).max(10_000_000),
});

export const familiaImportacaoSchema = z.object({
  titular: pessoaSchema.extend({ email: z.email(), telefone: e164Schema }),
  dependentes: z.array(pessoaSchema.extend({ parentesco: z.enum(parentesco.enumValues) })).max(15),
});

export const importacaoSchema = z.object({
  planoId: z.uuid(),
  opcoes: z.object({
    formasPagamento: z.array(z.enum(metodoPagamento.enumValues)).min(1),
    validadeDias: z.int().min(1).max(30),
    diaVencimento: z.int().min(1).max(28).nullable().optional(),
  }),
  familias: z.array(familiaImportacaoSchema).min(1).max(MAX_FAMILIAS_POR_CHAMADA),
});
export type ImportacaoInput = z.input<typeof importacaoSchema>;

export interface ResultadoFamilia {
  cpf: string;
  nome: string;
  situacao: "criada" | "ja_existia" | "falha";
  ordemNumero?: number;
  valorCentavos?: number;
  link?: string;
  whatsappUrl?: string;
  erro?: string;
}

/**
 * Para cada família: acha ou cria o cliente (por CPF) e os dependentes, e cria UMA ordem com o valor
 * da planilha. Não envia nada ao cliente. Repetir o mesmo arquivo não duplica: quem já tem ordem
 * deste mês (não cancelada/expirada) no mesmo plano é pulado. Cada família é isolada (uma falha não derruba as outras).
 */
export async function importarFamilias(
  entrada: ImportacaoInput,
  adminId: string,
): Promise<ResultadoFamilia[]> {
  const dados = importacaoSchema.parse(entrada);
  const [plano] = await db
    .select({ id: planos.id, nome: planos.nome })
    .from(planos)
    .where(and(eq(planos.id, dados.planoId), eq(planos.ativo, true)))
    .limit(1);
  if (!plano) throw new ErroNegocio("Plano não encontrado ou inativo.");

  const resultados: ResultadoFamilia[] = [];
  for (const familia of dados.familias) {
    const base = { cpf: familia.titular.cpf, nome: familia.titular.nome };
    try {
      resultados.push({ ...base, ...(await importarFamilia(familia, dados, plano.nome, adminId)) });
    } catch (erro) {
      const referencia = erroEhInesperado(erro)
        ? registrarErroInesperado("painel.importacao.familia", erro)
        : undefined;
      resultados.push({
        ...base,
        situacao: "falha",
        erro: mensagemParaPainel(erro, {
          validacao: "campo",
          rotulo: "painel.importacao.familia",
          ...(referencia ? { referencia } : {}),
        }),
      });
    }
  }
  return resultados;
}

async function importarFamilia(
  familia: z.output<typeof familiaImportacaoSchema>,
  dados: z.output<typeof importacaoSchema>,
  nomePlano: string,
  adminId: string,
): Promise<Omit<ResultadoFamilia, "cpf" | "nome">> {
  const { titular } = familia;
  let [cliente] = await db.select().from(clientes).where(eq(clientes.cpf, titular.cpf)).limit(1);
  // Cliente novo assina o contrato antes de pagar; quem já era cadastrado paga direto.
  const exigeAssinatura = !cliente;
  if (!cliente) {
    [cliente] = await db
      .insert(clientes)
      .values({
        nome: titular.nome,
        cpf: titular.cpf,
        nascimento: titular.nascimento,
        email: titular.email,
        whatsapp: titular.telefone,
        nomeMae: titular.nomeMae ?? null,
        criadoPor: adminId,
      })
      .returning();
  }

  const existentes = await db
    .select()
    .from(dependentes)
    .where(eq(dependentes.clienteId, cliente.id));
  const dependenteIds: string[] = [];
  for (const dep of familia.dependentes) {
    const achado = existentes.find((e) => e.cpf === dep.cpf);
    if (achado) {
      dependenteIds.push(achado.id);
      continue;
    }
    const [novo] = await db
      .insert(dependentes)
      .values({
        clienteId: cliente.id,
        nome: dep.nome,
        cpf: dep.cpf,
        nascimento: dep.nascimento,
        parentesco: dep.parentesco,
      })
      .returning({ id: dependentes.id });
    dependenteIds.push(novo.id);
  }

  const [aberta] = await db
    .select({ numero: ordens.numero })
    .from(ordens)
    .where(
      and(
        eq(ordens.clienteId, cliente.id),
        eq(ordens.planoId, dados.planoId),
        notInArray(ordens.status, ["cancelada", "expirada"]),
        // Cobrança gerada antes para este mês conta; a gerada neste mês para o próximo, não.
        or(
          eq(ordens.competencia, mesDe(new Date())),
          and(isNull(ordens.competencia), gte(ordens.criadoEm, inicioDoMes())),
        ),
      ),
    )
    .limit(1);
  if (aberta) return { situacao: "ja_existia", ordemNumero: aberta.numero };

  const total =
    titular.valorCentavos + familia.dependentes.reduce((soma, dep) => soma + dep.valorCentavos, 0);
  if (total <= 0) throw new ErroNegocio("A família não tem valor na planilha.");
  const { ordem, link } = await criarOrdemComo(
    {
      clienteId: cliente.id,
      planoId: dados.planoId,
      dependenteIds,
      valorCobradoTipo: "personalizado",
      valorPersonalizado: total,
      descontoObs: "Valor da planilha de importação",
      formasPagamento: dados.opcoes.formasPagamento,
      validadeDias: dados.opcoes.validadeDias,
      exigeAssinatura,
      diaVencimento: dados.opcoes.diaVencimento ?? null,
    },
    adminId,
  );
  const mensagem = mensagemPropostaWhatsApp({
    nomeCliente: cliente.nome,
    plano: nomePlano,
    valor: formatarCentavos(ordem.valorCobrado),
    formasPagamento: dados.opcoes.formasPagamento,
    link,
    exigeAssinatura,
  });
  return {
    situacao: "criada",
    ordemNumero: ordem.numero,
    valorCentavos: ordem.valorCobrado,
    link,
    whatsappUrl: linkWhatsApp(cliente.whatsapp, mensagem),
  };
}
