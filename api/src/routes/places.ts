// GET /api/places — every place on the campus (for the organizer form, and later the map).
import { Router } from "express";
import { requireAuth } from "../auth/session.js";
import { prisma } from "../db.js";

export const placesRouter = Router();

placesRouter.use(requireAuth);

placesRouter.get("/", async (_req, res) => {
  const places = await prisma.place.findMany({
    select: { id: true, name: true, type: true, latitude: true, longitude: true },
    orderBy: { name: "asc" },
  });
  res.json(places);
});