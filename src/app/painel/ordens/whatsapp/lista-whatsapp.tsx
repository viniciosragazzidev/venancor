"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClockIcon,
  CheckIcon,
  LinkIcon,
  LoaderCircleIcon,
  MessageCircleIcon,
  PrinterIcon,
} from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { rotuloStatusOrdem } from "@/components/admin/status-ordem";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { valorOuErro } from "@/lib/resultado-acao";
import { atualizarDatasEmMassa, gerarLinksQueFaltam } from "@/modules/ordens/actions";
import type { CobrancaWhatsApp } from "@/modules/ordens/cobranca-whatsapp";
import type { DatasNovoLink } from "@/modules/ordens/novo-link";

import { GerarNovoLinkDialog } from "../[id]/gerar-novo-link-dialog";

const CHAVE_CHAMADOS = "medlink:cobranca-whatsapp:chamados";
const EVENTO_CHAMADOS = "medlink:chamados";

function assinarChamados(aviso: () => void) {
  window.addEventListener("storage", aviso);
  window.addEventListener(EVENTO_CHAMADOS, aviso);
  return () => {
    window.removeEventListener("storage", aviso);
    window.removeEventListener(EVENTO_CHAMADOS, aviso);
  };
}

function lerChamados() {
  return localStorage.getItem(CHAVE_CHAMADOS) ?? "{}";
}

function gravarChamados(valor: string | null) {
  if (valor === null) localStorage.removeItem(CHAVE_CHAMADOS);
  else localStorage.setItem(CHAVE_CHAMADOS, valor);
  window.dispatchEvent(new Event(EVENTO_CHAMADOS));
}

function dataCurta(dataIso: string) {
  return dataIso.slice(0, 10).split("-").reverse().join("/");
}

function dataHoraLink(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}

function telefone(e164: string) {
  const d = e164.replace(/\D/g, "").replace(/^55/, "");
  return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : e164;
}

