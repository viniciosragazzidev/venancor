"use client";

import { type ReactNode, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircleIcon } from "lucide-react";
import { toast } from "sonner";

import { inputPill } from "@/components/admin/campo";
import { rotuloMetodoPagamento } from "@/components/admin/status-ordem";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { valorOuErro } from "@/lib/resultado-acao";
import { editarOrdensEmLote } from "@/modules/ordens/actions";
import { LINK_MES_MAX_DIAS } from "@/modules/ordens/cobranca-mes";
import {
  type EdicaoLote,
  erroDaEdicao,
  linkVenceAntes,
  MAX_EDICAO_POR_CHAMADA,
  METODOS_PAGAMENTO,
  type MetodoPagamento,
} from "@/modules/ordens/edicao-lote";
import { hojeSaoPaulo, somarDias, VENCIMENTO_MAX_DIAS } from "@/modules/ordens/novo-link";

export interface OrdemEditavel {
  ordemId: string;
  vencimentoPagamento: string | null;
  expiraEm: string;
}

/** The value every order shares, to start the field from it; "" when they differ. */
function valorComum(valores: Array<string | null>): string {
  return valores.every((v) => v === valores[0]) ? (valores[0] ?? "") : "";
}

function CampoOpcional({
  id,
  titulo,
  ativo,
  onAtivo,
  disabled,
  children,
}: {
  id: string;
  titulo: string;
  ativo: boolean;
  onAtivo: (ativo: boolean) => void;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label className="flex min-h-10 items-center gap-3 text-sm" htmlFor={id}>
        <Checkbox
          id={id}
          checked={ativo}
          disabled={disabled}
          onCheckedChange={(marcado) => onAtivo(marcado === true)}
        />
        {titulo}
      </label>
      {ativo ? <div className="flex flex-col gap-1.5 pl-7">{children}</div> : null}
    </div>
  );
}

