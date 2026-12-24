import { AppError } from "../../../lib/errors.js";
import type { AgendaDb } from "./repository.js";

export async function saveEventBanner(db: AgendaDb, seriesId: string, dataUrl: string | null | undefined) {
  if (dataUrl === undefined) return;
  if (dataUrl === null) {
    await db.agendaEventBanner.deleteMany({ where: { seriesId } });
    return;
  }
  const [header, encoded] = dataUrl.split(",");
  const bytes = Buffer.from(encoded, "base64");
  const valid = header === "data:image/png;base64" ? bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
    : header === "data:image/jpeg;base64" ? bytes.subarray(0, 3).toString("hex") === "ffd8ff"
    : header === "data:image/webp;base64" && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!valid || bytes.length > 5 * 1024 * 1024 || bytes.toString("base64") !== encoded) {
    throw new AppError(400, "INVALID_AGENDA_BANNER", "Envie um banner JPEG, PNG ou WebP de até 5 MB.");
  }
  await db.agendaEventBanner.upsert({ where: { seriesId }, create: { seriesId, dataUrl }, update: { dataUrl } });
}
