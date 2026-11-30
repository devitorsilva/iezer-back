import "dotenv/config";
import { z } from "zod";

const optionalNonEmptyString = z.preprocess(
  (value) => {
    if (typeof value === "string") {
      const normalizedValue = value.trim();

      if (
        normalizedValue === "" ||
        normalizedValue === '""' ||
        normalizedValue === "''"
      ) {
        return undefined;
      }
    }

    return value;
  },
  z.string().min(1).optional(),
);

const envSchema = z.object({
  PORT: z.coerce.number().default(3333),
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1),
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: optionalNonEmptyString,
  // Chave service_role: só o back fala com o Storage (RT-BB06). Sem ela, o upload de documentos
  // responde 503.
  SUPABASE_SERVICE_ROLE_KEY: optionalNonEmptyString,
  // Bucket privado dos documentos da conta (B7), criado à mão no painel do Supabase.
  SUPABASE_STORAGE_BUCKET: z.string().default("iezer-documentos"),
  WEB_ORIGIN: z.string().default("http://localhost:5173"),
  // Origem do app admin da equipe iEzer (RT-BB03, RT-BF01): CORS, trustedOrigins e links dos
  // e-mails da equipe. URL da Vercel até haver admin.<domínio>.
  ADMIN_WEB_ORIGIN: z.string().default("http://localhost:5174"),
  BETTER_AUTH_SECRET: z.string().min(32),
  // URL pública da API vista pelo navegador. Em produção é o domínio do front,
  // que repassa /api/* para o Render (cookie de sessão fica first-party).
  BETTER_AUTH_URL: z.url().default("http://localhost:3333"),
  // E-mail transacional (RT-AB12) pelo Resend. Sem chave, o e-mail vai para o log (dev).
  RESEND_API_KEY: optionalNonEmptyString,
  // Endereço do remetente; o nome exibido é "Nome da Igreja via iEzer".
  // onboarding@resend.dev só entrega para o e-mail da conta do Resend (sem domínio próprio).
  EMAIL_FROM: z.string().default("onboarding@resend.dev"),
  // Segredo de assinatura do webhook do Resend (whsec_..., RT-BB08). Sem ele, o webhook responde 503.
  RESEND_WEBHOOK_SECRET: optionalNonEmptyString,
  // Login com Google (RF-LG02). Sem as duas, o botão do Google responde que não está disponível.
  // Redirect autorizado no Google Cloud: BETTER_AUTH_URL + /api/auth/callback/google.
  GOOGLE_CLIENT_ID: optionalNonEmptyString,
  GOOGLE_CLIENT_SECRET: optionalNonEmptyString,
  // Como o e-mail sai: resend (com RESEND_API_KEY), log (sem chave) ou outbox (testes automáticos:
  // uma linha JSON por e-mail em MAIL_OUTBOX_FILE). Sem valor: resend se houver chave, senão log.
  MAIL_TRANSPORT: z.enum(["resend", "log", "outbox"]).optional(),
  MAIL_OUTBOX_FILE: z.string().default(".e2e/outbox.jsonl"),
  // Cache do Painel de saúde do back-office (RT-BB09). Os testes usam 0.
  HEALTH_CACHE_SECONDS: z.coerce.number().int().min(0).default(120),
});

const parsedEnv = envSchema.parse(process.env);

// A caixa de saída grava links de convite e códigos em claro: nunca em produção.
if (parsedEnv.MAIL_TRANSPORT === "outbox" && process.env.NODE_ENV === "production") {
  throw new Error("MAIL_TRANSPORT=outbox não é permitido em produção.");
}

export const env = parsedEnv;
