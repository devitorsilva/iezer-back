import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { RequestContext } from "../../src/lib/access.js";
import { canSeeAgendaSeries } from "../../src/modules/agenda/visibility.js";

test("private events are author-only; delegated supervision is organization-scoped", () => {
  const context = {
    actor: { userId: "member" },
    readOrganizationIds: ["org1", "org2"],
    agendaSupervisorOrganizationIds: ["org1"],
  } as RequestContext;
  const series = { organizationId: "org1", createdById: "other" };
  assert.equal(canSeeAgendaSeries(context, { ...series, visibility: "PRIVATE" }), false);
  assert.equal(canSeeAgendaSeries(context, { ...series, visibility: "PRIVATE", createdById: "member" }), true);
  assert.equal(canSeeAgendaSeries(context, { ...series, visibility: "SUPERVISORS" }), true);
  assert.equal(canSeeAgendaSeries(context, { ...series, visibility: "SUPERVISORS", organizationId: "org2" }), false);
  assert.equal(canSeeAgendaSeries(context, { ...series, visibility: "PUBLIC", organizationId: "org3" }), false);
});
