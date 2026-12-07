// GET    /api/associations      — every association with its details (organizer form, association page)
// POST   /api/associations      — add an association (organizers only)
// DELETE /api/associations/:id  — remove an association (organizers only).
//                                 Its events stay, they just lose this organizer.
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireOrganizer } from "../auth/session.js";
import { prisma } from "../db.js";

export const associationsRouter = Router();

associationsRouter.use(requireAuth);

const associationSelect = {
  id: true,
  name: true,
  slug: true,
  logoUrl: true,
  description: true,
  instagramUrl: true,
  websiteUrl: true,
} as const;

associationsRouter.get("/", async (_req, res) => {
  const associations = await prisma.association.findMany({
    select: associationSelect,
    orderBy: { name: "asc" },
  });
  res.json(associations);
});

/** "Bureau des élèves" → "bureau-des-eleves": the short identifier stored in `slug`. */
function toSlug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // remove accents
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const associationBody = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(2000).default(""),
  instagramUrl: z.url().nullable().default(null),
  websiteUrl: z.url().nullable().default(null),
});

associationsRouter.post("/", requireOrganizer, async (req, res) => {
  const association = associationBody.parse(req.body);
  const slug = toSlug(association.name);
  if (slug === "") {
    res.status(400).json({ error: "invalid_name" });
    return;
  }

  // Slugs are unique (see schema.prisma): two associations with the same name are refused.
  const sameSlug = await prisma.association.count({ where: { slug } });
  if (sameSlug) {
    res.status(409).json({ error: "association_exists" });
    return;
  }

  const created = await prisma.association.create({
    data: { ...association, slug },
    select: associationSelect,
  });
  res.status(201).json(created);
});

const idParams = z.object({ id: z.coerce.number().int().positive() });

associationsRouter.delete("/:id", requireOrganizer, async (req, res) => {
  const { id } = idParams.parse(req.params);
  // Its rows in event_associations are deleted by the database (onDelete: Cascade).
  const { count } = await prisma.association.deleteMany({ where: { id } });
  if (count === 0) {
    res.status(404).json({ error: "association_not_found" });
    return;
  }
  res.status(204).end();
});
