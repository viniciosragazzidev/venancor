import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlusIcon, MessageCircleIcon } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { nomeMes } from "@/modules/ordens/cobranca-mes";
import { listarCobrancasDoMes } from "@/modules/ordens/lista-mes";

import { ListaCobrancas } from "./lista-cobrancas";

export const metadata: Metadata = {
  title: "Cobranças do mês",
};

export default async function CobrancasPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  const { mes: pedido } = await searchParams;
  const { mes, meses, cobrancas } = await listarCobrancasDoMes(
    typeof pedido === "string" ? pedido : null,
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title={mes ? `Cobranças de ${nomeMes(mes)}` : "Cobranças do mês"}
          description="Selecione as cobranças em aberto para mudar data de pagamento, validade do link ou formas de pagamento de uma vez."
        />
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            className="h-12 rounded-full px-6"
            nativeButton={false}
            render={<Link href="/painel/ordens/gerar-mes" />}
          >
            <CalendarPlusIcon aria-hidden strokeWidth={1.5} />
            Gerar cobranças
          </Button>
          <Button
            variant="outline"
            className="h-12 rounded-full px-6"
            nativeButton={false}
            render={<Link href={`/painel/ordens/whatsapp${mes ? `?mes=${mes}` : ""}`} />}
          >
            <MessageCircleIcon aria-hidden strokeWidth={1.5} />
            WhatsApp e PDF
          </Button>
        </div>
      </div>
      <nav aria-label="Mês da cobrança" className="flex flex-wrap gap-2">
        {meses.map((opcao) => (
          <Button
            key={opcao}
            variant={opcao === mes ? "secondary" : "ghost"}
            className="h-10 rounded-full px-5"
            aria-current={opcao === mes ? "page" : undefined}
            nativeButton={false}
            render={<Link href={`/painel/ordens/cobrancas?mes=${opcao}`} />}
          >
            {nomeMes(opcao)}
          </Button>
        ))}
      </nav>
      <ListaCobrancas key={mes} cobrancas={cobrancas} />
    </div>
  );
}
