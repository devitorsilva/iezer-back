import type { AgendaParticipantType, Prisma } from "@prisma/client";
import { requireWriteOrganization, type RequestContext } from "../../../lib/access.js";
import { canSeeAgendaSeries, visibleAgendaSeries } from "../visibility.js";
import { saveEventBanner } from "./banner.js";
import { prisma as bannerPrisma } from "../../../lib/prisma.js";
import { runAudited } from "../../../lib/audit.js";
import { AppError } from "../../../lib/errors.js";
import { enqueueAgendaNotifications } from "../notificacoes/outbox.js";
import { agendaRecipientNotification, loadOccurrenceRecipients, uniqueAgendaRecipients } from "../notificacoes/recipients.js";
import { lockAgendaSeries, materializeAgendaSeries, truncateRecurrenceBefore } from "../materializacao/service.js";
import { expandRecurrence } from "../recurrence.js";
import { isReservationConstraintError } from "../reservas/service.js";
import {
  addUtcMonths,
  agendaVisibility,
  assertCompletableStatus,
  isMaterialChange,
  participantNotificationIds,
  recurrenceWithStart,
  reminderPlan,
  reservationSpacePlan,
  uniquePeople,
} from "./helpers.js";
import { EventRepository, type AgendaDb, type EventDetail } from "./repository.js";
import type { CancelPayload, EventListQuery, EventPayload, EventUpdate } from "./schemas.js";

const MANAGEMENT_PERMISSIONS = new Set(["agenda.editar", "agenda.publicar", "agenda.cancelar", "agenda.convocar", "agenda.escala.gerenciar", "agenda.presenca.registrar"]);

function hasAny(context: RequestContext, permissions: string[]) {
  return permissions.some((permission) => context.permissions.has(permission as never));
}

function eventSnapshot(event: { id: string; title: string; status: string; visibility: string; startsAt: Date; endsAt: Date }) {
  return { id: event.id, title: event.title, status: event.status, visibility: event.visibility, startsAt: event.startsAt.toISOString(), endsAt: event.endsAt.toISOString() };
}

function recurrenceDates(payload: Pick<EventPayload, "startsAt" | "timezone" | "recurrence">) {
  if (!payload.recurrence) return [payload.startsAt];
  return expandRecurrence(
    { ...payload.recurrence, timezone: payload.timezone },
    { from: payload.startsAt, until: addUtcMonths(payload.startsAt, 12) },
  );
}

function rruleValue(payload: EventPayload) {
  return payload.recurrence ? JSON.stringify(payload.recurrence) : null;
}

function mapSummary(row: Awaited<ReturnType<EventRepository["list"]>>[number]) {
  const internalNames = row.reservations.map((reservation) => reservation.space.name);
  return {
    id: row.id,
    seriesId: row.seriesId,
    visibility: row.series.visibility,
    hasBanner: Boolean(row.series.banner),
    title: row.titleOverride ?? row.series.title,
    color: row.colorOverride ?? row.series.color,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    allDay: row.series.allDay,
    status: row.status === "CONCLUIDA" ? "CONCLUIDO" : row.series.status,
    organization: row.series.organization,
    locationName: (row.locationTypeOverride ?? row.series.locationType) === "INTERNO" ? internalNames.join(", ") || null : row.externalLocationName ?? row.series.externalLocationName,
  };
}

function mapDetail(
  event: EventDetail,
  role: "MANAGER" | "LEADER" | "PARTICIPANT" | "SUMMARY",
  currentUserId?: string | null,
  selectedOccurrenceId?: string,
  context?: RequestContext,
) {
  const { showNames, showResponses, showManagementData: manager } = agendaVisibility(role, event.participantVisibility);
  const selectedOccurrence = event.occurrences.find((item) => item.id === selectedOccurrenceId)
    ?? event.occurrences.find((item) => item.status === "AGENDADA" && item.endsAt >= new Date())
    ?? event.occurrences[0];
  const currentPerson = event.participants.find((item) => item.person.user?.id === currentUserId);
  const currentScale = selectedOccurrence?.scale.find((item) => item.person.user?.id === currentUserId);
  const currentResponse = selectedOccurrence?.responses.find((item) => item.personId === (currentPerson?.personId ?? currentScale?.personId));
  const locationType = selectedOccurrence?.locationTypeOverride ?? event.locationType;
  const reservations = selectedOccurrence?.reservations.filter((item) => item.status === "ATIVA") ?? [];
  const externalLocationName = locationType === "EXTERNO" ? selectedOccurrence?.externalLocationName ?? event.externalLocationName : null;
  const base = {
    id: event.id, organization: event.organization, createdBy: event.createdBy, title: selectedOccurrence?.titleOverride ?? event.title,
    description: selectedOccurrence?.descriptionOverride ?? event.description, color: selectedOccurrence?.colorOverride ?? event.color, status: event.status, allDay: event.allDay,
    visibility: event.visibility, hasBanner: Boolean(event.banner),
    timezone: event.timezone, startsAt: (selectedOccurrence?.startsAt ?? event.startsAt).toISOString(), endsAt: (selectedOccurrence?.endsAt ?? event.endsAt).toISOString(),
    locationType, externalLocationName, externalAddress: locationType === "EXTERNO" ? selectedOccurrence?.externalAddress ?? event.externalAddress : null,
    recurrence: event.rrule ? JSON.parse(event.rrule) : null, participantVisibility: event.participantVisibility,
    occurrenceId: selectedOccurrence?.id ?? null,
    occurrenceStatus: selectedOccurrence?.status ?? null,
    locationName: locationType === "INTERNO" ? reservations.map((item) => item.space.name).join(", ") || null : externalLocationName,
    spaceIds: reservations.map((item) => item.spaceId),
    scale: manager ? selectedOccurrence?.scale.map((item) => ({ id: item.personId, name: item.person.preferredName ?? item.person.name, status: item.status, accepted: item.status === "PENDENTE" ? null : item.status === "ACEITO" })) ?? [] : [],
    attendance: manager ? selectedOccurrence?.attendances.map((item) => ({ id: item.personId, name: item.person.preferredName ?? item.person.name, status: item.status })) ?? [] : [],
    currentUserResponse: currentResponse?.response === "PENDENTE" ? null : currentResponse?.response ?? null,
    currentUserParticipantKind: currentPerson?.type ?? null,
    currentUserPersonId: currentPerson?.personId ?? currentScale?.personId ?? null,
    currentUserIsScaled: Boolean(currentScale),
    currentUserScaleAccepted: !currentScale || currentScale.status === "PENDENTE" ? null : currentScale.status === "ACEITO",
    canManage: role === "LEADER" || (role === "MANAGER" && Boolean(context?.permissions.has("agenda.editar"))),
    canPublish: role === "MANAGER" && Boolean(context?.permissions.has("agenda.publicar")),
    canRemoveDraft: event.status === "RASCUNHO" && role === "MANAGER"
      && Boolean(context?.permissions.has("agenda.editar"))
      && (event.createdById === currentUserId || Boolean(context?.permissions.has("agenda.publicar"))),
    canCancel: role === "MANAGER" && Boolean(context?.permissions.has("agenda.cancelar")),
    canCancelOccurrence: role === "LEADER" || (role === "MANAGER" && Boolean(context?.permissions.has("agenda.cancelar"))),
    canCancelSeries: role === "MANAGER" && Boolean(context?.permissions.has("agenda.cancelar")),
    canRegisterAttendance: role === "LEADER" || (role === "MANAGER" && Boolean(context?.permissions.has("agenda.presenca.registrar"))),
    reminders: event.reminders.map((item) => ({ minutesBefore: item.minutesBefore, inApp: item.inApp, email: item.email })),
    occurrences: event.occurrences.map((occurrence) => ({
      id: occurrence.id, sequence: occurrence.sequence, startsAt: occurrence.startsAt.toISOString(), endsAt: occurrence.endsAt.toISOString(), status: occurrence.status,
      title: occurrence.titleOverride ?? event.title, description: occurrence.descriptionOverride ?? event.description,
      color: occurrence.colorOverride ?? event.color,
      locationType: occurrence.locationTypeOverride ?? event.locationType,
      locationName: occurrence.externalLocationName ?? event.externalLocationName,
      address: occurrence.externalAddress ?? event.externalAddress,
      spaces: occurrence.reservations.filter((item) => item.status === "ATIVA").map((item) => item.space),
      ...(showResponses ? { responses: occurrence.responses.map((response) => ({
        personId: response.personId,
        person: response.person,
        response: response.response,
        acknowledgedAt: response.acknowledgedAt,
        respondedAt: response.respondedAt,
        ...(manager ? { justification: response.justification } : {}),
      })) } : {}),
      ...(manager ? { scale: occurrence.scale, attendances: occurrence.attendances } : {}),
    })),
  };
  if (role === "SUMMARY") return base;
  return {
    ...base,
    leaders: event.leaders.map(({ person }) => ({ id: person.id, name: person.preferredName ?? person.name, hasAccess: person.user?.status === "ATIVO" })),
    participants: showNames ? event.participants.map(({ person, type }) => {
      const response = selectedOccurrence?.responses.find((item) => item.personId === person.id);
      return {
        id: person.id,
        name: person.preferredName ?? person.name,
        type,
        kind: type,
        hasAccess: person.user?.status === "ATIVO",
        ...(showResponses ? {
          response: response?.response === "PENDENTE" ? null : response?.response ?? null,
          acknowledgedAt: response?.acknowledgedAt?.toISOString() ?? null,
        } : {}),
        ...(manager ? { justification: response?.justification ?? null } : {}),
      };
    }) : [],
  };
}

