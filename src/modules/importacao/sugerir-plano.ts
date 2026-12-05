import { normalizar } from "./planilha";

export interface PlanoOpcao {
  id: string;
  rotulo: string;
}

const IGNORAR = new Set(["LAYOUT", "LAYOURT", "DE", "DA", "DO", "E", "PLANO", "COMPLETO"]);

function tokens(texto: string): Set<string> {
  const base = normalizar(texto)
    .replace(/\b(DENTAL|ODONTOLOGICO|ODONTOLOGIA)\b/g, "ODONTO")
    .replace(/\bPORTO SEGURO\b/g, "PORTO");
  return new Set(base.split(/[^A-Z0-9]+/).filter((t) => t && !IGNORAR.has(t)));
}

/**
 * Sugere o plano cujo nome mais combina com o nome/título da aba (ex.: "LAYOUT BRADESCO ODONTO DOC 1"
 * → "Bradesco Dental DOC 1"). Só sugere quando há um vencedor claro; senão o admin escolhe.
 */
const docDe = (texto: string) => /\bDOC[\s-]*(\d+)/.exec(normalizar(texto))?.[1] ?? null;

export function sugerirPlano(
  aba: { nome: string; titulo: string | null },
  planos: PlanoOpcao[],
): string | null {
  const abaTokens = tokens(`${aba.nome} ${aba.titulo ?? ""}`);
  const abaDoc = docDe(aba.nome);
  const pontuados = planos
    .map((plano) => {
      const doPlano = tokens(plano.rotulo);
      // "DOC 3" só combina com plano "DOC 3": número diferente ou ausente descarta o plano.
      const docConfere = !abaDoc || docDe(plano.rotulo) === abaDoc;
      const acertos = docConfere ? [...abaTokens].filter((t) => doPlano.has(t)).length : 0;
      const sobras = [...doPlano].filter((t) => !abaTokens.has(t)).length;
      return { id: plano.id, acertos, sobras };
    })
    .sort((a, b) => b.acertos - a.acertos || a.sobras - b.sobras);
  const [melhor, segundo] = pontuados;
  if (!melhor || melhor.acertos < 2) return null;
  if (segundo && segundo.acertos === melhor.acertos && segundo.sobras === melhor.sobras)
    return null;
  return melhor.id;
}
