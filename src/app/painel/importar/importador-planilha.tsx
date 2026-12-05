"use client";

import { useMemo, useState, useTransition } from "react";
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  LoaderCircleIcon,
  MessageCircleIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Campo, inputPill } from "@/components/admin/campo";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { formatarCentavos } from "@/components/admin/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  analisarPlanilha,
  importarBloco,
  type AnaliseImportacao,
  type ResultadoFamilia,
} from "@/modules/importacao/actions";
import type { FamiliaPlanilha } from "@/modules/importacao/planilha";

type Metodo = "boleto" | "pix" | "cartao";
const FORMAS: Array<{ id: Metodo; rotulo: string }> = [
  { id: "boleto", rotulo: "Boleto" },
  { id: "pix", rotulo: "Pix" },
  { id: "cartao", rotulo: "Cartão" },
];
const TAMANHO_BLOCO = 15;
const select =
  "h-12 w-full rounded-full border border-border bg-background px-4 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

const chave = (aba: string, familia: FamiliaPlanilha) => `${aba}::${familia.titular.linha}`;
const mascararCpf = (cpf: string) => `${cpf.slice(0, 3)}.***.***-${cpf.slice(9)}`;

export function ImportadorPlanilha() {
  const [analisando, iniciarAnalise] = useTransition();
  const [analise, setAnalise] = useState<AnaliseImportacao | null>(null);
  const [planoPorAba, setPlanoPorAba] = useState<Record<string, string>>({});
  const [abaAtiva, setAbaAtiva] = useState<Record<string, boolean>>({});
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [formas, setFormas] = useState<Record<Metodo, boolean>>({
    boleto: true,
    pix: true,
    cartao: false,
  });
  const [validadeDias, setValidadeDias] = useState("30");
  const [exigeAssinatura, setExigeAssinatura] = useState(false);
  const [diaVencimento, setDiaVencimento] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [resultados, setResultados] = useState<Record<string, ResultadoFamilia>>({});
  const [copiado, setCopiado] = useState<string | null>(null);

  const rotuloPlano = (id: string | undefined) =>
    analise?.planos.find((p) => p.id === id)?.rotulo ?? "";

  function enviarArquivo(formData: FormData) {
    iniciarAnalise(async () => {
      const resposta = await analisarPlanilha(formData);
      if (!resposta.ok) return void toast.error(resposta.erro);
      const dados = resposta.valor;
      setAnalise(dados);
      setResultados({});
      setProgresso(null);
      setPlanoPorAba(
        Object.fromEntries(
          dados.abas.flatMap((a) => (a.planoSugeridoId ? [[a.nome, a.planoSugeridoId]] : [])),
        ),
      );
      setAbaAtiva(
        Object.fromEntries(
          dados.abas.map((a) => [a.nome, a.familias.length > 0 && !/VIG[ÊE]NCIA/i.test(a.nome)]),
        ),
      );
      setSelecionadas(
        new Set(
          dados.abas.flatMap((a) =>
            a.familias.filter((f) => f.erros.length === 0).map((f) => chave(a.nome, f)),
          ),
        ),
      );
    });
  }

  const alvos = useMemo(() => {
    if (!analise) return [];
    return analise.abas.flatMap((aba) =>
      abaAtiva[aba.nome] && planoPorAba[aba.nome]
        ? aba.familias
            .filter((f) => f.erros.length === 0 && selecionadas.has(chave(aba.nome, f)))
            .map((familia) => ({ aba: aba.nome, familia }))
        : [],
    );
  }, [analise, abaAtiva, planoPorAba, selecionadas]);
  const totalCentavos = alvos.reduce((soma, { familia }) => soma + familia.valorTotalCentavos, 0);
  const formasEscolhidas = FORMAS.filter((f) => formas[f.id]).map((f) => f.id);
  const dia = diaVencimento ? Number(diaVencimento) : null;
  const opcoesValidas =
    formasEscolhidas.length > 0 &&
    Number(validadeDias) >= 1 &&
    Number(validadeDias) <= 30 &&
    (dia === null || (dia >= 1 && dia <= 28));

  async function importar() {
    setProgresso({ feitos: 0, total: alvos.length });
    const porAba = new Map<string, typeof alvos>();
    for (const alvo of alvos) porAba.set(alvo.aba, [...(porAba.get(alvo.aba) ?? []), alvo]);
    let feitos = 0;
    for (const [aba, itens] of porAba) {
      for (let i = 0; i < itens.length; i += TAMANHO_BLOCO) {
        const bloco = itens.slice(i, i + TAMANHO_BLOCO);
        const resposta = await importarBloco({
          planoId: planoPorAba[aba],
          opcoes: {
            formasPagamento: formasEscolhidas,
            validadeDias: Number(validadeDias),
            exigeAssinatura,
            diaVencimento: dia,
          },
          familias: bloco.map(({ familia }) => ({
            titular: {
              nome: familia.titular.nome,
              cpf: familia.titular.cpf,
              nascimento: familia.titular.nascimento ?? "",
              nomeMae: familia.titular.nomeMae,
              valorCentavos: familia.titular.valorCentavos,
              email: familia.titular.email ?? "",
              telefone: familia.titular.telefone ?? "",
            },
            dependentes: familia.dependentes.map((d) => ({
              nome: d.nome,
              cpf: d.cpf,
              nascimento: d.nascimento ?? "",
              nomeMae: d.nomeMae,
              valorCentavos: d.valorCentavos,
              parentesco: d.parentesco,
            })),
          })),
        });
        const novos: Record<string, ResultadoFamilia> = {};
        bloco.forEach(({ familia }, indice) => {
          novos[chave(aba, familia)] = resposta.ok
            ? resposta.valor[indice]
            : {
                cpf: familia.titular.cpf,
                nome: familia.titular.nome,
                situacao: "falha",
                erro: resposta.erro,
              };
        });
        feitos += bloco.length;
        setResultados((atual) => ({ ...atual, ...novos }));
        setProgresso({ feitos, total: alvos.length });
      }
    }
    toast.success("Importação concluída. Baixe a planilha com os links.");
  }

  async function baixarPlanilha() {
    if (!analise) return;
    const linhas = analise.abas.flatMap((aba) =>
      aba.familias.flatMap((familia) => {
        const r = resultados[chave(aba.nome, familia)];
        if (!r) return [];
        return [
          {
            nome: familia.titular.nome,
            cpf: familia.titular.cpf,
            whatsapp: familia.titular.telefone ?? "",
            email: familia.titular.email ?? "",
            plano: rotuloPlano(planoPorAba[aba.nome]),
            dependentes: familia.dependentes.length,
            valorCentavos: r.valorCentavos ?? familia.valorTotalCentavos,
            ordem: r.ordemNumero ? String(r.ordemNumero) : "",
            situacao:
              r.situacao === "criada"
                ? "Criada"
                : r.situacao === "ja_existia"
                  ? "Já existia"
                  : "Falhou",
            link: r.link ?? "",
            whatsappUrl: r.whatsappUrl ?? "",
            observacao:
              r.erro ??
              (r.situacao === "ja_existia"
                ? "Já havia ordem aberta neste plano; link não repetido."
                : ""),
          },
        ];
      }),
    );
    const naoImportadas = analise.abas.flatMap((aba) => [
      ...aba.ignoradas.map((i) => ({ aba: aba.nome, linha: i.linha, nome: "", motivo: i.motivo })),
      ...aba.familias
        .filter((f) => f.erros.length > 0)
        .map((f) => ({
          aba: aba.nome,
          linha: f.titular.linha,
          nome: f.titular.nome,
          motivo: f.erros.join(" "),
        })),
    ]);
    const resposta = await fetch("/painel/importar/planilha", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ linhas, naoImportadas }),
    });
    if (!resposta.ok) return void toast.error("Não consegui gerar a planilha.");
    const url = URL.createObjectURL(await resposta.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = `cobrancas-${new Date().toISOString().slice(0, 10)}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function copiar(texto: string, id: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(id);
      setTimeout(() => setCopiado(null), 1500);
    } catch {
      toast.error("Não foi possível copiar.");
    }
  }

  const importando = progresso !== null && progresso.feitos < progresso.total;
  const concluido = progresso !== null && progresso.feitos >= progresso.total;
  const lista = Object.entries(resultados);

  return (
    <div className="flex flex-col gap-6">
      <Card className="rounded-3xl">
        <CardHeader>
          <CardTitle>1. Arquivo</CardTitle>
          <CardDescription>
            Aceita .xlsx com uma aba por produto (nome, CPF, nascimento, mãe, telefone, e-mail,
            valor). Nada é gravado nesta etapa.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={enviarArquivo} className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input
              name="arquivo"
              type="file"
              accept=".xlsx"
              required
              className={inputPill + " pt-3"}
              disabled={analisando || importando}
            />
            <Button
              type="submit"
              className="h-12 rounded-full px-6"
              disabled={analisando || importando}
            >
              {analisando ? (
                <LoaderCircleIcon aria-hidden className="animate-spin" />
              ) : (
                <FileSpreadsheetIcon aria-hidden />
              )}
              {analisando ? "Lendo…" : "Analisar planilha"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {analise ? (
        <>
          <Card className="rounded-3xl">
            <CardHeader>
              <CardTitle>2. Como cobrar</CardTitle>
              <CardDescription>
                Vale para todas as famílias selecionadas. O valor de cada uma é o da coluna VALOR da
                planilha.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              <Campo label="Formas de pagamento">
                <div className="flex flex-wrap gap-4 pt-2">
                  {FORMAS.map((forma) => (
                    <label key={forma.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={formas[forma.id]}
                        onCheckedChange={(v) =>
                          setFormas((a) => ({ ...a, [forma.id]: v === true }))
                        }
                      />
                      {forma.rotulo}
                    </label>
                  ))}
                </div>
              </Campo>
              <Campo label="Validade do link (dias)" htmlFor="validade" hint="De 1 a 30.">
                <Input
                  id="validade"
                  type="number"
                  min={1}
                  max={30}
                  value={validadeDias}
                  onChange={(e) => setValidadeDias(e.target.value)}
                  className={inputPill}
                />
              </Campo>
              <Campo
                label="Dia do vencimento (opcional)"
                htmlFor="dia"
                hint="De 1 a 28. Vazio = sem dia fixo."
              >
                <Input
                  id="dia"
                  type="number"
                  min={1}
                  max={28}
                  value={diaVencimento}
                  onChange={(e) => setDiaVencimento(e.target.value)}
                  className={inputPill}
                />
              </Campo>
              <div className="flex items-start gap-3 rounded-2xl border p-4">
                <Switch
                  checked={exigeAssinatura}
                  onCheckedChange={setExigeAssinatura}
                  aria-label="Exigir assinatura do contrato"
                />
                <div className="flex flex-col gap-0.5">
                  <Label className="text-sm font-medium">Exigir assinatura do contrato</Label>
                  <p className="text-xs text-muted-foreground">
                    Desligado: o cliente abre o link e paga direto (clientes já contratados).
                    Ligado: assina com código no WhatsApp antes de pagar.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {analise.abas.map((aba) => (
            <Card key={aba.nome} className="rounded-3xl">
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2">
                    <Checkbox
                      checked={abaAtiva[aba.nome] ?? false}
                      disabled={aba.familias.length === 0 || concluido || importando}
                      onCheckedChange={(v) =>
                        setAbaAtiva((a) => ({ ...a, [aba.nome]: v === true }))
                      }
                    />
                    <span>{aba.nome}</span>
                  </label>
                  <span className="text-xs font-normal text-muted-foreground">
                    {aba.familias.length} famílias ·{" "}
                    {aba.familias.filter((f) => f.erros.length).length} com erro ·{" "}
                    {aba.ignoradas.length} ignoradas
                  </span>
                </CardTitle>
                {aba.familias.length ? (
                  <CardDescription>
                    <select
                      aria-label={`Plano da aba ${aba.nome}`}
                      className={select}
                      value={planoPorAba[aba.nome] ?? ""}
                      disabled={concluido || importando}
                      onChange={(e) =>
                        setPlanoPorAba((a) => ({ ...a, [aba.nome]: e.target.value }))
                      }
                    >
                      <option value="">Escolha o plano desta aba…</option>
                      {analise.planos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.rotulo}
                        </option>
                      ))}
                    </select>
                  </CardDescription>
                ) : (
                  <CardDescription>Nenhum beneficiário encontrado nesta aba.</CardDescription>
                )}
              </CardHeader>
              {aba.familias.length ? (
                <CardContent className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-8" />
                        <TableHead>Titular</TableHead>
                        <TableHead>CPF</TableHead>
                        <TableHead>Dep.</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                        <TableHead>Situação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {aba.familias.map((familia) => {
                        const id = chave(aba.nome, familia);
                        const bloqueada = familia.erros.length > 0;
                        const cadastrado = aba.cpfsJaCadastrados.includes(familia.titular.cpf);
                        return (
                          <TableRow key={id}>
                            <TableCell>
                              <Checkbox
                                aria-label={`Selecionar ${familia.titular.nome}`}
                                checked={selecionadas.has(id)}
                                disabled={bloqueada || concluido || importando}
                                onCheckedChange={(v) =>
                                  setSelecionadas((atual) => {
                                    const novo = new Set(atual);
                                    if (v === true) novo.add(id);
                                    else novo.delete(id);
                                    return novo;
                                  })
                                }
                              />
                            </TableCell>
                            <TableCell className="font-medium">{familia.titular.nome}</TableCell>
                            <TableCell className="tabular-nums">
                              {mascararCpf(familia.titular.cpf)}
                            </TableCell>
                            <TableCell>{familia.dependentes.length || "—"}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatarCentavos(familia.valorTotalCentavos)}
                            </TableCell>
                            <TableCell className="max-w-xs text-xs">
                              {bloqueada ? (
                                <span className="text-destructive">{familia.erros.join(" ")}</span>
                              ) : (
                                <span className="text-muted-foreground">
                                  {[
                                    cadastrado ? "Cliente já cadastrado" : "Novo cliente",
                                    ...familia.avisos,
                                  ].join(" · ")}
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                  {aba.ignoradas.length ? (
                    <p className="pt-3 text-xs text-muted-foreground">
                      Ignoradas:{" "}
                      {aba.ignoradas.map((i) => `linha ${i.linha} (${i.motivo})`).join("; ")}
                    </p>
                  ) : null}
                </CardContent>
              ) : null}
            </Card>
          ))}

          {!concluido ? (
            <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-3xl border bg-background/95 p-4 shadow-lg backdrop-blur">
              <p className="text-sm">
                <strong>{alvos.length}</strong> famílias ·{" "}
                <strong>{formatarCentavos(totalCentavos)}</strong>
                {importando ? ` · importando ${progresso?.feitos}/${progresso?.total}…` : ""}
              </p>
              <Button
                className="h-12 rounded-full px-6"
                disabled={alvos.length === 0 || !opcoesValidas || importando}
                onClick={() => setConfirmando(true)}
              >
                {importando ? <LoaderCircleIcon aria-hidden className="animate-spin" /> : null}
                Criar cobranças
              </Button>
            </div>
          ) : null}

          <ConfirmDialog
            open={confirmando}
            onOpenChange={setConfirmando}
            titulo={`Criar ${alvos.length} cobranças em produção?`}
            descricao={`Vamos cadastrar os clientes que ainda não existem e criar uma ordem com link de pagamento para cada um (total ${formatarCentavos(totalCentavos)}). Nada é enviado aos clientes: você manda pelo WhatsApp depois. Quem já tem ordem aberta no mesmo plano é pulado.`}
            confirmarTexto="Criar cobranças"
            onConfirmar={() => {
              void importar();
            }}
          />
        </>
      ) : null}

      {lista.length ? (
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-3">
              <span>
                3. Resultado ({lista.filter(([, r]) => r.situacao === "criada").length} criadas,{" "}
                {lista.filter(([, r]) => r.situacao === "ja_existia").length} já existiam,{" "}
                {lista.filter(([, r]) => r.situacao === "falha").length} falhas)
              </span>
              <Button
                className="h-12 rounded-full px-6"
                onClick={() => void baixarPlanilha()}
                disabled={importando}
              >
                <DownloadIcon aria-hidden />
                Baixar planilha (.xlsx)
              </Button>
            </CardTitle>
            <CardDescription>
              A planilha traz os dados por cliente, o link de pagamento e o link que abre o WhatsApp
              com a mensagem pronta.
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Ordem</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lista.map(([id, r]) => (
                  <TableRow key={id}>
                    <TableCell className="font-medium">{r.nome}</TableCell>
                    <TableCell className="tabular-nums">
                      {r.ordemNumero ? `#${r.ordemNumero}` : "—"}
                    </TableCell>
                    <TableCell className="max-w-xs text-xs">
                      {r.situacao === "criada" ? (
                        "Criada"
                      ) : r.situacao === "ja_existia" ? (
                        "Já existia (pulada)"
                      ) : (
                        <span className="text-destructive">{r.erro}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {r.link ? (
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-full"
                            onClick={() => void copiar(r.link!, id)}
                          >
                            {copiado === id ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
                            Link
                          </Button>
                          {r.whatsappUrl ? (
                            <Button
                              type="button"
                              size="sm"
                              className="rounded-full"
                              render={
                                <a href={r.whatsappUrl} target="_blank" rel="noopener noreferrer" />
                              }
                            >
                              <MessageCircleIcon aria-hidden />
                              WhatsApp
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
