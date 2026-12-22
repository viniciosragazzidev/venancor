import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/require-admin";
import { MES_ISO, mesDe, nomeMes, somarMeses } from "@/modules/ordens/cobranca-mes";
import { preverCobrancasDoMes } from "@/modules/ordens/cobranca-mes-servidor";

import { GerarMes } from "./gerar-mes";

export const metadata: Metadata = {
  title: "Gerar cobranças do mês",
};

export default async function GerarMesPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  await requireAdmin();
  const { mes: pedido } = await searchParams;
  const atual = mesDe(new Date());
  const opcoes = [atual, somarMeses(atual, 1)];
  const mes =
    typeof pedido === "string" && MES_ISO.test(pedido) && opcoes.includes(pedido)
      ? pedido
      : opcoes[1];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Gerar cobranças do mês"
        description={`Cria uma ordem de ${nomeMes(mes)} para cada cliente que pagou ${nomeMes(somarMeses(mes, -1))}, com o mesmo plano, dependentes e mensalidade. Nada é enviado ao cliente.`}
      />
      <GerarMes key={mes} mes={mes} opcoes={opcoes} cobrancas={await preverCobrancasDoMes(mes)} />
    </div>
  );
}
