// GET /api/associations — every association with its details (organizer form, association page).
import { Router } from "express";
import { requireAuth } from "../auth/session.js";
import { prisma } from "../db.js";

export const associationsRouter = Router();

associationsRouter.use(requireAuth);

associationsRouter.get("/", async (_req, res) => {
  const associations = await prisma.association.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      description: true,
      instagramUrl: true,
      websiteUrl: true,
    },
    orderBy: { name: "asc" },
  });
  res.json(associations);
});