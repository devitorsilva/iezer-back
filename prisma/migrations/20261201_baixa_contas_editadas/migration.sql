-- A64: contas marcadas "Recebida"/"Paga" pelo Editar ficavam sem valor e sem data da baixa, fora do
-- "Total recebido" e do período do Painel. A partir da correção, salvar assim grava o valor da conta e a
-- data de hoje; para as antigas não se sabe o dia, então vale o vencimento. Só preenche o que está vazio.
UPDATE "Receivable"
SET "settledAmount" = COALESCE("settledAmount", "amount"),
    "settledAt" = COALESCE("settledAt", "dueDate")
WHERE "status" = 'RECEBIDO'
  AND ("settledAt" IS NULL OR "settledAmount" IS NULL);

UPDATE "Payable"
SET "settledAmount" = COALESCE("settledAmount", "amount"),
    "settledAt" = COALESCE("settledAt", "dueDate")
WHERE "status" = 'PAGO'
  AND ("settledAt" IS NULL OR "settledAmount" IS NULL);
