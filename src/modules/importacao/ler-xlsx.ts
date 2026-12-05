import ExcelJS from "exceljs";
import type { AbaBruta } from "./planilha";

function valorDaCelula(valor: ExcelJS.CellValue): unknown {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date || typeof valor === "number" || typeof valor === "string") return valor;
  if (typeof valor === "boolean") return valor ? "VERDADEIRO" : "FALSO";
  if (typeof valor === "object") {
    if ("richText" in valor) return valor.richText.map((parte) => parte.text).join("");
    if ("result" in valor) return valorDaCelula(valor.result as ExcelJS.CellValue);
    if ("text" in valor) return String(valor.text);
  }
  return null;
}

/** Lê todas as abas de um .xlsx em memória (sem gravar em disco). */
export async function lerXlsx(conteudo: ArrayBuffer | Buffer): Promise<AbaBruta[]> {
  const livro = new ExcelJS.Workbook();
  await livro.xlsx.load(conteudo as ArrayBuffer);
  return livro.worksheets.map((aba) => {
    const linhas: unknown[][] = [];
    aba.eachRow({ includeEmpty: true }, (linha, numero) => {
      const celulas: unknown[] = [];
      linha.eachCell({ includeEmpty: true }, (celula, coluna) => {
        celulas[coluna - 1] = valorDaCelula(celula.value);
      });
      linhas[numero - 1] = celulas;
    });
    return { nome: aba.name.trim(), linhas: Array.from(linhas, (linha) => linha ?? []) };
  });
}
