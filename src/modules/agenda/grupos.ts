import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { getRequestContext, requirePermission, requireWriteOrganization } from "../../lib/access.js";
import { runAudited } from "../../lib/audit.js";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";

const groupSchema = z.object({
  name: z.string().trim().min(2).max(120),
  isActive: z.boolean().default(true),
  memberIds: z.array(z.string().cuid()).max(5000).transform((ids) => [...new Set(ids)]),
});
const params = z.object({ id: z.string().cuid() });

export const agendaGroupRoutes: FastifyPluginAsync = async (app) => {
  const manage = { preHandler: requirePermission("agenda.grupos.gerenciar") };
  app.get("/grupos", { preHandler: requirePermission("agenda.grupos.gerenciar", "agenda.criar", "agenda.editar", "agenda.convocar") }, async (request) => {
    const organizationId = requireWriteOrganization(getRequestContext(request));
    return { items: await prisma.agendaMemberGroup.findMany({ where: { organizationId }, orderBy: { name: "asc" } }) };
  });
  app.post("/grupos", manage, async (request, reply) => {
    const context = getRequestContext(request);
    const organizationId = requireWriteOrganization(context);
    const data = groupSchema.parse(request.body);
    const group = await runAudited(context.actor, async (tx, audit) => {
      if (await tx.person.count({ where: { id: { in: data.memberIds }, organizationId, status: "ATIVO", bond: "MEMBRO" } }) !== data.memberIds.length) {
        throw new AppError(400, "INVALID_AGENDA_MEMBER", "Selecione membros ativos desta organização.");
      }
      const row = await tx.agendaMemberGroup.create({ data: { ...data, organizationId } });
      await audit({ organizationId, module: "AGENDA", action: "criar_grupo", targetType: "AgendaMemberGroup", targetId: row.id, after: row });
      return row;
    });
    return reply.code(201).send(group);
  });
  app.patch("/grupos/:id", manage, async (request) => {
    const context = getRequestContext(request);
    const organizationId = requireWriteOrganization(context);
    const { id } = params.parse(request.params);
    const data = groupSchema.partial().parse(request.body);
    return runAudited(context.actor, async (tx, audit) => {
      const before = await tx.agendaMemberGroup.findFirst({ where: { id, organizationId } });
      if (!before) throw new AppError(404, "AGENDA_GROUP_NOT_FOUND", "Grupo não encontrado.");
      if (data.memberIds && await tx.person.count({ where: { id: { in: data.memberIds }, organizationId, status: "ATIVO", bond: "MEMBRO" } }) !== data.memberIds.length) {
        throw new AppError(400, "INVALID_AGENDA_MEMBER", "Selecione membros ativos desta organização.");
      }
      const row = await tx.agendaMemberGroup.update({ where: { id, organizationId }, data });
      await audit({ organizationId, module: "AGENDA", action: "editar_grupo", targetType: "AgendaMemberGroup", targetId: id, before, after: row });
      return row;
    });
  });
};
