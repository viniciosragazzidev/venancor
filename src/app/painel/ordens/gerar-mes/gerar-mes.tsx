"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ListChecksIcon, LoaderCircleIcon, MessageCircleIcon } from "lucide-react";
import { toast } from "sonner";

import { Campo, inputPill } from "@/components/admin/campo";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { formatarCentavos } from "@/components/admin/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { valorOuErro } from "@/lib/resultado-acao";
import { gerarCobrancasDoMes } from "@/modules/ordens/actions";
import {
  LINK_MES_MAX_DIAS,
  MAX_ORDENS_MES_POR_CHAMADA,
  nomeMes,
} from "@/modules/ordens/cobranca-mes";
import type { CobrancaDoMes } from "@/modules/ordens/cobranca-mes-servidor";
import { validarDatasNovoLink } from "@/modules/ordens/novo-link";

const dataBr = (iso: string) => iso.split("-").reverse().join("/");

export function GerarMes({
  mes,
  opcoes,
  cobrancas,
}: {
  mes: string;
  opcoes: string[];
  cobrancas: CobrancaDoMes[];
}) {
  const router = useRouter();
  const [vencimento, setVencimento] = useState(`${mes}-09`);
  const [linkAte, setLinkAte] = useState(mes.endsWith("-02") ? `${mes}-28` : `${mes}-30`);
  const [desmarcadas, setDesmarcadas] = useState<ReadonlySet<string>>(new Set());
  const [confirmar, setConfirmar] = useState(false);
  const [progresso, setProgresso] = useState<number | null>(null);
  const [falhas, setFalhas] = useState<Array<{ id: string; nome: string; erro: string }>>([]);

  const disponiveis = cobrancas.filter((c) => c.jaTemNumero === null);
  const selecionadas = disponiveis.filter((c) => !desmarcadas.has(c.ordemId));
  const total = selecionadas.reduce((soma, c) => soma + c.valor, 0);
  const gerando = progresso !== null;

  function alternar(id: string) {
    setDesmarcadas((atual) => {
      const nova = new Set(atual);
      if (!nova.delete(id)) nova.add(id);
      return nova;
    });
  }

  function pedirConfirmacao() {
    const datas = validarDatasNovoLink({ linkAte, vencimento }, new Date(), LINK_MES_MAX_DIAS);
    if (!datas.ok) toast.error(datas.erro);
    else if (!datas.vencimento) toast.error("Informe a data de pagamento.");
    else setConfirmar(true);
  }

  async function gerar() {
    const ids = selecionadas.map((c) => c.ordemId);
    const novasFalhas: typeof falhas = [];
    let criadas = 0;
    setFalhas([]);
    setProgresso(0);
    try {
      for (let i = 0; i < ids.length; i += MAX_ORDENS_MES_POR_CHAMADA) {
        const resultado = valorOuErro(
          await gerarCobrancasDoMes({
            mes,
            linkAte,
            vencimento,
            ordemIds: ids.slice(i, i + MAX_ORDENS_MES_POR_CHAMADA),
          }),
        );
        criadas += resultado.criadas.length;
        novasFalhas.push(...resultado.falhas);
        setProgresso(Math.min(i + MAX_ORDENS_MES_POR_CHAMADA, ids.length));
      }
      toast.success(`${criadas} cobrança(s) de ${nomeMes(mes)} criada(s).`);
    } catch (erro) {
      toast.error(
        `${criadas} criada(s) antes do erro. ${erro instanceof Error ? erro.message : "O servidor não respondeu."} Pode tentar de novo: ninguém é cobrado duas vezes.`,
      );
    } finally {
      setFalhas(novasFalhas);
      setProgresso(null);
      router.refresh();
    }
  }

  return (
    <>
      <Card className="rounded-3xl">
        <CardContent className="flex flex-col gap-5 p-6">
          <div className="flex flex-wrap gap-2">
            {opcoes.map((opcao) => (
              <Button
                key={opcao}
                variant={opcao === mes ? "default" : "outline"}
                className="h-10 rounded-full px-5"
                nativeButton={false}
                render={<Link href={`/painel/ordens/gerar-mes?mes=${opcao}`} />}
              >
                {nomeMes(opcao)}
              </Button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              label="Data de pagamento"
              htmlFor="mes-vencimento"
              hint="Vencimento do Pix ou boleto. Depois dela, um novo vence 3 dias após ser gerado."
            >
              <Input
                id="mes-vencimento"
                type="date"
                required
                value={vencimento}
                onChange={(e) => setVencimento(e.target.value)}
                className={inputPill}
              />
            </Campo>
            <Campo
              label="Link expira em"
              htmlFor="mes-link"
              hint={`Até 23:59 do dia escolhido. No máximo ${LINK_MES_MAX_DIAS} dias a partir de hoje.`}
            >
              <Input
                id="mes-link"
                type="date"
                required
                value={linkAte}
                onChange={(e) => setLinkAte(e.target.value)}
                className={inputPill}
              />
            </Campo>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              className="h-12 rounded-full px-6"
              disabled={gerando || selecionadas.length === 0}
              onClick={pedirConfirmacao}
            >
              {gerando ? (
                <LoaderCircleIcon aria-hidden className="animate-spin" strokeWidth={1.5} />
              ) : null}
              {gerando
                ? `Gerando… ${progresso} de ${selecionadas.length}`
                : `Gerar ${selecionadas.length} cobrança(s)`}
            </Button>
            <Button
              variant="outline"
              className="h-12 rounded-full px-6"
              nativeButton={false}
              render={<Link href={`/painel/ordens/whatsapp?mes=${mes}`} />}
            >
              <MessageCircleIcon aria-hidden strokeWidth={1.5} />
              Lista do WhatsApp e PDF
            </Button>
            <Button
              variant="outline"
              className="h-12 rounded-full px-6"
              nativeButton={false}
              render={<Link href={`/painel/ordens/cobrancas?mes=${mes}`} />}
            >
              <ListChecksIcon aria-hidden strokeWidth={1.5} />
              Ver e editar
            </Button>
            <p className="text-sm text-muted-foreground tabular-nums">
              Total {formatarCentavos(total)}
            </p>
          </div>
          {falhas.length ? (
            <ul className="flex flex-col gap-1 text-sm text-destructive" role="alert">
              {falhas.map((f) => (
                <li key={f.id}>
                  {f.nome}: {f.erro}
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      <Card className="rounded-3xl">
        <CardContent className="p-0">
          {cobrancas.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              Ninguém pagou o mês anterior ainda, então não há o que copiar.
            </p>
          ) : (
            <ul className="divide-y">
              {cobrancas.map((c) => (
                <li key={c.ordemId}>
                  <label className="flex items-center gap-4 px-6 py-3">
                    <Checkbox
                      checked={c.jaTemNumero === null && !desmarcadas.has(c.ordemId)}
                      disabled={gerando || c.jaTemNumero !== null}
                      onCheckedChange={() => alternar(c.ordemId)}
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-sm font-medium text-pretty">{c.cliente}</span>
                      <span className="text-xs text-pretty text-muted-foreground tabular-nums">
                        {c.plano} · copia a #{c.numero}
                        {c.jaTemNumero !== null
                          ? ` · já tem ${nomeMes(mes)} (#${c.jaTemNumero})`
                          : c.valor !== c.valorAnterior
                            ? ` · pagou ${formatarCentavos(c.valorAnterior)}, agora só a mensalidade`
                            : ""}
                      </span>
                    </span>
                    <span className="text-sm font-medium tabular-nums">
                      {formatarCentavos(c.valor)}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmar}
        onOpenChange={setConfirmar}
        titulo={`Gerar ${selecionadas.length} cobrança(s) de ${nomeMes(mes)}?`}
        descricao={`Total de ${formatarCentavos(total)}, com pagamento em ${dataBr(vencimento)} e link até ${dataBr(linkAte)}. Nada é enviado ao cliente agora.`}
        confirmarTexto="Gerar cobranças"
        onConfirmar={gerar}
      />
    </>
  );
}
