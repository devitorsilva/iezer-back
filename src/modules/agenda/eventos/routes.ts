import type { FastifyPluginAsync } from "fastify";
import { requirePermission } from "../../../lib/access.js";
import { EventController } from "./controller.js";

const controller = new EventController();

export const agendaEventRoutes: FastifyPluginAsync = async (app) => {
  app.get("/eventos", controller.list);
  app.get("/eventos/:id", controller.get);
  app.get("/eventos/:id/banner", controller.banner);
  app.post("/eventos", { bodyLimit: 7_100_000, preHandler: requirePermission("agenda.criar") }, controller.create);
  app.post("/eventos/disponibilidade", { preHandler: requirePermission("agenda.criar") }, controller.availability);
  app.patch("/eventos/:id", { bodyLimit: 7_100_000 }, controller.update);
  app.post("/eventos/:id/publicar", controller.publish);
  app.post("/eventos/:id/cancelar", controller.cancel);
  app.post("/eventos/:id/concluir", controller.complete);
  app.delete("/eventos/:id", controller.remove);
};
