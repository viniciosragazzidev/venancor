import { describe, expect, it } from "vitest";

import { mensagemCobrancaWhatsApp } from "./mensagem-cobranca";

const base = {
  nomeCliente: "Gabriela da Silva Santos",
  plano: "Bradesco Dental Padrão Doc 1",
  valor: "R$ 56,99",
  formasPagamento: ["boleto", "pix"],
  link: "https://crm.exemplo.com/c/abc",
  exigeAssinatura: false,
};

describe("mensagem de cobrança", () => {
  it("põe o prazo antes da despedida", () => {
    const linhas = mensagemCobrancaWhatsApp({ ...base, pagarAte: "2026-12-20" }).split("\n");
    expect(linhas.at(-3)).toBe("O prazo para pagamento é até *20/12*.");
    expect(linhas.at(-1)).toBe("Qualquer dúvida, é só responder esta mensagem.");
    expect(linhas).toContain("https://crm.exemplo.com/c/abc");
    expect(linhas[0]).toBe("Olá, Gabriela! Tudo bem?");
  });

  it("sem prazo, é a mensagem de sempre", () => {
    expect(mensagemCobrancaWhatsApp({ ...base, pagarAte: null })).not.toContain("prazo");
  });
});
