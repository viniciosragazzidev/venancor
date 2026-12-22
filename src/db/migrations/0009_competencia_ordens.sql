-- Mês que a ordem cobra ("AAAA-MM"), para gerar as cobranças do mês seguinte antes da virada.
-- Null = o mês em que a ordem foi criada, como sempre foi.
ALTER TABLE "ordens" ADD COLUMN IF NOT EXISTS "competencia" text;
CREATE UNIQUE INDEX IF NOT EXISTS "ordens_competencia_uq" ON "ordens" ("cliente_id","plano_id","competencia") WHERE "competencia" is not null and "status" not in ('cancelada', 'expirada');
