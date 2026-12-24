import type { Prisma } from "@prisma/client";
import { createOTP } from "@better-auth/utils/otp";
import { symmetricDecrypt } from "better-auth/crypto";
import { permissionCatalog, type PermissionKey } from "../modules/acesso/permissoes/catalog/index.js";
import { prisma } from "./prisma.js";
import { isTeamUser } from "./team.js";

export const PROTECTED_PERMISSION_KEYS: PermissionKey[] = permissionCatalog
  .filter((permission) => permission.protected)
  .map((permission) => permission.key);

export const TWO_FACTOR_REQUIRED_CODE = "TWO_FACTOR_REQUIRED";
export const TWO_FACTOR_REQUIRED_MESSAGE = "Digite o código de verificação para continuar.";
export const TWO_FACTOR_SETUP_REQUIRED_CODE = "TWO_FACTOR_SETUP_REQUIRED";
export const TWO_FACTOR_SETUP_REQUIRED_MESSAGE =
  "Você tem permissões protegidas: configure a verificação em duas etapas para continuar.";

// Formas de verificar que a conta tem, pela mesma regra do plugin no /sign-in/email: app só com o
// TOTP verificado; código por e-mail para todos. Os códigos de recuperação moram na mesma linha do
// TOTP, então existem exatamente quando há "totp".
export async function twoFactorMethods(userId: string) {
  const totp = await prisma.twoFactor.findFirst({ where: { userId, verified: true }, select: { id: true } });
  return totp ? (["totp", "otp"] as const) : (["otp"] as const);
}

// 2FA obrigatório para quem tem permissão protegida numa organização ativa (RF-CV07). Desde a
// Sprint 12, o login pelo Google não dispensa o 2FA do iEzer (A3 revisto). O atendente do
// suporte sempre usa 2FA (RF-SP06), e toda a equipe iEzer só pelo app autenticador (B2).
export async function requiresTwoFactor(userId: string, db: Prisma.TransactionClient = prisma, teamUser?: boolean) {
  if (teamUser ?? await isTeamUser(userId, db)) return true;

  const assignment = await db.userAssignment.findFirst({
    where: {
      userId,
      organization: { isActive: true },
      profile: { permissions: { some: { permissionKey: { in: PROTECTED_PERMISSION_KEYS } } } },
    },
    select: { id: true },
  });

  return assignment !== null;
}

// Confere um código do app autenticador fora das rotas do plugin (A71: redefinição de senha da equipe
// sem sessão), com o mesmo segredo e os mesmos padrões do plugin twoFactor (30 s, 6 dígitos, uma janela
// de tolerância). null: a conta não tem app autenticador verificado.
export async function verifyTotpCode(userId: string, code: string) {
  const twoFactor = await prisma.twoFactor.findFirst({ where: { userId, verified: true }, select: { secret: true } });
  if (!twoFactor) return null;

  // Import tardio: auth.ts importa este arquivo.
  const { auth } = await import("./auth.js");
  const { secretConfig } = await auth.$context;
  const secret = await symmetricDecrypt({ key: secretConfig, data: twoFactor.secret });
  return createOTP(secret, { period: 30, digits: 6 }).verify(code.replace(/\s+/g, ""));
}
