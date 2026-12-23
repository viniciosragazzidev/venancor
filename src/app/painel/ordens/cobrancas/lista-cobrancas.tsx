"use client";

import { useState } from "react";
import Link from "next/link";
import { PencilIcon } from "lucide-react";

import { inputPill } from "@/components/admin/campo";
import { formatarCentavos } from "@/components/admin/format";
import {
  classesStatusOrdem,
  rotuloMetodoPagamento,
  rotuloStatusOrdem,
} from "@/components/admin/status-ordem";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { podeEditar } from "@/modules/ordens/edicao-lote";
import type { CobrancaListada } from "@/modules/ordens/lista-mes";
import { hojeSaoPaulo } from "@/modules/ordens/novo-link";

import { EditarLoteDialog } from "../editar-lote-dialog";

const FILTROS = [
  { id: "todas", nome: "Todas" },
  { id: "abertas", nome: "Em aberto" },
  { id: "pagas", nome: "Pagas" },
] as const;
type Filtro = (typeof FILTROS)[number]["id"];

const dataBr = (iso: string) => iso.split("-").reverse().join("/");
const semAcento = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export function ListaCobrancas({ cobrancas }: { cobrancas: CobrancaListada[] }) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set());
  const [editando, setEditando] = useState(false);
  const [aberturas, setAberturas] = useState(0);

  const abertas = cobrancas.filter((c) => podeEditar(c.status));
  const pagas = cobrancas.filter((c) => c.status === "paga");
  const quantidade: Record<Filtro, number> = {
    todas: cobrancas.length,
    abertas: abertas.length,
    pagas: pagas.length,
  };
  const termo = semAcento(busca.trim().replace(/^#/, ""));
  const visiveis = (filtro === "abertas" ? abertas : filtro === "pagas" ? pagas : cobrancas).filter(
    (c) => !termo || semAcento(c.cliente).includes(termo) || String(c.numero).includes(termo),
  );
  // Uma cobrança paga enquanto a tela está aberta sai da seleção sozinha.
  const selecionadas = abertas.filter((c) => marcadas.has(c.ordemId));
  const editaveisVisiveis = visiveis.filter((c) => podeEditar(c.status));
  const marcadasVisiveis = editaveisVisiveis.filter((c) => marcadas.has(c.ordemId)).length;
  const todasMarcadas =
    editaveisVisiveis.length > 0 && marcadasVisiveis === editaveisVisiveis.length;
  const soma = (lista: CobrancaListada[]) =>
    formatarCentavos(lista.reduce((total, c) => total + c.valor, 0));

  function alternar(ids: string[], marcar: boolean) {
    setMarcadas((atual) => {
      const nova = new Set(atual);
      for (const id of ids) {
        if (marcar) nova.add(id);
        else nova.delete(id);
      }
      return nova;
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Situação">
          {FILTROS.map(({ id, nome }) => (
            <Button
              key={id}
              variant={filtro === id ? "secondary" : "ghost"}
              className="h-10 rounded-full px-5 tabular-nums"
              aria-pressed={filtro === id}
              onClick={() => setFiltro(id)}
            >
              {nome} ({quantidade[id]})
            </Button>
          ))}
        </div>
        <Input
          type="search"
          aria-label="Buscar por cliente ou número"
          placeholder="Buscar cliente ou número"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className={`${inputPill} w-full sm:w-72`}
        />
        <p className="text-sm text-muted-foreground tabular-nums">
          Em aberto {soma(abertas)} · Recebido {soma(pagas)}
        </p>
      </div>

      <Card className="rounded-3xl py-0">
        <CardContent className="p-0">
          <div className="sticky top-0 z-10 flex min-h-16 flex-wrap items-center justify-between gap-3 rounded-t-3xl border-b bg-card px-6 py-2">
            <label htmlFor="marcar-todas" className="flex min-h-10 items-center gap-4 text-sm">
              <Checkbox
                id="marcar-todas"
                checked={todasMarcadas}
                indeterminate={marcadasVisiveis > 0 && !todasMarcadas}
                disabled={editaveisVisiveis.length === 0}
                onCheckedChange={() =>
                  alternar(
                    editaveisVisiveis.map((c) => c.ordemId),
                    !todasMarcadas,
                  )
                }
              />
              <span className="tabular-nums">
                {selecionadas.length
                  ? `${selecionadas.length} selecionada(s) · ${soma(selecionadas)}`
                  : "Selecionar todas em aberto"}
              </span>
            </label>
            <Button
              className="h-11 rounded-full px-6"
              disabled={selecionadas.length === 0}
              onClick={() => {
                setAberturas((n) => n + 1);
                setEditando(true);
              }}
            >
              <PencilIcon aria-hidden strokeWidth={1.5} />
              Editar selecionadas
            </Button>
          </div>
          {visiveis.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              {cobrancas.length ? "Nenhuma cobrança com esse filtro." : "Nenhuma cobrança ainda."}
            </p>
          ) : (
            <ul className="divide-y">
              {visiveis.map((c) => {
                const editavel = podeEditar(c.status);
                return (
                  <li key={c.ordemId} className="flex items-center gap-4 px-6 py-3">
                    <Checkbox
                      aria-label={`Selecionar ${c.cliente}, ordem ${c.numero}`}
                      checked={editavel && marcadas.has(c.ordemId)}
                      disabled={!editavel}
                      onCheckedChange={(marcado) => alternar([c.ordemId], marcado === true)}
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <Link
                        href={`/painel/ordens/${c.ordemId}`}
                        className="text-sm font-medium text-pretty hover:underline"
                      >
                        {c.cliente}
                        <span className="font-normal text-muted-foreground"> · #{c.numero}</span>
                      </Link>
                      <p className="text-xs text-pretty text-muted-foreground tabular-nums">
                        {c.plano} · {c.formasPagamento.map(rotuloMetodoPagamento).join(", ")}
                      </p>
                      {editavel ? (
                        <p className="text-xs text-pretty text-muted-foreground tabular-nums">
                          {c.vencimentoPagamento
                            ? `Pagar até ${dataBr(c.vencimentoPagamento)}`
                            : "Sem data de pagamento"}
                          {" · "}Link até {dataBr(hojeSaoPaulo(new Date(c.expiraEm)))}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-sm font-medium tabular-nums">
                        {formatarCentavos(c.valor)}
                      </span>
                      <Badge variant="outline" className={classesStatusOrdem(c.status)}>
                        {rotuloStatusOrdem(c.status)}
                      </Badge>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <EditarLoteDialog
        key={aberturas}
        open={editando}
        onOpenChange={setEditando}
        ordens={selecionadas}
      />
    </>
  );
}
