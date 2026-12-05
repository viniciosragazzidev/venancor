import ExcelJS from "exceljs";
import { z } from "zod";
import { requireAdmin } from "@/lib/require-admin";

const texto = z.string().max(2000).default("");
const linhaSchema = z.object({
  nome: texto,
  cpf: texto,
  whatsapp: texto,
  email: texto,
  plano: texto,
  dependentes: z.int().min(0).max(50).default(0),
  valorCentavos: z.int().min(0).max(100_000_000).default(0),
  ordem: texto,
  situacao: texto,
  link: z.string().max(2000).default(""),
  whatsappUrl: z.string().max(4000).default(""),
  observacao: texto,
});
const corpoSchema = z.object({
  linhas: z.array(linhaSchema).max(1000),
  naoImportadas: z
    .array(z.object({ aba: texto, linha: z.int(), nome: texto, motivo: texto }))
    .max(1000)
    .default([]),
});

const urlHttp = (valor: string) => /^https:\/\//.test(valor);

export async function POST(request: Request) {
  await requireAdmin();
  const corpo = corpoSchema.safeParse(await request.json().catch(() => null));
  if (!corpo.success) return Response.json({ erro: "Dados inválidos." }, { status: 400 });

  const livro = new ExcelJS.Workbook();
  livro.creator = "Venancor";
  const aba = livro.addWorksheet("Cobranças", { views: [{ state: "frozen", ySplit: 1 }] });
  aba.columns = [
    { header: "Nome", key: "nome", width: 38 },
    { header: "CPF", key: "cpf", width: 16 },
    { header: "WhatsApp", key: "whatsapp", width: 18 },
    { header: "E-mail", key: "email", width: 32 },
    { header: "Plano", key: "plano", width: 30 },
    { header: "Dependentes", key: "dependentes", width: 13 },
    { header: "Valor (R$)", key: "valor", width: 14, style: { numFmt: '"R$" #,##0.00' } },
    { header: "Ordem", key: "ordem", width: 10 },
    { header: "Situação", key: "situacao", width: 18 },
    { header: "Link de pagamento", key: "link", width: 26 },
    { header: "Enviar no WhatsApp", key: "whatsappUrl", width: 22 },
    { header: "Observação", key: "observacao", width: 40 },
  ];
  aba.getRow(1).font = { bold: true };
  for (const linha of corpo.data.linhas) {
    const registro = aba.addRow({
      nome: linha.nome,
      cpf: linha.cpf,
      whatsapp: linha.whatsapp,
      email: linha.email,
      plano: linha.plano,
      dependentes: linha.dependentes,
      valor: linha.valorCentavos / 100,
      ordem: linha.ordem,
      situacao: linha.situacao,
      observacao: linha.observacao,
    });
    // Texto simples (nunca fórmula): um nome começando com "=" não vira cálculo no Excel.
    registro.eachCell((celula) => {
      if (typeof celula.value === "string") celula.value = { richText: [{ text: celula.value }] };
    });
    if (urlHttp(linha.link))
      registro.getCell("link").value = { text: "Abrir link", hyperlink: linha.link };
    if (urlHttp(linha.whatsappUrl))
      registro.getCell("whatsappUrl").value = {
        text: "Abrir WhatsApp",
        hyperlink: linha.whatsappUrl,
      };
    for (const coluna of ["link", "whatsappUrl"]) {
      registro.getCell(coluna).font = { color: { argb: "FF3B2DFF" }, underline: true };
    }
  }

  if (corpo.data.naoImportadas.length) {
    const extra = livro.addWorksheet("Não importados");
    extra.columns = [
      { header: "Aba", key: "aba", width: 22 },
      { header: "Linha", key: "linha", width: 8 },
      { header: "Nome", key: "nome", width: 38 },
      { header: "Motivo", key: "motivo", width: 70 },
    ];
    extra.getRow(1).font = { bold: true };
    for (const item of corpo.data.naoImportadas) {
      const registro = extra.addRow(item);
      registro.eachCell((celula) => {
        if (typeof celula.value === "string") celula.value = { richText: [{ text: celula.value }] };
      });
    }
  }

  const arquivo = await livro.xlsx.writeBuffer();
  const data = new Date().toISOString().slice(0, 10);
  return new Response(arquivo as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="cobrancas-${data}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