/** Remount it (change its `key`) each time it opens, so the fields start fresh. */
export function EditarLoteDialog({
  open,
  onOpenChange,
  ordens,
}: {
  open: boolean;
  onOpenChange: (aberto: boolean) => void;
  ordens: OrdemEditavel[];
}) {
  const router = useRouter();
  const [mudaVencimento, setMudaVencimento] = useState(true);
  const [mudaLink, setMudaLink] = useState(false);
  const [mudaFormas, setMudaFormas] = useState(false);
  const [vencimento, setVencimento] = useState(() =>
    valorComum(ordens.map((o) => o.vencimentoPagamento)),
  );
  const [linkAte, setLinkAte] = useState(() =>
    valorComum(ordens.map((o) => hojeSaoPaulo(new Date(o.expiraEm)))),
  );
  const [formas, setFormas] = useState<MetodoPagamento[]>(["pix", "boleto"]);
  const [erro, setErro] = useState<string | null>(null);
  const [falhas, setFalhas] = useState<Array<{ id: string; nome: string; erro: string }>>([]);
  const [progresso, setProgresso] = useState<number | null>(null);
  const salvando = progresso !== null;
  const hoje = hojeSaoPaulo();

  const edicao: EdicaoLote = {
    ...(mudaVencimento ? { vencimento } : {}),
    ...(mudaLink ? { linkAte } : {}),
    ...(mudaFormas ? { formasPagamento: formas } : {}),
  };
  const linkCurto = ordens.filter((o) => linkVenceAntes(o, edicao)).length;

  async function salvar(evento: React.FormEvent) {
    evento.preventDefault();
    const problema =
      erroDaEdicao(edicao) ??
      (linkCurto
        ? `Em ${linkCurto} cobrança(s) o link venceria antes da data de pagamento. Marque também "Validade do link".`
        : null);
    setErro(problema);
    if (problema) return;
    const ids = ordens.map((o) => o.ordemId);
    const novasFalhas: typeof falhas = [];
    let alteradas = 0;
    setProgresso(0);
    try {
      for (let i = 0; i < ids.length; i += MAX_EDICAO_POR_CHAMADA) {
        const resultado = valorOuErro(
          await editarOrdensEmLote(ids.slice(i, i + MAX_EDICAO_POR_CHAMADA), edicao),
        );
        alteradas += resultado.alteradas;
        novasFalhas.push(...resultado.falhas);
        setProgresso(Math.min(i + MAX_EDICAO_POR_CHAMADA, ids.length));
      }
      if (alteradas) toast.success(`${alteradas} cobrança(s) alterada(s). Os links são os mesmos.`);
      if (!novasFalhas.length) onOpenChange(false);
    } catch (e) {
      setErro(
        `${alteradas} alterada(s) antes do erro. ${e instanceof Error ? e.message : "O servidor não respondeu."} Pode salvar de novo.`,
      );
    } finally {
      setFalhas(novasFalhas);
      setProgresso(null);
      router.refresh();
    }
  }

  return (
    <Dialog open={open} onOpenChange={(aberto) => (salvando ? undefined : onOpenChange(aberto))}>
      <DialogContent className="max-h-[90dvh] gap-0 overflow-y-auto rounded-3xl">
        <form onSubmit={salvar} noValidate>
          <DialogHeader>
            <DialogTitle className="text-balance">Editar {ordens.length} cobrança(s)</DialogTitle>
            <DialogDescription className="text-pretty">
              Só muda o que você marcar. O link de cada cliente continua o mesmo e nada é enviado.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 pt-5">
            <CampoOpcional
              id="lote-muda-vencimento"
              titulo="Data de pagamento"
              ativo={mudaVencimento}
              onAtivo={setMudaVencimento}
              disabled={salvando}
            >
              <Input
                type="date"
                aria-label="Nova data de pagamento"
                min={hoje}
                max={somarDias(hoje, VENCIMENTO_MAX_DIAS)}
                value={vencimento}
                disabled={salvando}
                onChange={(e) => setVencimento(e.target.value)}
                className={inputPill}
              />
              <p className="text-xs text-pretty text-muted-foreground">
                Pix ou boleto já gerado com outra data é cancelado, e o cliente gera outro pelo
                mesmo link.
              </p>
            </CampoOpcional>
            <CampoOpcional
              id="lote-muda-link"
              titulo="Validade do link"
              ativo={mudaLink}
              onAtivo={setMudaLink}
              disabled={salvando}
            >
              <Input
                type="date"
                aria-label="Nova validade do link"
                min={hoje}
                max={somarDias(hoje, LINK_MES_MAX_DIAS)}
                value={linkAte}
                disabled={salvando}
                onChange={(e) => setLinkAte(e.target.value)}
                className={inputPill}
              />
              <p className="text-xs text-pretty text-muted-foreground">
                Até 23:59 do dia escolhido. Links já vencidos voltam a funcionar.
              </p>
            </CampoOpcional>
            <CampoOpcional
              id="lote-muda-formas"
              titulo="Formas de pagamento"
              ativo={mudaFormas}
              onAtivo={setMudaFormas}
              disabled={salvando}
            >
              <div className="flex flex-wrap gap-x-6 gap-y-1">
                {METODOS_PAGAMENTO.map((metodo) => (
                  <label
                    key={metodo}
                    htmlFor={`lote-forma-${metodo}`}
                    className="flex min-h-10 items-center gap-2 text-sm"
                  >
                    <Checkbox
                      id={`lote-forma-${metodo}`}
                      checked={formas.includes(metodo)}
                      disabled={salvando}
                      onCheckedChange={(marcado) =>
                        setFormas((atual) =>
                          METODOS_PAGAMENTO.filter((m) =>
                            m === metodo ? marcado === true : atual.includes(m),
                          ),
                        )
                      }
                    />
                    {rotuloMetodoPagamento(metodo)}
                  </label>
                ))}
              </div>
            </CampoOpcional>
            {erro ? (
              <p className="text-sm text-pretty text-destructive" role="alert">
                {erro}
              </p>
            ) : null}
            {falhas.length ? (
              <div className="flex flex-col gap-1 text-sm text-destructive" role="alert">
                <p>{falhas.length} não foram alteradas:</p>
                <ul className="flex flex-col gap-1">
                  {falhas.map((f) => (
                    <li key={f.id} className="text-pretty">
                      {f.nome}: {f.erro}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <DialogFooter className="pt-5">
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-full px-6"
              disabled={salvando}
              onClick={() => onOpenChange(false)}
            >
              Voltar
            </Button>
            <Button type="submit" className="h-12 rounded-full px-6" disabled={salvando}>
              {salvando ? (
                <LoaderCircleIcon aria-hidden className="animate-spin" strokeWidth={1.5} />
              ) : null}
              {salvando ? `Salvando… ${progresso} de ${ordens.length}` : "Salvar alterações"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
