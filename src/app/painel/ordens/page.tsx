import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlusIcon, ListChecksIcon, MessageCircleIcon } from "lucide-react";

import { AtualizacaoAoVivo } from "@/components/admin/atualizacao-ao-vivo";
import { PageHeader } from "@/components/admin/page-header";
import { PollingAsaas } from "@/components/admin/polling-asaas";
import { Button } from "@/components/ui/button";
import { listarClientes } from "@/modules/clientes/actions";
import { listarContratoModelos } from "@/modules/contratos/actions";
import { listarResumoLembretes } from "@/modules/lembretes/actions";
import { listarOrdens } from "@/modules/ordens/actions";
import { listarOrdemModelos } from "@/modules/ordens/modelos-actions";
import { listarPlanos } from "@/modules/planos/actions";

import { OrdensTabela } from "./ordens-tabela";

export const metadata: Metadata = {
  title: "Ordens",
};

/** Request time, read once per render so every row agrees ("aberto há 2 h"). */
function instanteAtual() {
  return Date.now();
}

export default async function OrdensPage() {
  const [ordens, clientes, planos, modelos, contratos, lembretes] = await Promise.all([
    listarOrdens(),
    listarClientes(),
    listarPlanos(),
    listarOrdemModelos(),
    listarContratoModelos(),
    listarResumoLembretes(),
  ]);
  const agora = instanteAtual();
  return (
    <div className="flex flex-col gap-6">
      <AtualizacaoAoVivo intervaloMs={30_000} />
      <PollingAsaas
        ativo={
          (process.env.PAYMENT_PROVIDER ?? "fake") === "asaas" &&
          process.env.ASAAS_ENV !== "production"
        }
      />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title="Ordens"
          description="Propostas criadas para os clientes, com status e link de pagamento."
        />
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            className="h-12 rounded-full px-6"
            render={<Link href="/painel/ordens/cobrancas" />}
            nativeButton={false}
          >
            <ListChecksIcon aria-hidden strokeWidth={1.5} />
            Cobranças do mês
          </Button>
          <Button
            variant="outline"
            className="h-12 rounded-full px-6"
            render={<Link href="/painel/ordens/gerar-mes" />}
            nativeButton={false}
          >
            <CalendarPlusIcon aria-hidden strokeWidth={1.5} />
            Gerar cobranças do mês
          </Button>
          <Button
            variant="outline"
            className="h-12 rounded-full px-6"
            render={<Link href="/painel/ordens/whatsapp" />}
            nativeButton={false}
          >
            <MessageCircleIcon aria-hidden strokeWidth={1.5} />
            Cobrar no WhatsApp
          </Button>
        </div>
      </div>
      <OrdensTabela
        ordens={ordens}
        clientes={clientes}
        planos={planos}
        modelos={modelos}
        contratos={contratos.map(({ id, nome, planoId, ativo }) => ({ id, nome, planoId, ativo }))}
        lembretes={lembretes}
        agora={agora}
      />
    </div>
  );
}
