import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/page-header";
import { listarCobrancasWhatsApp } from "@/modules/ordens/cobranca-whatsapp";

import { ListaWhatsApp } from "./lista-whatsapp";

export const metadata: Metadata = {
  title: "Cobrar no WhatsApp",
};

export default async function CobrarWhatsAppPage() {
  const cobrancas = await listarCobrancasWhatsApp();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Cobrar no WhatsApp"
        description="Todas as propostas ainda não pagas. Clique em cada cliente para abrir o WhatsApp com a mensagem pronta, com o link e o prazo."
      />
      <ListaWhatsApp cobrancas={cobrancas} />
    </div>
  );
}