async function assertPeople(db: AgendaDb, organizationId: string, leaderIds: string[], participants: Array<{ personId: string; type: AgendaParticipantType }>) {
  const allIds = [...new Set([...leaderIds, ...participants.map((item) => item.personId)])];
  if (!allIds.length) return;
  const people = await db.person.findMany({ where: { id: { in: allIds }, organizationId, status: "ATIVO", bond: "MEMBRO" }, select: { id: true, user: { select: { status: true } } } });
  if (people.length !== allIds.length) throw new AppError(400, "INVALID_AGENDA_MEMBER", "Selecione somente membros ativos desta organização.");
  const validLeaders = new Set(people.filter((person) => person.user?.status === "ATIVO").map((person) => person.id));
  if (leaderIds.some((id) => !validLeaders.has(id))) throw new AppError(400, "LEADER_REQUIRES_ACCESS", "Todo líder precisa ter usuário ativo.");
}

async function reserveSpaces(db: AgendaDb, organizationId: string, occurrenceIds: Array<{ id: string; startsAt: Date; endsAt: Date }>, spaceIds: string[], createdById: string) {
  if (!spaceIds.length) return;
  const spaces = await db.agendaSpace.findMany({ where: { id: { in: spaceIds }, organizationId, isActive: true } });
  if (spaces.length !== new Set(spaceIds).size) throw new AppError(400, "INVALID_AGENDA_SPACE", "Um ou mais espaços não pertencem à organização ou estão inativos.");
  const reservations = occurrenceIds.flatMap((occurrence) => spaces.map((space) => ({
    organizationId,
    spaceId: space.id,
    occurrenceId: occurrence.id,
    kind: "EVENTO" as const,
    startsAt: occurrence.startsAt,
    endsAt: occurrence.endsAt,
    effectiveStartsAt: new Date(occurrence.startsAt.getTime() - space.preparationMinutes * 60_000),
    effectiveEndsAt: new Date(occurrence.endsAt.getTime() + space.cleanupMinutes * 60_000),
    createdById,
  })));
  const batchSize = 1000;
  for (let offset = 0; offset < reservations.length; offset += batchSize) {
    await db.agendaReservation.createMany({ data: reservations.slice(offset, offset + batchSize) });
  }
}

function eventVisibility(context: RequestContext, requested?: EventPayload["visibility"]) {
  const leader = context.permissions.has("agenda.privacidade.lider");
  if (requested === "PUBLIC" && leader && !context.permissions.has("agenda.publicar")) {
    throw new AppError(403, "AGENDA_VISIBILITY_FORBIDDEN", "Você não pode tornar o evento público.");
  }
  return requested ?? (leader ? "SUPERVISORS" : "PUBLIC");
}

export class EventService {
  constructor(private readonly repository = new EventRepository()) {}

  async list(context: RequestContext, query: EventListQuery) {
    const includeDrafts = hasAny(context, ["agenda.editar", "agenda.publicar"]);
    return (await this.repository.list(context.readOrganizationIds, query.from, query.to, includeDrafts, visibleAgendaSeries(context), context.actor.userId)).map(mapSummary);
  }

  async banner(context: RequestContext, id: string) {
    const banner = await bannerPrisma.agendaEventBanner.findFirst({
      where: { seriesId: id, series: { organizationId: { in: context.readOrganizationIds }, AND: [
        visibleAgendaSeries(context),
        { OR: [{ status: { not: "RASCUNHO" } }, { visibility: "SUPERVISORS" }, ...(context.actor.userId ? [{ createdById: context.actor.userId }] : [])] },
      ] } },
      select: { dataUrl: true },
    });
    if (!banner) throw new AppError(404, "AGENDA_BANNER_NOT_FOUND", "Banner não encontrado.");
    return { bannerDataUrl: banner.dataUrl };
  }

