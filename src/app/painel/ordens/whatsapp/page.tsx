import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { MES_ISO, mesDe, nomeMes, somarMeses } from "@/modules/ordens/cobranca-mes";
import { listarCobrancasWhatsApp } from "@/modules/ordens/cobranca-whatsapp";

import { ListaWhatsApp } from "./lista-whatsapp";

export const metadata: Metadata = {
  title: "Cobrar no WhatsApp",
};

export default async function CobrarWhatsAppPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  const { mes: pedido } = await searchParams;
  const mes = typeof pedido === "string" && MES_ISO.test(pedido) ? pedido : null;
  const cobrancas = await listarCobrancasWhatsApp(mes);
  const atual = mesDe(new Date());
  const filtros = [null, ...new Set([somarMeses(atual, -1), atual, somarMeses(atual, 1)])];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={mes ? `Cobrar no WhatsApp: ${nomeMes(mes)}` : "Cobrar no WhatsApp"}
        description="Propostas ainda não pagas. Clique em cada cliente para abrir o WhatsApp com a mensagem pronta, com o link e o prazo."
      />
      <nav aria-label="Mês da cobrança" className="flex flex-wrap gap-2 print:hidden">
        {filtros.map((filtro) => (
          <Button
            key={filtro ?? "todas"}
            variant={filtro === mes ? "secondary" : "ghost"}
            className="h-10 rounded-full px-5"
            aria-current={filtro === mes ? "page" : undefined}
            nativeButton={false}
            render={<Link href={`/painel/ordens/whatsapp${filtro ? `?mes=${filtro}` : ""}`} />}
          >
            {filtro ? nomeMes(filtro) : "Todas"}
          </Button>
        ))}
      </nav>
      <ListaWhatsApp cobrancas={cobrancas} />
    </div>
  );
}
