// GET    /api/places      — every place on the campus (organizer form, later the map)
// POST   /api/places      — add a place (organizers only)
// DELETE /api/places/:id  — remove a place (organizers only). Its events stay, without a place.
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireOrganizer } from "../auth/session.js";
import { prisma } from "../db.js";

export const placesRouter = Router();

placesRouter.use(requireAuth);

const placeSelect = { id: true, name: true, type: true, latitude: true, longitude: true } as const;

placesRouter.get("/", async (_req, res) => {
  const places = await prisma.place.findMany({ select: placeSelect, orderBy: { name: "asc" } });
  res.json(places);
});

const placeBody = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(["SCHOOL", "ASSOCIATION", "SPORT", "OUTDOOR", "OTHER"]),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

placesRouter.post("/", requireOrganizer, async (req, res) => {
  const place = placeBody.parse(req.body);

  // Names are unique (see schema.prisma): say it clearly instead of failing with a 500.
  const sameName = await prisma.place.count({ where: { name: place.name } });
  if (sameName) {
    res.status(409).json({ error: "place_exists" });
    return;
  }

  const created = await prisma.place.create({ data: place, select: placeSelect });
  res.status(201).json(created);
});

const idParams = z.object({ id: z.coerce.number().int().positive() });

placesRouter.delete("/:id", requireOrganizer, async (req, res) => {
  const { id } = idParams.parse(req.params);
  // events.place_id is set to null by the database (onDelete: SetNull).
  const { count } = await prisma.place.deleteMany({ where: { id } });
  if (count === 0) {
    res.status(404).json({ error: "place_not_found" });
    return;
  }
  res.status(204).end();
});
