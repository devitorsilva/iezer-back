import assert from "node:assert/strict";
import test from "node:test";
import { saveEventBanner } from "../../src/modules/agenda/eventos/banner.js";
import type { AgendaDb } from "../../src/modules/agenda/eventos/repository.js";
import { eventUpdateSchema } from "../../src/modules/agenda/eventos/schemas.js";

test("partial event updates preserve omitted fields and explicit empty lists", () => {
  const image = "data:image/png;base64," + Buffer.from("89504e470d0a1a0a", "hex").toString("base64");
  for (const bannerDataUrl of [image, null]) {
    assert.deepEqual(eventUpdateSchema.parse({ scope: "SERIES", bannerDataUrl }), {
      scope: "SERIES",
      bannerDataUrl,
    });
  }
  const occurrencePatch = { scope: "THIS", occurrenceId: "cltestoccurrence0000000000", title: "Novo titulo" };
  assert.deepEqual(eventUpdateSchema.parse(occurrencePatch), occurrencePatch);
  const clearLists = { scope: "SERIES", participants: [], spaceIds: [], reminderMinutes: [] };
  assert.deepEqual(eventUpdateSchema.parse(clearLists), clearLists);
});

test("banner writes distinguish omission, replacement and removal", async () => {
  const writes: unknown[] = [];
  const db = { agendaEventBanner: {
    upsert: async (data: unknown) => { writes.push(data); },
    deleteMany: async (data: unknown) => { writes.push(data); },
  } } as unknown as AgendaDb;
  const seriesId = "series-test";
  await saveEventBanner(db, seriesId, undefined);
  assert.equal(writes.length, 0);

  const dataUrl = "data:image/png;base64," + Buffer.from("89504e470d0a1a0a", "hex").toString("base64");
  await saveEventBanner(db, seriesId, dataUrl);
  await assert.rejects(saveEventBanner(db, seriesId, "data:image/jpeg;base64,AAAA"), { code: "INVALID_AGENDA_BANNER" });
  await saveEventBanner(db, seriesId, null);
  assert.deepEqual(writes, [
    { where: { seriesId }, create: { seriesId, dataUrl }, update: { dataUrl } },
    { where: { seriesId } },
  ]);
});