export function ListaWhatsApp({ cobrancas }: { cobrancas: CobrancaWhatsApp[] }) {
  const router = useRouter();
  const [datasAberto, setDatasAberto] = useState(false);
  const [aberturas, setAberturas] = useState(0);
  const [confirmaLinks, setConfirmaLinks] = useState(false);
  const [gerandoLinks, setGerandoLinks] = useState(false);
  // As ações em massa valem só para o que está na tela (ex.: só janeiro).
  const idsDaLista = cobrancas.map((c) => c.ordemId);
  // "Já chamei" fica só neste navegador: é um apoio para quem está ligando, não um status da ordem.
  const bruto = useSyncExternalStore(assinarChamados, lerChamados, () => "{}");
  const chamados = useMemo<Record<string, true>>(() => {
    try {
      return JSON.parse(bruto);
    } catch {
      return {};
    }
  }, [bruto]);

  function marcarChamado(ordemId: string) {
    gravarChamados(JSON.stringify({ ...chamados, [ordemId]: true }));
  }

  function limparChamados() {
    gravarChamados(null);
  }

  async function atualizarDatas(datas: DatasNovoLink): Promise<boolean> {
    try {
      const { atualizadas, semCancelarCobranca } = valorOuErro(
        await atualizarDatasEmMassa(datas, idsDaLista),
      );
      toast.success(
        `Datas atualizadas em ${atualizadas} proposta(s). Os links continuam os mesmos.`,
      );
      if (semCancelarCobranca.length)
        toast.warning(
          `Não consegui cancelar o Pix/boleto antigo das propostas ${semCancelarCobranca.join(", ")}. Gere um novo link nelas.`,
        );
      router.refresh();
      return true;
    } catch (erro) {
      toast.error(
        erro instanceof Error
          ? erro.message
          : "O servidor não confirmou a atualização. Atualize a página e tente novamente.",
      );
      return false;
    }
  }

  async function gerarFaltantes() {
    setGerandoLinks(true);
    try {
      const geradas = valorOuErro(await gerarLinksQueFaltam(idsDaLista));
      toast.success(`${geradas} link(s) gerado(s). Agora todas têm o botão de WhatsApp.`);
      router.refresh();
    } catch (erro) {
      toast.error(
        erro instanceof Error
          ? erro.message
          : "O servidor não confirmou a geração dos links. Atualize a página e tente novamente.",
      );
    } finally {
      setGerandoLinks(false);
    }
  }

  const comLink = cobrancas.filter((c) => c.whatsappUrl).length;
  const ilegiveis = cobrancas.filter((c) => c.linkIlegivel).length;
  const jaChamados = cobrancas.filter((c) => chamados[c.ordemId]).length;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Button
          className="h-12 rounded-full px-6"
          onClick={() => {
            setAberturas((n) => n + 1);
            setDatasAberto(true);
          }}
          disabled={cobrancas.length === 0}
        >
          <CalendarClockIcon aria-hidden strokeWidth={1.5} />
          Atualizar datas em massa
        </Button>
        {ilegiveis ? (
          <Button
            className="h-12 rounded-full px-6"
            onClick={() => setConfirmaLinks(true)}
            disabled={gerandoLinks}
          >
            {gerandoLinks ? (
              <LoaderCircleIcon aria-hidden className="animate-spin" strokeWidth={1.5} />
            ) : (
              <LinkIcon aria-hidden strokeWidth={1.5} />
            )}
            Gerar links que faltam ({ilegiveis})
          </Button>
        ) : null}
        <Button
          variant="outline"
          className="h-12 rounded-full px-6"
          onClick={() => window.print()}
          disabled={cobrancas.length === 0}
        >
          <PrinterIcon aria-hidden strokeWidth={1.5} />
          Salvar PDF
        </Button>
        <p className="text-sm text-muted-foreground tabular-nums">
          {cobrancas.length} não paga(s) · {jaChamados} já chamada(s)
          {jaChamados ? (
            <>
              {" · "}
              <button type="button" className="underline" onClick={limparChamados}>
                limpar marcações
              </button>
            </>
          ) : null}
        </p>
      </div>

      {comLink < cobrancas.length ? (
        <p className="text-sm text-pretty text-muted-foreground print:hidden">
          {cobrancas.length - comLink} proposta(s) estão sem botão de WhatsApp: o motivo aparece na
          linha.
        </p>
      ) : null}

      <Card className="rounded-3xl print:rounded-none print:border-0 print:shadow-none">
        <CardContent className="p-0">
          {cobrancas.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">Nenhuma proposta em aberto. 🎉</p>
          ) : (
            <ol className="divide-y">
              {cobrancas.map((c, i) => (
                <li
                  key={c.ordemId}
                  className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-4 break-inside-avoid print:px-0 print:py-2 ${
                    chamados[c.ordemId] ? "bg-muted/50 print:bg-transparent" : ""
                  }`}
                >
                  <span className="w-6 text-sm text-muted-foreground tabular-nums">{i + 1}</span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="text-sm font-medium text-pretty">
                      {c.cliente}
                      <span className="font-normal text-muted-foreground"> · #{c.numero}</span>
                    </p>
                    <p className="text-xs text-pretty text-muted-foreground tabular-nums">
                      {telefone(c.whatsapp)} · {c.plano} · {c.valor} · {rotuloStatusOrdem(c.status)}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {c.pagarAte ? `Pagar até ${dataCurta(c.pagarAte)} · ` : ""}
                      Link até {dataHoraLink(c.expiraEm)}
                    </p>
                  </div>
                  {c.whatsappUrl ? (
                    <a
                      href={c.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => marcarChamado(c.ordemId)}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-medium text-white hover:bg-[#1ebe5b] print:h-auto print:bg-transparent print:px-0 print:text-[#128C7E] print:underline"
                    >
                      {chamados[c.ordemId] ? (
                        <CheckIcon aria-hidden className="size-4 print:hidden" strokeWidth={2} />
                      ) : (
                        <MessageCircleIcon
                          aria-hidden
                          className="size-4 print:hidden"
                          strokeWidth={1.75}
                        />
                      )}
                      {chamados[c.ordemId] ? "Chamar de novo" : "Chamar no WhatsApp"}
                    </a>
                  ) : (
                    <Link
                      href={`/painel/ordens/${c.ordemId}`}
                      className="max-w-60 text-xs text-pretty text-amber-700 underline"
                    >
                      {c.motivoSemLink}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmaLinks}
        onOpenChange={setConfirmaLinks}
        titulo={`Gerar link para ${ilegiveis} proposta(s)?`}
        descricao="Cada uma ganha um link novo, com as mesmas datas. O link antigo dessas propostas deixa de funcionar, então mande o novo pela mensagem do WhatsApp desta lista."
        confirmarTexto="Gerar links"
        onConfirmar={gerarFaltantes}
      />

      <GerarNovoLinkDialog
        key={aberturas}
        open={datasAberto}
        onOpenChange={setDatasAberto}
        vencimentoAtual={null}
        temCobrancaPendente
        onConfirmar={atualizarDatas}
        titulo="Atualizar datas das propostas desta lista?"
        descricao={`Vale para as ${cobrancas.length} propostas desta lista. Os links continuam os mesmos e voltam a funcionar até a nova data, inclusive os que já tinham vencido.`}
        confirmarTexto="Atualizar todas"
      />
    </>
  );
}
