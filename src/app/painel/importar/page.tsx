import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/page-header";

import { ImportadorPlanilha } from "./importador-planilha";

export const metadata: Metadata = {
  title: "Importar planilha",
};

export default function ImportarPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Importar planilha"
        description="Envie o .xlsx da operadora: cadastramos clientes e dependentes, criamos a cobrança de cada um e devolvemos uma planilha com o link de pagamento e o link do WhatsApp já com a mensagem."
      />
      <ImportadorPlanilha />
    </div>
  );
}
