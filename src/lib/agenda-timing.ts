import type { FastifyRequest } from "fastify";

export async function timeAgenda<T>(request: FastifyRequest, phase: string, run: () => Promise<T>): Promise<T> {
  if (process.env.IEZER_AGENDA_TIMING !== "1" || !request.url.startsWith("/api/agenda/eventos")) return run();
  const start = performance.now();
  try {
    return await run();
  } finally {
    request.log.info({ phase, elapsedMs: Math.round(performance.now() - start) }, "agenda timing");
  }
}
