import { z } from "zod";
import { TEAM_ROLES } from "../../../lib/team.js";

const id = z.string().cuid();

export const teamParamsSchema = z.object({ id });

export const teamTokenParamsSchema = z.object({
  token: z.string().min(20).max(200),
});

const emailField = z
  .string()
  .trim()
  .min(1, "Informe o e-mail.")
  .pipe(z.email("E-mail inválido.").max(254))
  .transform((value) => value.toLowerCase());

// Um ou mais papéis, sem repetição (B3: os papéis se somam).
const rolesField = z
  .array(z.enum(TEAM_ROLES, "Papel inválido."))
  .min(1, "Escolha ao menos um papel.")
  .transform((roles) => TEAM_ROLES.filter((role) => roles.includes(role)));

export const createTeamInviteSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome.").max(120, "Nome muito longo."),
  email: emailField,
  roles: rolesField,
});

// A32: conferência de e-mail da equipe pelo formulário (mesma normalização do convite).
export const teamEmailQuerySchema = z.object({ email: emailField });

export const resendTeamInviteSchema = z
  .object({
    // false: só gera um link novo para "Copiar link" (o anterior deixa de valer).
    sendEmail: z.boolean().default(true),
  })
  .default({ sendEmail: true });

export const changeTeamRolesSchema = z.object({ roles: rolesField });

export const acceptTeamInviteSchema = z.object({
  password: z.string().min(1, "Defina uma senha."),
  acceptTerms: z.literal(true, "Aceite o termo de confidencialidade para continuar."),
});

// Redefinição de senha pelo link do Administrador iEzer (A71). O código é exigido no service quando
// a conta tem o app autenticador.
export const teamPasswordResetSchema = z.object({
  password: z.string().min(1, "Defina uma senha."),
  code: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z
      .string()
      .trim()
      .regex(/^\d{6}$/, "O código tem 6 números.")
      .optional(),
  ),
});

export type CreateTeamInviteInput = z.infer<typeof createTeamInviteSchema>;
export type TeamPasswordResetInput = z.infer<typeof teamPasswordResetSchema>;
export type AcceptTeamInviteInput = z.infer<typeof acceptTeamInviteSchema>;
