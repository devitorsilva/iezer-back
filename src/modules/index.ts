import { FastifyPluginAsync } from "fastify";
import { resolveOrganization } from "../lib/access.js";
import { requireSession } from "../lib/require-session.js";
import { logSupportRead } from "../lib/support-log.js";
import { acessoCatalogRoutes, acessoRoutes } from "./acesso/routes.js";
import { adminRoutes, publicTeamInviteRoutes, publicTeamPasswordRoutes } from "./admin/routes.js";
import { authRoutes } from "./auth/routes.js";
import { agendaRoutes } from "./agenda/routes.js";
import { cadastroRoutes } from "./cadastro/routes.js";
import { publicInviteRoutes } from "./convites/routes.js";
import { publicExportRoutes } from "./exportacoes/routes.js";
import { financeiroRoutes } from "./financeiro/routes.js";
import { publicEmailRoutes } from "./me/conta/routes.js";
import { meRoutes } from "./me/routes.js";
import { organizacaoRoutes } from "./organizacao/routes.js";
import { pessoasRoutes } from "./pessoas/routes.js";
import { relatoriosRoutes } from "./relatorios/routes.js";
import { placeholdersRoutes } from "./placeholders/routes.js";
import { webhookRoutes } from "./webhooks/routes.js";
import { myAgendaNotificationRoutes } from "./me/notificacoes/routes.js";

export const registerModuleRoutes: FastifyPluginAsync = async (app) => {
  // Público: handler do Better Auth, páginas dos convites (igreja e equipe), confirmação da troca de e-mail,
  // link da exportação de fim de contrato e webhooks.
  await app.register(authRoutes, { prefix: "/auth" });
  await app.register(publicInviteRoutes, { prefix: "/convites" });
  await app.register(publicEmailRoutes, { prefix: "/email" });
  await app.register(publicTeamInviteRoutes, { prefix: "/admin/convites" });
  // Link de redefinição de senha da equipe, gerado por um Administrador iEzer (A71).
  await app.register(publicTeamPasswordRoutes, { prefix: "/admin/senha" });
  await app.register(publicExportRoutes, { prefix: "/exportacoes" });
  // Webhooks (Resend), conferidos pela assinatura.
  await app.register(webhookRoutes, { prefix: "/webhooks" });

  // Todo o resto exige sessão.
  await app.register(async (protectedApp) => {
    protectedApp.decorateRequest("user");
    protectedApp.decorateRequest("session");
    protectedApp.decorateRequest("access");
    protectedApp.decorateRequest("team", null);
    protectedApp.addHook("onRequest", requireSession);

    await protectedApp.register(meRoutes, { prefix: "/me" });
    await protectedApp.register(acessoCatalogRoutes, { prefix: "/acesso" });
    await protectedApp.register(placeholdersRoutes, { prefix: "/modulos" });
    // Back-office da equipe iEzer (só contas da equipe; RT-BB01), com os pedidos de acesso do suporte.
    await protectedApp.register(adminRoutes, { prefix: "/admin" });

    // Rotas de dados: organização ativa (X-Organization-Id) e permissões por rota.
    await protectedApp.register(async (organizationApp) => {
      organizationApp.addHook("onRequest", resolveOrganization);
      // Leituras do suporte no log (RF-SP07); depois do parse, para ter os parâmetros da rota.
      organizationApp.addHook("preHandler", logSupportRead);

      await organizationApp.register(acessoRoutes, { prefix: "/acesso" });
      await organizationApp.register(organizacaoRoutes, { prefix: "/organizacao" });
      await organizationApp.register(pessoasRoutes, { prefix: "/pessoas" });
      await organizationApp.register(cadastroRoutes, { prefix: "/cadastro" });
      await organizationApp.register(financeiroRoutes, { prefix: "/financeiro" });
      await organizationApp.register(relatoriosRoutes, { prefix: "/relatorios" });
      await organizationApp.register(agendaRoutes, { prefix: "/agenda" });
      await organizationApp.register(myAgendaNotificationRoutes, { prefix: "/me/notificacoes" });
    });
  });
};
