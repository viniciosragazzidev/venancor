"use client";

import { useState } from "react";
import { LoaderCircleIcon } from "lucide-react";

import { Campo, inputPill } from "@/components/admin/campo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  type DatasNovoLink,
  hojeSaoPaulo,
  somarDias,
  validarDatasNovoLink,
  VALIDADE_LINK_MAX_DIAS,
  VALIDADE_LINK_PADRAO_DIAS,
  VENCIMENTO_AUTOMATICO_DIAS,
  VENCIMENTO_MAX_DIAS,
} from "@/modules/ordens/novo-link";

function valoresIniciais(vencimentoAtual: string | null): DatasNovoLink {
  const hoje = hojeSaoPaulo();
  return {
    linkAte: somarDias(hoje, VALIDADE_LINK_PADRAO_DIAS),
    vencimento: vencimentoAtual && vencimentoAtual >= hoje ? vencimentoAtual : "",
  };
}

/** Remount it (change its `key`) each time it opens, so the dates start fresh. */
export function GerarNovoLinkDialog({
  open,
  onOpenChange,
  vencimentoAtual,
  temCobrancaPendente,
  onConfirmar,
  titulo = "Gerar novo link?",
  descricao = "Um novo link será criado e copiado. O link anterior deixa de funcionar na hora.",
  confirmarTexto = "Gerar e copiar",
}: {
  open: boolean;
  onOpenChange: (aberto: boolean) => void;
  vencimentoAtual: string | null;
  temCobrancaPendente: boolean;
  onConfirmar: (datas: DatasNovoLink) => Promise<boolean>;
  titulo?: string;
  descricao?: string;
  confirmarTexto?: string;
}) {
  const [datas, setDatas] = useState<DatasNovoLink>(() => valoresIniciais(vencimentoAtual));
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const hoje = hojeSaoPaulo();

  async function confirmar(evento: React.FormEvent) {
    evento.preventDefault();
    const validadas = validarDatasNovoLink(datas);
    if (!validadas.ok) {
      setErro(validadas.erro);
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      if (await onConfirmar({ linkAte: datas.linkAte, vencimento: validadas.vencimento }))
        onOpenChange(false);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 rounded-3xl">
        <form onSubmit={confirmar}>
          <DialogHeader>
            <DialogTitle className="text-balance">{titulo}</DialogTitle>
            <DialogDescription className="text-pretty">{descricao}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 pt-5">
            <Campo
              label="Link expira em"
              htmlFor="novo-link-ate"
              hint={`Até 23:59 do dia escolhido. No máximo ${VALIDADE_LINK_MAX_DIAS} dias.`}
            >
              <Input
                id="novo-link-ate"
                type="date"
                required
                min={hoje}
                max={somarDias(hoje, VALIDADE_LINK_MAX_DIAS)}
                value={datas.linkAte}
                onChange={(e) => setDatas((d) => ({ ...d, linkAte: e.target.value }))}
                className={inputPill}
              />
            </Campo>
            <Campo
              label="Data de pagamento (opcional)"
              htmlFor="novo-link-vencimento"
              hint={
                temCobrancaPendente
                  ? `Vazio = ${VENCIMENTO_AUTOMATICO_DIAS} dias depois que o cliente gerar o Pix ou boleto. Com data, o Pix/boleto já gerado com outra data é cancelado e o cliente gera outro.`
                  : `Vazio = ${VENCIMENTO_AUTOMATICO_DIAS} dias depois que o cliente gerar o Pix ou boleto.`
              }
            >
              <Input
                id="novo-link-vencimento"
                type="date"
                min={hoje}
                max={somarDias(hoje, VENCIMENTO_MAX_DIAS)}
                value={datas.vencimento ?? ""}
                onChange={(e) => setDatas((d) => ({ ...d, vencimento: e.target.value }))}
                className={inputPill}
              />
            </Campo>
            {erro ? (
              <p className="text-sm text-destructive" role="alert">
                {erro}
              </p>
            ) : null}
          </div>

          <DialogFooter className="pt-5">
            <Button
              type="button"
              variant="outline"
              className="h-12 rounded-full px-6"
              disabled={enviando}
              onClick={() => onOpenChange(false)}
            >
              Voltar
            </Button>
            <Button type="submit" className="h-12 rounded-full px-6" disabled={enviando}>
              {enviando ? (
                <LoaderCircleIcon aria-hidden className="animate-spin" strokeWidth={1.5} />
              ) : null}
              {confirmarTexto}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
