// Families, for organizers only. The CSV format is explained in src/families.ts.
//
// GET  /api/families         — every family with its members (to check an import)
// POST /api/families/import  — { csv: "<content of the file>" } replaces all the families
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireOrganizer } from "../auth/session.js";
import { prisma } from "../db.js";
import { importFamilies, parseFamiliesCsv } from "../families.js";

export const familiesRouter = Router();

familiesRouter.use(requireAuth, requireOrganizer);

familiesRouter.get("/", async (_req, res) => {
  const families = await prisma.family.findMany({
    select: {
      id: true,
      name: true,
      members: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          isFamilyHead: true,
          // Null = imported from the CSV, has not logged in with ViaRézo yet.
          viarezoLogin: true,
        },
        orderBy: [{ isFamilyHead: "desc" }, { firstName: "asc" }],
      },
    },
    orderBy: { name: "asc" },
  });
  res.json(
    families.map((family) => ({
      ...family,
      members: family.members.map(({ viarezoLogin, ...member }) => ({
        ...member,
        hasLoggedIn: viarezoLogin !== null,
      })),
    })),
  );
});

const importBody = z.object({ csv: z.string().min(1).max(1_000_000) });

familiesRouter.post("/import", async (req, res) => {
  const { csv } = importBody.parse(req.body);

  // Check the whole file first: if one line is wrong, nothing is changed.
  const parsed = parseFamiliesCsv(csv);
  if (!parsed.ok) {
    res.status(400).json({ error: "invalid_csv", problems: parsed.problems });
    return;
  }

  res.json(await importFamilies(parsed.rows));
});
