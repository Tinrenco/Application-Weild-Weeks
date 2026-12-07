// GET    /api/announcements      — every announcement, newest first (home screen)
// POST   /api/announcements      — publish an announcement (organizers only)
// DELETE /api/announcements/:id  — remove an announcement (organizers only)
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireOrganizer } from "../auth/session.js";
import { prisma } from "../db.js";

export const announcementsRouter = Router();

announcementsRouter.use(requireAuth);

/** What the app receives: the author's name only, never their email. */
const announcementSelect = {
  id: true,
  title: true,
  content: true,
  publishedAt: true,
  author: { select: { firstName: true, lastName: true } },
} as const;

announcementsRouter.get("/", async (_req, res) => {
  const announcements = await prisma.announcement.findMany({
    select: announcementSelect,
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
  });
  res.json(announcements);
});

const announcementBody = z.object({
  title: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(2000),
});

announcementsRouter.post("/", requireOrganizer, async (req, res) => {
  const { title, content } = announcementBody.parse(req.body);
  const created = await prisma.announcement.create({
    data: { title, content, authorId: res.locals.user.id },
    select: announcementSelect,
  });
  res.status(201).json(created);
});

const idParams = z.object({ id: z.coerce.number().int().positive() });

announcementsRouter.delete("/:id", requireOrganizer, async (req, res) => {
  const { id } = idParams.parse(req.params);
  const { count } = await prisma.announcement.deleteMany({ where: { id } });
  if (count === 0) {
    res.status(404).json({ error: "announcement_not_found" });
    return;
  }
  res.status(204).end();
});
