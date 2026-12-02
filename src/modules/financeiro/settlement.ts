import { Prisma } from "@prisma/client";

// Baixa ao salvar pelo formulário (A64). Marcar "Recebida"/"Paga" pelo Editar deixava a conta sem valor
// e sem data da baixa: ela sumia do "Total recebido" e do período do Painel. Agora, salva como
// recebida/paga sem baixa, a conta ganha o valor dela e a data de hoje; a baixa que já existe (inclusive
// parcial, pelo "Baixar") fica como está. Voltar para pendente/atrasada limpa a baixa.
interface ExistingSettlement {
  settledAmount: Prisma.Decimal | null;
  settledAt: Date | null;
}

export function settlementOnSave(
  status: string,
  settledStatus: "RECEBIDO" | "PAGO",
  amount: number,
  existing: ExistingSettlement | null,
) {
  if (status !== settledStatus) {
    return { settledAmount: null, settledAt: null, settlementMethod: null, settlementBankAccountId: null };
  }
  return {
    settledAmount: existing?.settledAmount ?? new Prisma.Decimal(amount),
    settledAt: existing?.settledAt ?? new Date(),
  };
}
