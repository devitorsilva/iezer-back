import type { AgendaVisibility, Prisma } from "@prisma/client";
import type { RequestContext } from "../../lib/access.js";

export function visibleAgendaSeries(context: RequestContext): Prisma.AgendaEventSeriesWhereInput {
  return { OR: [
    { visibility: "PUBLIC" },
    ...(context.actor.userId ? [{ createdById: context.actor.userId }] : []),
    { visibility: "SUPERVISORS", organizationId: { in: context.agendaSupervisorOrganizationIds ??
      (context.permissions.has("agenda.privacidade.supervisionar") && context.writeOrganizationId ? [context.writeOrganizationId] : []) } },
  ] };
}

export function canSeeAgendaSeries(context: RequestContext, series: {
  visibility: AgendaVisibility; organizationId: string; createdById: string;
}) {
  return context.readOrganizationIds.includes(series.organizationId) &&
    (series.visibility === "PUBLIC" || series.createdById === context.actor.userId ||
      (series.visibility === "SUPERVISORS" && (context.agendaSupervisorOrganizationIds ??
        (context.permissions.has("agenda.privacidade.supervisionar") ? [context.writeOrganizationId] : [])).includes(series.organizationId)));
}