  async get(context: RequestContext, id: string, occurrenceId?: string) {
    const event = await this.assertEvent(context, id);
    if (occurrenceId && !event.occurrences.some((occurrence) => occurrence.id === occurrenceId)) {
      throw new AppError(404, "AGENDA_OCCURRENCE_NOT_FOUND", "Ocorrência não encontrada.");
    }
    const role = await this.accessRole(context, event);
    if (event.visibility !== "SUPERVISORS" && event.status === "RASCUNHO" && role !== "MANAGER" && role !== "LEADER") throw new AppError(404, "AGENDA_EVENT_NOT_FOUND", "Evento não encontrado.");
    if (event.visibility !== "SUPERVISORS" && event.status !== "RASCUNHO" && role === "SUMMARY") throw new AppError(403, "AGENDA_EVENT_DETAIL_FORBIDDEN", "Os detalhes deste evento são restritos aos participantes.");
    return mapDetail(event, role, context.actor.userId, occurrenceId, context);
  }

  async availability(context: RequestContext, payload: Pick<EventPayload, "startsAt" | "endsAt" | "timezone" | "recurrence">) {
    const organizationId = requireWriteOrganization(context);
    const organization = await bannerPrisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { timezone: true } });
    const dates = recurrenceDates({ ...payload, timezone: organization.timezone });
    if (!dates.length) return { conflicts: [] };
    const duration = payload.endsAt.getTime() - payload.startsAt.getTime();
    const spaces = await bannerPrisma.agendaSpace.findMany({ where: { organizationId, isActive: true }, select: { id: true, preparationMinutes: true, cleanupMinutes: true } });
    const reservations = await bannerPrisma.agendaReservation.findMany({
      where: { organizationId, status: "ATIVA", spaceId: { in: spaces.map((space) => space.id) },
        effectiveStartsAt: { lt: new Date(dates.at(-1)!.getTime() + duration + Math.max(0, ...spaces.map((s) => s.cleanupMinutes)) * 60_000) },
        effectiveEndsAt: { gt: new Date(dates[0].getTime() - Math.max(0, ...spaces.map((s) => s.preparationMinutes)) * 60_000) } },
      select: { spaceId: true, effectiveStartsAt: true, effectiveEndsAt: true },
    });
    return { conflicts: spaces.flatMap((space) => {
      const booked = reservations.filter((item) => item.spaceId === space.id);
      const before = space.preparationMinutes * 60_000;
      const after = duration + space.cleanupMinutes * 60_000;
      const conflict = dates.find((date, index) => {
        const start = date.getTime();
        return (index > 0 && dates[index - 1].getTime() + after > start - before)
          || booked.some((item) => item.effectiveStartsAt.getTime() < start + after && item.effectiveEndsAt.getTime() > start - before);
      });
      return conflict ? [{ spaceId: space.id, startsAt: conflict.toISOString() }] : [];
    }) };
  }

  async create(context: RequestContext, payload: EventPayload) {
    const organizationId = requireWriteOrganization(context);
    if (!context.permissions.has("agenda.criar")) throw new AppError(403, "PERMISSION_DENIED", "Você não pode criar eventos.");
    return this.withReservationConflict(runAudited(context.actor, async (tx, audit) => {
      const organization = await tx.organization.findUnique({ where: { id: organizationId }, select: { timezone: true } });
      if (!organization) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organização não encontrada.");
      payload = { ...payload, timezone: organization.timezone };
      const participants = uniquePeople(payload.participants);
      const leaderIds = [...new Set(payload.leaderIds)];
      await assertPeople(tx, organizationId, leaderIds, participants);
      const dates = recurrenceDates(payload);
      const duration = payload.endsAt.getTime() - payload.startsAt.getTime();
      if (!dates.length) throw new AppError(400, "EMPTY_RECURRENCE", "A recorrência não gerou ocorrências no período.");
      const horizon = addUtcMonths(payload.startsAt, 12);
      const event = await tx.agendaEventSeries.create({ data: {
        organizationId, createdById: context.actor.userId!, title: payload.title, description: payload.description,
        visibility: eventVisibility(context, payload.visibility),
        color: payload.color, allDay: payload.allDay, timezone: payload.timezone, startsAt: payload.startsAt,
        endsAt: payload.endsAt, locationType: payload.locationType, externalLocationName: payload.externalLocationName,
        externalAddress: payload.externalAddress, rrule: rruleValue(payload), recurrenceUntil: payload.recurrence?.endsAtLocal || payload.recurrence?.count ? dates.at(-1) : null,
        occurrenceHorizonAt: horizon, participantVisibility: payload.participantVisibility,
        leaders: { create: leaderIds.map((personId) => ({ personId, addedById: context.actor.userId! })) },
        participants: { create: participants },
        reminders: { create: [...new Set(payload.reminderMinutes)].map((minutesBefore) => ({ minutesBefore })) },
        occurrences: { create: dates.map((startsAt, sequence) => ({ sequence: sequence + 1, originalStartsAt: startsAt, startsAt, endsAt: new Date(startsAt.getTime() + duration), externalLocationName: payload.externalLocationName, externalAddress: payload.externalAddress })) },
      }, include: { occurrences: true } });
      await reserveSpaces(tx, organizationId, event.occurrences, payload.spaceIds, context.actor.userId!);
      if (participants.length) await tx.agendaOccurrenceResponse.createMany({ data: event.occurrences.flatMap((occurrence) => participants.map((participant) => ({ occurrenceId: occurrence.id, personId: participant.personId }))) });
      await saveEventBanner(tx, event.id, payload.bannerDataUrl);
      await audit({ organizationId, module: "AGENDA", action: "criar_evento", targetType: "AgendaEventSeries", targetId: event.id, after: eventSnapshot(event), personIds: [...leaderIds, ...participants.map((item) => item.personId)] });
      const created = await this.assertEvent(context, event.id, tx);
      return mapDetail(created, "MANAGER", context.actor.userId, undefined, context);
    }));
  }

  async update(context: RequestContext, id: string, payload: EventUpdate) {
    return this.withReservationConflict(runAudited(context.actor, async (tx, audit) => {
      await lockAgendaSeries(tx, id);
      const existing = await this.assertEvent(context, id, tx);
      if (payload.visibility !== undefined && payload.visibility !== existing.visibility) {
        if (existing.createdById !== context.actor.userId || payload.scope === "THIS") throw new AppError(403, "AGENDA_VISIBILITY_FORBIDDEN", "Somente o autor pode alterar a visibilidade da série.");
        eventVisibility(context, payload.visibility);
      }
      if (payload.scope === "THIS" && payload.bannerDataUrl !== undefined) throw new AppError(400, "AGENDA_BANNER_SCOPE", "O banner pertence à série.");
      await this.assertCanManage(context, existing, tx, payload.scope === "SERIES" && (payload.recurrence !== undefined || payload.leaderIds !== undefined));
      const before = eventSnapshot(existing);
      const newParticipantIds = payload.scope !== "THIS" && payload.participants
        ? participantNotificationIds(
            existing.participants.map((item) => ({ personId: item.personId, type: item.type })),
            payload.participants,
          )
        : [];
      let occurrenceMaterialChange: boolean | undefined;
      if (payload.scope === "THIS") {
        const occurrence = await this.occurrenceOf(tx, existing.id, payload.occurrenceId!);
        const nextStartsAt = payload.startsAt ?? occurrence.startsAt;
        const nextEndsAt = payload.endsAt ?? occurrence.endsAt;
        const spaces = new Set(existing.occurrences.find((item) => item.id === occurrence.id)
          ?.reservations.filter((item) => item.status === "ATIVA").map((item) => item.spaceId));
        occurrenceMaterialChange = nextStartsAt.getTime() !== occurrence.startsAt.getTime()
          || nextEndsAt.getTime() !== occurrence.endsAt.getTime()
          || (payload.locationType !== undefined && payload.locationType !== (occurrence.locationTypeOverride ?? existing.locationType))
          || (payload.externalLocationName !== undefined && payload.externalLocationName !== (occurrence.externalLocationName ?? existing.externalLocationName))
          || (payload.externalAddress !== undefined && payload.externalAddress !== (occurrence.externalAddress ?? existing.externalAddress))
          || (payload.spaceIds !== undefined && (new Set(payload.spaceIds).size !== spaces.size || payload.spaceIds.some((id) => !spaces.has(id))));
        if (nextEndsAt <= nextStartsAt) throw new AppError(400, "INVALID_EVENT_INTERVAL", "O término deve ser posterior ao início.");
        await tx.agendaOccurrence.update({ where: { id: occurrence.id }, data: {
          startsAt: payload.startsAt, endsAt: payload.endsAt, titleOverride: payload.title,
          descriptionOverride: payload.description, colorOverride: payload.color,
          locationTypeOverride: payload.locationType, externalLocationName: payload.externalLocationName, externalAddress: payload.externalAddress,
        } });
        if (occurrenceMaterialChange) {
          await this.reconcileOccurrenceReservations(tx, {
            organizationId: existing.organizationId,
            occurrenceId: occurrence.id,
            startsAt: nextStartsAt,
            endsAt: nextEndsAt,
            locationType: payload.locationType ?? occurrence.locationTypeOverride ?? existing.locationType,
            requestedSpaceIds: payload.spaceIds,
            actorId: context.actor.userId!,
          });
        }
        if (occurrenceMaterialChange) await this.resetOccurrence(tx, occurrence.id);
      } else if (payload.scope === "THIS_AND_FUTURE") {
        const pivot = await this.occurrenceOf(tx, existing.id, payload.occurrenceId!);
        const splitStartsAt = payload.startsAt ?? pivot.startsAt;
        const splitTimezone = payload.timezone ?? existing.timezone;
        const splitRrule = payload.recurrence === undefined
          ? existing.rrule ? recurrenceWithStart(existing.rrule, splitStartsAt, splitTimezone) : null
          : payload.recurrence ? recurrenceWithStart(JSON.stringify(payload.recurrence), splitStartsAt, splitTimezone) : null;
        const newSeries = await tx.agendaEventSeries.create({ data: {
          organizationId: existing.organizationId, createdById: existing.createdById, title: payload.title ?? existing.title,
          description: payload.description ?? existing.description, color: payload.color ?? existing.color, status: existing.status,
          visibility: payload.visibility ?? existing.visibility,
          allDay: payload.allDay ?? existing.allDay, timezone: payload.timezone ?? existing.timezone,
          startsAt: splitStartsAt, endsAt: payload.endsAt ?? pivot.endsAt,
          locationType: payload.locationType ?? existing.locationType, externalLocationName: payload.externalLocationName ?? existing.externalLocationName,
          externalAddress: payload.externalAddress ?? existing.externalAddress,
          rrule: splitRrule,
          participantVisibility: payload.participantVisibility ?? existing.participantVisibility,
        } });
        await saveEventBanner(tx, newSeries.id, payload.bannerDataUrl === undefined ? (await tx.agendaEventBanner.findUnique({ where: { seriesId: existing.id } }))?.dataUrl : payload.bannerDataUrl);
        await tx.agendaOccurrence.updateMany({ where: { seriesId: existing.id, startsAt: { gte: pivot.startsAt } }, data: { seriesId: newSeries.id } });
        if (existing.rrule) {
          const lastPrevious = await tx.agendaOccurrence.findFirst({
            where: { seriesId: existing.id },
            orderBy: { startsAt: "desc" },
            select: { startsAt: true },
          });
          await tx.agendaEventSeries.update({
            where: { id: existing.id },
            data: {
              rrule: truncateRecurrenceBefore(existing.rrule, pivot.startsAt, existing.timezone),
              recurrenceUntil: lastPrevious?.startsAt ?? null,
              occurrenceHorizonAt: pivot.startsAt,
            },
          });
        }
        await this.copySeriesRelations(tx, existing, newSeries.id, payload);
        if (payload.recurrence) {
          const moved = await tx.agendaOccurrence.findMany({
            where: { seriesId: newSeries.id },
            include: { reservations: { where: { status: "ATIVA" }, select: { spaceId: true } } },
          });
          const inheritedSpaceIds = [...new Set(moved.flatMap((occurrence) => occurrence.reservations.map((reservation) => reservation.spaceId)))];
          const spaceIds = (payload.locationType ?? existing.locationType) === "EXTERNO" ? [] : payload.spaceIds ?? inheritedSpaceIds;
          const materializationStart = payload.startsAt ?? pivot.startsAt;
          await materializeAgendaSeries(tx, newSeries.id, {
            now: materializationStart,
            from: materializationStart,
            horizon: addUtcMonths(materializationStart, 12),
            replaceFrom: pivot.startsAt,
            spaceIds,
          });
        } else if (payload.recurrence === null) {
          const extraOccurrences = await tx.agendaOccurrence.findMany({
            where: { seriesId: newSeries.id, id: { not: pivot.id } },
            select: { id: true },
          });
          const extraIds = extraOccurrences.map((occurrence) => occurrence.id);
          if (extraIds.length) {
            await tx.agendaReservation.deleteMany({ where: { occurrenceId: { in: extraIds } } });
            await tx.agendaOccurrence.deleteMany({ where: { id: { in: extraIds } } });
          }
          await tx.agendaEventSeries.update({ where: { id: newSeries.id }, data: { recurrenceUntil: null, occurrenceHorizonAt: null } });
        } else if (payload.startsAt || payload.endsAt) {
          const startDelta = (payload.startsAt ?? pivot.startsAt).getTime() - pivot.startsAt.getTime();
          const duration = (payload.endsAt ?? pivot.endsAt).getTime() - (payload.startsAt ?? pivot.startsAt).getTime();
          const moved = await tx.agendaOccurrence.findMany({ where: { seriesId: newSeries.id }, orderBy: { startsAt: "asc" } });
          for (const occurrence of moved) {
            const startsAt = new Date(occurrence.startsAt.getTime() + startDelta);
            const endsAt = new Date(startsAt.getTime() + duration);
            await tx.agendaOccurrence.update({ where: { id: occurrence.id }, data: { originalStartsAt: startsAt, startsAt, endsAt } });
          }
        }
        if (!payload.recurrence && isMaterialChange(payload)) {
          const moved = await tx.agendaOccurrence.findMany({ where: { seriesId: newSeries.id } });
          for (const occurrence of moved) {
            await this.reconcileOccurrenceReservations(tx, {
              organizationId: existing.organizationId,
              occurrenceId: occurrence.id,
              startsAt: occurrence.startsAt,
              endsAt: occurrence.endsAt,
              locationType: payload.locationType ?? occurrence.locationTypeOverride ?? existing.locationType,
              requestedSpaceIds: payload.spaceIds,
              actorId: context.actor.userId!,
            });
          }
        }
        if (isMaterialChange(payload)) {
          const moved = await tx.agendaOccurrence.findMany({ where: { seriesId: newSeries.id }, select: { id: true } });
          for (const occurrence of moved) await this.resetOccurrence(tx, occurrence.id);
        }
      } else {
        if (payload.leaderIds || payload.participants) await assertPeople(tx, existing.organizationId, payload.leaderIds ?? existing.leaders.map((item) => item.personId), payload.participants ?? existing.participants.map((item) => ({ personId: item.personId, type: item.type })));
        const nextRrule = payload.recurrence === undefined
          ? existing.rrule && payload.startsAt ? recurrenceWithStart(existing.rrule, payload.startsAt, payload.timezone ?? existing.timezone) : undefined
          : payload.recurrence ? recurrenceWithStart(
              JSON.stringify(payload.recurrence),
              payload.startsAt ?? existing.startsAt,
              payload.timezone ?? existing.timezone,
            ) : null;
        await tx.agendaEventSeries.update({ where: { id }, data: {
          title: payload.title, description: payload.description, color: payload.color, allDay: payload.allDay, visibility: payload.visibility,
          timezone: payload.timezone, startsAt: payload.startsAt, endsAt: payload.endsAt, locationType: payload.locationType,
          externalLocationName: payload.externalLocationName, externalAddress: payload.externalAddress,
          participantVisibility: payload.participantVisibility,
          rrule: nextRrule,
        } });
        await this.syncRelations(tx, existing, payload, context.actor.userId!);
        if (payload.recurrence) {
          const now = new Date();
          const future = existing.occurrences.filter((item) => item.startsAt >= now);
          const futureIds = future.map((item) => item.id);
          const existingSpaceIds = [...new Set(future.flatMap((item) => item.reservations.filter((reservation) => reservation.status === "ATIVA").map((reservation) => reservation.spaceId)))];
          await tx.agendaReservation.deleteMany({ where: { occurrenceId: { in: futureIds } } });
          await tx.agendaOccurrence.deleteMany({ where: { id: { in: futureIds } } });
          const startsAt = payload.startsAt ?? existing.startsAt;
          const endsAt = payload.endsAt ?? existing.endsAt;
          const dates = expandRecurrence({ ...payload.recurrence, timezone: payload.timezone ?? existing.timezone }, { from: now, until: addUtcMonths(startsAt, 12) });
          const pastMax = existing.occurrences.filter((item) => item.startsAt < now).reduce((max, item) => Math.max(max, item.sequence), 0);
          const created = await tx.agendaOccurrence.createManyAndReturn({ data: dates.map((date, index) => ({
            seriesId: existing.id, sequence: pastMax + index + 1, originalStartsAt: date, startsAt: date,
            endsAt: new Date(date.getTime() + (endsAt.getTime() - startsAt.getTime())),
            externalLocationName: payload.externalLocationName ?? existing.externalLocationName,
            externalAddress: payload.externalAddress ?? existing.externalAddress,
          })) });
          const participants = uniquePeople(payload.participants ?? existing.participants.map((item) => ({ personId: item.personId, type: item.type })));
          if (participants.length) await tx.agendaOccurrenceResponse.createMany({ data: created.flatMap((occurrence) => participants.map((item) => ({ occurrenceId: occurrence.id, personId: item.personId }))) });
          const targetSpaceIds = (payload.locationType ?? existing.locationType) === "EXTERNO" ? [] : payload.spaceIds ?? existingSpaceIds;
          await reserveSpaces(tx, existing.organizationId, created, targetSpaceIds, context.actor.userId!);
          await tx.agendaEventSeries.update({ where: { id: existing.id }, data: { occurrenceHorizonAt: addUtcMonths(startsAt, 12), recurrenceUntil: payload.recurrence.endsAtLocal || payload.recurrence.count ? dates.at(-1) : null } });
        } else if (payload.recurrence === null) {
          const now = new Date();
          const future = existing.occurrences.filter((item) => item.startsAt >= now);
          const keep = future[0];
          const removeIds = future.slice(1).map((item) => item.id);
          if (removeIds.length) {
            await tx.agendaReservation.deleteMany({ where: { occurrenceId: { in: removeIds } } });
            await tx.agendaOccurrence.deleteMany({ where: { id: { in: removeIds } } });
          }
          if (keep && (payload.startsAt || payload.endsAt)) {
            const startsAt = payload.startsAt ?? keep.startsAt;
            const endsAt = payload.endsAt ?? new Date(startsAt.getTime() + (existing.endsAt.getTime() - existing.startsAt.getTime()));
            await tx.agendaOccurrence.update({ where: { id: keep.id }, data: { originalStartsAt: startsAt, startsAt, endsAt } });
          }
          await tx.agendaEventSeries.update({ where: { id }, data: { recurrenceUntil: null, occurrenceHorizonAt: null } });
        } else if (payload.startsAt || payload.endsAt) {
          const startDelta = (payload.startsAt ?? existing.startsAt).getTime() - existing.startsAt.getTime();
          const duration = (payload.endsAt ?? existing.endsAt).getTime() - (payload.startsAt ?? existing.startsAt).getTime();
          const future = existing.occurrences.filter((item) => item.startsAt >= new Date());
          for (const occurrence of future) {
            const startsAt = new Date(occurrence.startsAt.getTime() + startDelta);
            const endsAt = new Date(startsAt.getTime() + duration);
            await tx.agendaOccurrence.update({ where: { id: occurrence.id }, data: { originalStartsAt: startsAt, startsAt, endsAt } });
          }
        }
        if (!payload.recurrence && isMaterialChange(payload)) {
          const future = await tx.agendaOccurrence.findMany({ where: { seriesId: existing.id, startsAt: { gte: new Date() } } });
          for (const occurrence of future) {
            await this.reconcileOccurrenceReservations(tx, {
              organizationId: existing.organizationId,
              occurrenceId: occurrence.id,
              startsAt: occurrence.startsAt,
              endsAt: occurrence.endsAt,
              locationType: payload.locationType ?? occurrence.locationTypeOverride ?? existing.locationType,
              requestedSpaceIds: payload.spaceIds,
              actorId: context.actor.userId!,
            });
          }
        }
        if (isMaterialChange(payload)) {
          const future = existing.occurrences.filter((item) => item.startsAt >= new Date());
          for (const occurrence of future) await this.resetOccurrence(tx, occurrence.id);
        }
      }
      if (payload.scope === "SERIES") await saveEventBanner(tx, id, payload.bannerDataUrl);
      const updated = await this.assertEvent(context, payload.scope === "THIS_AND_FUTURE" ? (await tx.agendaOccurrence.findUnique({ where: { id: payload.occurrenceId! }, select: { seriesId: true } }))!.seriesId : id, tx);
      if (existing.visibility === "PUBLIC" && updated.visibility !== "PUBLIC") {
        const occurrenceIds = updated.occurrences.map((item) => item.id);
        await tx.agendaNotification.deleteMany({ where: {
          organizationId: updated.organizationId,
          OR: [{ linkUrl: `/app/agenda/eventos/${updated.id}` }, { occurrenceId: { in: occurrenceIds } }],
        } });
        await tx.agendaOutbox.updateMany({ where: {
          organizationId: updated.organizationId,
          status: { in: ["PENDENTE", "PROCESSANDO"] },
          OR: [
            { aggregateType: "AgendaEventSeries", aggregateId: updated.id },
            ...occurrenceIds.map((occurrenceId) => ({ idempotencyKey: { contains: `:${occurrenceId}:` } })),
          ],
        }, data: { status: "PROCESSADO", processedAt: new Date() } });
      }
      if (existing.status === "PUBLICADO" && (occurrenceMaterialChange ?? isMaterialChange(payload))) {
        const affectedIds = payload.scope === "THIS"
          ? [payload.occurrenceId!]
          : updated.occurrences.filter((occurrence) => occurrence.startsAt >= new Date() && occurrence.status === "AGENDADA").map((occurrence) => occurrence.id);
        await this.notifyOccurrences(tx, affectedIds, "changed", "A data, o horário ou o local do evento foi alterado. Confirme novamente sua participação.");
      }
      if (existing.status === "PUBLICADO" && newParticipantIds.length) {
        await this.notifyNewParticipants(tx, updated, newParticipantIds);
      }
      await audit({ organizationId: existing.organizationId, module: "AGENDA", action: "editar_evento", targetType: "AgendaEventSeries", targetId: updated.id, before, after: eventSnapshot(updated) });
      return mapDetail(updated, "MANAGER", context.actor.userId, payload.occurrenceId, context);
    }));
  }

  async publish(context: RequestContext, id: string) {
    if (!context.permissions.has("agenda.publicar")) throw new AppError(403, "PERMISSION_DENIED", "Você não pode publicar eventos.");
    return runAudited(context.actor, async (tx, audit) => {
      await lockAgendaSeries(tx, id);
      const event = await this.assertEvent(context, id, tx);
      if (event.visibility !== "PUBLIC" && event.createdById !== context.actor.userId) throw new AppError(403, "AGENDA_MANAGEMENT_FORBIDDEN", "Você não pode publicar este evento.");
      if (event.status !== "RASCUNHO") throw new AppError(409, "EVENT_ALREADY_PUBLISHED", "Somente rascunhos podem ser publicados.");
      const updated = await this.repository.setStatus(id, "PUBLICADO", tx);
      const recipients = new Map<string, { person: EventDetail["leaders"][number]["person"] }>();
      for (const leader of event.leaders) recipients.set(leader.personId, { person: leader.person });
      for (const participant of event.participants) recipients.set(participant.personId, { person: participant.person });
      const scaledPersonIds = [...new Set(event.occurrences.flatMap((occurrence) => occurrence.scale.map((item) => item.personId)))];
      if (scaledPersonIds.length) {
        const scaledPeople = await tx.person.findMany({ where: { id: { in: scaledPersonIds }, organizationId: event.organizationId }, include: { user: { select: { id: true, status: true } } } });
        for (const person of scaledPeople) recipients.set(person.id, { person });
      }
      const firstOccurrence = event.occurrences.find((item) => item.status === "AGENDADA");
      if (event.visibility !== "PUBLIC") recipients.clear();
      await enqueueAgendaNotifications(tx, [...recipients].flatMap(([personId, { person }]) => {
        const payload = {
          inApp: person.user?.status === "ATIVO" ? { userId: person.user.id, occurrenceId: firstOccurrence?.id, title: event.title, body: "Um evento foi publicado para você.", linkUrl: `/app/agenda/eventos/${event.id}` } : undefined,
          email: person.email ? { to: person.email, subject: `Evento: ${event.title}`, text: `O evento ${event.title} foi publicado.`, churchName: event.organization.name } : undefined,
        };
        return payload.inApp || payload.email ? [{ organizationId: event.organizationId, aggregateType: "AgendaEventSeries", aggregateId: event.id, idempotencyKey: `agenda:published:${event.id}:${personId}`, payload }] : [];
      }));
      await audit({ organizationId: event.organizationId, module: "AGENDA", action: "publicar_evento", targetType: "AgendaEventSeries", targetId: id, before: eventSnapshot(event), after: eventSnapshot(updated) });
      return updated;
    });
  }

  async cancel(context: RequestContext, id: string, payload: CancelPayload) {
    return runAudited(context.actor, async (tx, audit) => {
      await lockAgendaSeries(tx, id);
      const event = await this.assertEvent(context, id, tx);
      await this.assertCanManage(context, event, tx, payload.scope === "SERIES", "agenda.cancelar");
      const now = new Date();
      let affectedOccurrenceIds: string[] = [];
      if (payload.scope === "SERIES") {
        affectedOccurrenceIds = event.occurrences.filter((occurrence) => occurrence.startsAt >= now && occurrence.status === "AGENDADA").map((occurrence) => occurrence.id);
        await this.repository.setStatus(id, "CANCELADO", tx);
        await tx.agendaOccurrence.updateMany({ where: { seriesId: id, startsAt: { gte: now } }, data: { status: "CANCELADA", cancelledAt: now } });
        await tx.agendaReservation.updateMany({ where: { occurrence: { seriesId: id, startsAt: { gte: now } }, status: "ATIVA" }, data: { status: "LIBERADA", releasedAt: now } });
      } else {
        const occurrence = await this.occurrenceOf(tx, id, payload.occurrenceId!);
        const where = payload.scope === "THIS" ? { id: occurrence.id } : { seriesId: id, startsAt: { gte: occurrence.startsAt } };
        affectedOccurrenceIds = (await tx.agendaOccurrence.findMany({ where: { ...where, status: "AGENDADA" }, select: { id: true } })).map((item) => item.id);
        await tx.agendaOccurrence.updateMany({ where, data: { status: "CANCELADA", cancelledAt: now } });
        await tx.agendaReservation.updateMany({ where: { occurrence: where, status: "ATIVA" }, data: { status: "LIBERADA", releasedAt: now } });
        if (payload.scope === "THIS_AND_FUTURE" && event.rrule) {
          const lastPrevious = event.occurrences
            .filter((item) => item.startsAt < occurrence.startsAt)
            .sort((left, right) => right.startsAt.getTime() - left.startsAt.getTime())[0];
          await tx.agendaEventSeries.update({
            where: { id },
            data: {
              rrule: truncateRecurrenceBefore(event.rrule, occurrence.startsAt, event.timezone),
              recurrenceUntil: lastPrevious?.startsAt ?? null,
              occurrenceHorizonAt: occurrence.startsAt,
            },
          });
        }
      }
      if (event.status === "PUBLICADO") {
        const reason = payload.reason ? ` Motivo: ${payload.reason}` : "";
        await this.notifyOccurrences(tx, affectedOccurrenceIds, `cancelled:${payload.scope}`, `O evento foi cancelado.${reason}`);
      }
      await audit({ organizationId: event.organizationId, module: "AGENDA", action: "cancelar_evento", targetType: "AgendaEventSeries", targetId: id, before: eventSnapshot(event), after: { scope: payload.scope, reason: payload.reason } });
      return { ok: true };
    });
  }

  async removeDraft(context: RequestContext, id: string) {
    return runAudited(context.actor, async (tx, audit) => {
      await lockAgendaSeries(tx, id);
      const event = await this.assertEvent(context, id, tx);
      await this.assertCanManage(context, event, tx, true);
      if (event.status !== "RASCUNHO") throw new AppError(409, "PUBLISHED_EVENT_CANNOT_BE_DELETED", "Evento publicado deve ser cancelado.");
      await tx.agendaReservation.deleteMany({ where: { occurrence: { seriesId: id } } });
      await tx.agendaEventSeries.delete({ where: { id } });
      await audit({ organizationId: event.organizationId, module: "AGENDA", action: "excluir", targetType: "AgendaEventSeries", targetId: id, before: eventSnapshot(event) });
    });
  }

  async complete(context: RequestContext, id: string) {
    return runAudited(context.actor, async (tx, audit) => {
      await lockAgendaSeries(tx, id);
      const event = await this.assertEvent(context, id, tx);
      await this.assertCanManage(context, event, tx);
      assertCompletableStatus(event.status);
      const now = new Date();
      await tx.agendaOccurrence.updateMany({
        where: { seriesId: id, status: "AGENDADA", endsAt: { lte: now } },
        data: { status: "CONCLUIDA", completedAt: now },
      });
      await tx.agendaOccurrence.updateMany({
        where: { seriesId: id, status: "AGENDADA", endsAt: { gt: now } },
        data: { status: "CANCELADA", cancelledAt: now },
      });
      await tx.agendaReservation.updateMany({
        where: { occurrence: { seriesId: id, endsAt: { gt: now } }, status: "ATIVA" },
        data: { status: "LIBERADA", releasedAt: now },
      });
      const updated = await this.repository.setStatus(id, "CONCLUIDO", tx);
      await audit({
        organizationId: event.organizationId,
        module: "AGENDA",
        action: "concluir_evento",
        targetType: "AgendaEventSeries",
        targetId: id,
        before: eventSnapshot(event),
        after: eventSnapshot(updated),
      });
      return updated;
    });
  }

  private async assertEvent(context: RequestContext, id: string, db?: AgendaDb) {
    const event = await this.repository.findDetail(id, context.readOrganizationIds, db);
    if (!event || !canSeeAgendaSeries(context, event)) throw new AppError(404, "AGENDA_EVENT_NOT_FOUND", "Evento não encontrado.");
    return event;
  }

  private async accessRole(context: RequestContext, event: EventDetail) {
    if (event.createdById === context.actor.userId) return "MANAGER";
    if (event.visibility === "SUPERVISORS") return "SUMMARY";
    if (hasAny(context, [...MANAGEMENT_PERMISSIONS])) return "MANAGER";
    const personId = event.leaders.find((item) => item.person.user?.id === context.actor.userId)?.personId;
    if (personId) return "LEADER";
    if (event.participants.some((item) => item.person.user?.id === context.actor.userId)
      || event.occurrences.some((occurrence) => occurrence.scale.some((item) => item.person.user?.id === context.actor.userId))) return "PARTICIPANT";
    return "SUMMARY";
  }

  private async assertCanManage(context: RequestContext, event: EventDetail, db: AgendaDb, ownerOnly = false, permission = "agenda.editar") {
    if (event.visibility !== "PUBLIC" && event.createdById !== context.actor.userId) throw new AppError(403, "AGENDA_MANAGEMENT_FORBIDDEN", "Você não pode gerenciar este evento.");
    if (context.permissions.has(permission as never) && (!ownerOnly || event.createdById === context.actor.userId || context.permissions.has("agenda.publicar"))) return;
    if (!ownerOnly && event.leaders.some((leader) => leader.person.user?.id === context.actor.userId)) return;
    throw new AppError(403, "AGENDA_MANAGEMENT_FORBIDDEN", "Você não pode gerenciar este evento.");
  }

  private async occurrenceOf(db: AgendaDb, seriesId: string, occurrenceId: string) {
    const occurrence = await db.agendaOccurrence.findFirst({ where: { id: occurrenceId, seriesId } });
    if (!occurrence) throw new AppError(404, "AGENDA_OCCURRENCE_NOT_FOUND", "Ocorrência não encontrada.");
    return occurrence;
  }

  private async resetOccurrence(db: AgendaDb, occurrenceId: string) {
    await db.agendaOccurrenceResponse.updateMany({ where: { occurrenceId }, data: { response: "PENDENTE", acknowledgedAt: null, justification: null, respondedAt: null, recordedById: null } });
    await db.agendaOccurrenceScale.updateMany({ where: { occurrenceId }, data: { status: "PENDENTE", respondedAt: null, recordedById: null } });
  }

  private async syncRelations(db: AgendaDb, existing: EventDetail, payload: EventUpdate, actorId: string) {
    if (payload.leaderIds) {
      await db.agendaEventLeader.deleteMany({ where: { seriesId: existing.id } });
      await db.agendaEventLeader.createMany({ data: [...new Set(payload.leaderIds)].map((personId) => ({ seriesId: existing.id, personId, addedById: actorId })) });
    }
    if (payload.participants) {
      const participants = uniquePeople(payload.participants);
      await db.agendaSeriesParticipant.deleteMany({ where: { seriesId: existing.id } });
      await db.agendaSeriesParticipant.createMany({ data: participants.map((item) => ({ seriesId: existing.id, ...item })) });
      const future = existing.occurrences.filter((occurrence) => occurrence.startsAt >= new Date());
      await db.agendaOccurrenceResponse.deleteMany({ where: { occurrenceId: { in: future.map((item) => item.id) } } });
      await db.agendaOccurrenceResponse.createMany({ data: future.flatMap((occurrence) => participants.map((item) => ({ occurrenceId: occurrence.id, personId: item.personId }))) });
    }
    if (payload.reminderMinutes) {
      const plan = reminderPlan(existing.reminders.map((item) => item.minutesBefore), payload.reminderMinutes);
      if (plan.remove.length) {
        await db.agendaReminder.deleteMany({ where: { seriesId: existing.id, minutesBefore: { in: plan.remove } } });
      }
      if (plan.add.length) {
        await db.agendaReminder.createMany({ data: plan.add.map((minutesBefore) => ({ seriesId: existing.id, minutesBefore })) });
      }
    }
  }

  private async copySeriesRelations(db: AgendaDb, existing: EventDetail, newSeriesId: string, payload: EventUpdate) {
    const leaders = payload.leaderIds ?? existing.leaders.map((item) => item.personId);
    const participants = payload.participants ?? existing.participants.map((item) => ({ personId: item.personId, type: item.type }));
    await db.agendaEventLeader.createMany({ data: leaders.map((personId) => ({ seriesId: newSeriesId, personId, addedById: existing.createdById })) });
    const selectedParticipants = uniquePeople(participants);
    await db.agendaSeriesParticipant.createMany({ data: selectedParticipants.map((item) => ({ seriesId: newSeriesId, ...item })) });
    const occurrenceIds = (await db.agendaOccurrence.findMany({ where: { seriesId: newSeriesId }, select: { id: true } })).map((item) => item.id);
    if (occurrenceIds.length) {
      const selectedPersonIds = selectedParticipants.map((item) => item.personId);
      await db.agendaOccurrenceResponse.deleteMany({ where: {
        occurrenceId: { in: occurrenceIds },
        ...(selectedPersonIds.length ? { personId: { notIn: selectedPersonIds } } : {}),
      } });
      if (selectedParticipants.length) {
        await db.agendaOccurrenceResponse.createMany({
          data: occurrenceIds.flatMap((occurrenceId) => selectedParticipants.map((item) => ({ occurrenceId, personId: item.personId }))),
          skipDuplicates: true,
        });
      }
    }
    const reminders = payload.reminderMinutes ?? existing.reminders.map((item) => item.minutesBefore);
    if (reminders.length) {
      await db.agendaReminder.createMany({ data: [...new Set(reminders)].map((minutesBefore) => ({ seriesId: newSeriesId, minutesBefore })) });
    }
  }

  private async reconcileOccurrenceReservations(db: AgendaDb, input: {
    organizationId: string;
    occurrenceId: string;
    startsAt: Date;
    endsAt: Date;
    locationType: "INTERNO" | "EXTERNO";
    requestedSpaceIds?: string[];
    actorId: string;
  }) {
    const reservations = await db.agendaReservation.findMany({
      where: { occurrenceId: input.occurrenceId, status: "ATIVA" },
      include: { space: true },
    });
    const plan = reservationSpacePlan(
      reservations.map((item) => item.spaceId),
      input.requestedSpaceIds,
      input.locationType,
    );
    const targetSpaceIds = [...plan.keep, ...plan.add];
    if (targetSpaceIds.length) {
      const validSpaces = await db.agendaSpace.count({
        where: { id: { in: targetSpaceIds }, organizationId: input.organizationId, isActive: true },
      });
      if (validSpaces !== targetSpaceIds.length) {
        throw new AppError(400, "INVALID_AGENDA_SPACE", "Um ou mais espaços não pertencem à organização ou estão inativos.");
      }
    }
    if (plan.release.length) {
      await db.agendaReservation.updateMany({
        where: { occurrenceId: input.occurrenceId, spaceId: { in: plan.release }, status: "ATIVA" },
        data: { status: "LIBERADA", releasedAt: new Date() },
      });
    }
    for (const reservation of reservations.filter((item) => plan.keep.includes(item.spaceId))) {
      await db.agendaReservation.update({
        where: { id: reservation.id },
        data: {
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          effectiveStartsAt: new Date(input.startsAt.getTime() - reservation.space.preparationMinutes * 60_000),
          effectiveEndsAt: new Date(input.endsAt.getTime() + reservation.space.cleanupMinutes * 60_000),
        },
      });
    }
    if (plan.add.length) {
      await reserveSpaces(db, input.organizationId, [{ id: input.occurrenceId, startsAt: input.startsAt, endsAt: input.endsAt }], plan.add, input.actorId);
    }
  }

  private async notifyOccurrences(db: AgendaDb, occurrenceIds: string[], kind: string, body: string) {
    for (const occurrenceId of [...new Set(occurrenceIds)]) {
      const audience = await loadOccurrenceRecipients(db, occurrenceId);
      if (!audience) continue;
      const notifications = audience.recipients.flatMap((recipient) => {
        const notification = agendaRecipientNotification({
          recipient,
          organizationId: audience.occurrence.series.organizationId,
          churchName: audience.occurrence.series.organization.name,
          seriesId: audience.occurrence.seriesId,
          occurrenceId,
          eventTitle: audience.occurrence.series.title,
          kind: `${kind}:${audience.occurrence.updatedAt.toISOString()}`,
          body,
        });
        return notification ? [notification] : [];
      });
      await enqueueAgendaNotifications(db, notifications);
    }
  }

  private async notifyNewParticipants(db: AgendaDb, event: EventDetail, personIds: string[]) {
    if (event.visibility !== "PUBLIC") return;
    const people = await db.person.findMany({
      where: { id: { in: personIds }, organizationId: event.organizationId, status: "ATIVO", bond: "MEMBRO" },
      include: { user: { select: { id: true, status: true } } },
    });
    const occurrence = event.occurrences.find((item) => item.status === "AGENDADA" && item.startsAt >= new Date())
      ?? event.occurrences.find((item) => item.status === "AGENDADA");
    await enqueueAgendaNotifications(db, uniqueAgendaRecipients(people).flatMap((person) => {
      const notification = agendaRecipientNotification({
        recipient: person,
        organizationId: event.organizationId,
        churchName: event.organization.name,
        seriesId: event.id,
        occurrenceId: occurrence?.id,
        eventTitle: event.title,
        kind: `participant-added:${event.updatedAt.toISOString()}`,
        body: "Você foi incluído neste evento.",
      });
      return notification ? [notification] : [];
    }));
  }

  private async withReservationConflict<T>(promise: Promise<T>) {
    try {
      return await promise;
    } catch (error) {
      if (isReservationConstraintError(error)) throw new AppError(409, "AGENDA_RESERVATION_CONFLICT", "Um ou mais espaços já estão reservados neste período.");
      throw error;
    }
  }
}
