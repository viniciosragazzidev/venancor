-- Data de pagamento escolhida ao gerar novo link (13/12/2026). Null = vencimento automático
-- (3 dias depois que o cliente gera a cobrança), como sempre foi.
ALTER TABLE "ordens" ADD COLUMN IF NOT EXISTS "vencimento_pagamento" date;
