import type { ModuleKey } from "@prisma/client";
import type { FastifyRequest } from "fastify";
import { recordAudit } from "./audit.js";
import { teamActor } from "./team.js";

export const MODULE_BY_PREFIX: [string, ModuleKey][] = [
  ["/api/pessoas", "PESSOAS"],
  ["/api/financeiro", "FINANCEIRO"],
  ["/api/cadastro", "CADASTRO"],
  ["/api/relatorios", "RELATORIOS"],
  ["/api/acesso", "ACESSO"],
  ["/api/organizacao", "CONFIGURACOES"],
];

export const moduleOfRoute = (route: string): ModuleKey =>
  MODULE_BY_PREFIX.find(([prefix]) => route.startsWith(prefix))?.[1] ?? "CONFIGURACOES";

// A75: tentativa negada no modo suporte (sem pedido ativo, fora do escopo, somente leitura, rota
// fechada ao suporte). Com a igreja conhecida, entra na Auditoria dela; sem igreja, só na auditoria
// interna. Não bloqueia a resposta: o 403 sai mesmo se o registro falhar.
export function logSupportDenial(
  request: FastifyRequest,
  organizationId: string | null,
  denial: { code: string; message: string },
) {
  const route = (request.routeOptions.url ?? request.url).replace(/(.)\/$/, "$1");
  const params = (request.params ?? {}) as Record<string, string | undefined>;
  const personId = route.startsWith("/api/pessoas/:id") ? params.id : undefined;

  void recordAudit(teamActor(request), {
    organizationId,
    module: organizationId ? moduleOfRoute(route) : "BACKOFFICE",
    action: "suporte_negado",
    targetType: "Rota",
    targetId: params.id ?? null,
    description: `${request.method} ${request.url}`,
    after: { motivo: denial.message },
    personIds: personId && organizationId ? [personId] : [],
  }).catch((error) => request.log.error(error, "registro da tentativa negada do suporte falhou"));
}
