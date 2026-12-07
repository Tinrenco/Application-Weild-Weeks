// Import of the sponsorship families from a CSV file given by the WEI board.
//
// Expected file (first line = column names, in any order, accents and case ignored;
// separator "," or ";" — Excel in French uses ";"):
//
//   famille;prenom;nom;email;chef
//   Les Pingouins;Alice;Martin;alice.martin@student-cs.fr;oui
//   Les Pingouins;Bruno;Petit;bruno.petit@student-cs.fr;
//
// - "chef": "oui", "x" or "1" for the family head, empty or "non" otherwise.
// - "email" must be the one ViaRézo knows: that is how we find the person when they log in.
//
// The file is the WHOLE list: importing it replaces all the families. Families missing
// from the file are deleted, and people missing from it no longer have a family.
// People who have not logged in yet are created in advance (without a ViaRézo login)
// so their family shows them; their first ViaRézo login then takes over that row
// (see upsertViarezoUser in users.ts).
import { prisma } from "./db.js";

export type FamilyRow = {
  line: number;
  family: string;
  firstName: string;
  lastName: string;
  email: string;
  isHead: boolean;
};

/** A problem in the file. The app turns `code` into a sentence (see i18n). */
export type CsvProblem = {
  line: number;
  code:
    | "empty_file"
    | "missing_column"
    | "missing_value"
    | "invalid_email"
    | "duplicate_email"
    | "invalid_head_value"
    | "two_heads";
  /** Which column, family or email the problem is about, when it helps. */
  detail?: string;
};

const COLUMNS = { famille: "family", prenom: "firstName", nom: "lastName", email: "email", chef: "isHead" } as const;
type Column = keyof typeof COLUMNS;

/** "Prénom " → "prenom": column names are compared without accents, case or spaces. */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Splits the CSV text into lines of cells. Handles quoted cells ("Dupont; Jr")
 * and doubled quotes inside them, as written by Excel and Google Sheets.
 */
function splitCsv(text: string, separator: string): string[][] {
  const lines: string[][] = [];
  let line: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === separator) {
      line.push(cell);
      cell = "";
    } else if (char === "\n") {
      line.push(cell);
      lines.push(line);
      line = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  line.push(cell);
  lines.push(line);
  return lines;
}

function parseHead(value: string): boolean | null {
  const v = normalize(value);
  if (["oui", "x", "1", "chef", "true", "yes"].includes(v)) return true;
  if (["", "non", "0", "false", "no"].includes(v)) return false;
  return null;
}

/** Reads and checks the whole file. Either every row is valid, or we list every problem. */
export function parseFamiliesCsv(
  csv: string,
): { ok: true; rows: FamilyRow[] } | { ok: false; problems: CsvProblem[] } {
  // Excel adds an invisible mark (byte order mark, U+FEFF) at the start of the file.
  const text = csv.startsWith(String.fromCharCode(0xfeff)) ? csv.slice(1) : csv;
  const firstLine = text.split("\n", 1)[0] ?? "";
  const separator = firstLine.includes(";") ? ";" : ",";
  const [header = [], ...lines] = splitCsv(text, separator);

  // Where each expected column is in the file.
  const positions = new Map<Column, number>();
  header.forEach((name, index) => {
    const key = normalize(name);
    if (key in COLUMNS) positions.set(key as Column, index);
  });
  const missing = (Object.keys(COLUMNS) as Column[]).filter((column) => !positions.has(column));
  if (missing.length > 0) {
    return { ok: false, problems: missing.map((column) => ({ line: 1, code: "missing_column", detail: column })) };
  }

  const problems: CsvProblem[] = [];
  const rows: FamilyRow[] = [];
  const lineOfEmail = new Map<string, number>();
  const headOfFamily = new Map<string, number>();

  lines.forEach((cells, index) => {
    const line = index + 2; // +1 for the header, +1 because people count from 1
    if (cells.every((cell) => cell.trim() === "")) return; // empty line, e.g. at the end
    const cell = (column: Column) => (cells[positions.get(column)!] ?? "").trim();

    const row = {
      line,
      family: cell("famille"),
      firstName: cell("prenom"),
      lastName: cell("nom"),
      email: cell("email").toLowerCase(),
    };
    for (const column of ["famille", "prenom", "nom", "email"] as const) {
      if (cell(column) === "") problems.push({ line, code: "missing_value", detail: column });
    }
    if (row.email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
      problems.push({ line, code: "invalid_email", detail: row.email });
    }
    if (row.email !== "" && lineOfEmail.has(row.email)) {
      problems.push({ line, code: "duplicate_email", detail: row.email });
    }
    lineOfEmail.set(row.email, line);

    const isHead = parseHead(cell("chef"));
    if (isHead === null) {
      problems.push({ line, code: "invalid_head_value", detail: cell("chef") });
    } else if (isHead && row.family !== "") {
      if (headOfFamily.has(row.family)) problems.push({ line, code: "two_heads", detail: row.family });
      headOfFamily.set(row.family, line);
    }

    rows.push({ ...row, isHead: isHead ?? false });
  });

  if (rows.length === 0 && problems.length === 0) problems.push({ line: 1, code: "empty_file" });
  return problems.length > 0 ? { ok: false, problems } : { ok: true, rows };
}

export type ImportSummary = {
  families: number;
  people: number;
  /** People created in advance because they have never logged in. */
  created: number;
  /** Families with nobody marked as head: nobody there will see the shotgun link. */
  familiesWithoutHead: string[];
};

/** Replaces all the families with the ones in `rows` (already checked by parseFamiliesCsv). */
export async function importFamilies(rows: FamilyRow[]): Promise<ImportSummary> {
  const familyNames = [...new Set(rows.map((row) => row.family))];
  const emails = rows.map((row) => row.email);
  let created = 0;

  // All or nothing: if anything fails, the database stays as before.
  await prisma.$transaction(
    async (tx) => {
      // 1. Nobody has a family any more (done first, so "one head per family" never blocks).
      await tx.user.updateMany({ data: { familyId: null, isFamilyHead: false } });
      // 2. Families that are not in the file disappear; the others are created if needed.
      await tx.family.deleteMany({ where: { name: { notIn: familyNames } } });
      const familyIds = new Map<string, number>();
      for (const name of familyNames) {
        const family = await tx.family.upsert({ where: { name }, create: { name }, update: {}, select: { id: true } });
        familyIds.set(name, family.id);
      }
      // 3. People prepared by an older import, never logged in, and no longer in the file.
      await tx.user.deleteMany({ where: { viarezoLogin: null, email: { notIn: emails } } });
      // 4. Each person gets their family, found by email (ViaRézo may use capital letters).
      for (const row of rows) {
        const family = { familyId: familyIds.get(row.family)!, isFamilyHead: row.isHead };
        const existing = await tx.user.findFirst({
          where: { email: { equals: row.email, mode: "insensitive" } },
          select: { id: true, viarezoLogin: true },
        });
        if (existing) {
          // Names of people who already logged in come from ViaRézo: keep them.
          const names = existing.viarezoLogin === null ? { firstName: row.firstName, lastName: row.lastName } : {};
          await tx.user.update({ where: { id: existing.id }, data: { ...family, ...names } });
        } else {
          await tx.user.create({
            data: { firstName: row.firstName, lastName: row.lastName, email: row.email, ...family },
          });
          created++;
        }
      }
    },
    { timeout: 60_000 }, // a few hundred rows: more than Prisma's default 5 seconds
  );

  const familiesWithHead = new Set(rows.filter((row) => row.isHead).map((row) => row.family));
  return {
    families: familyNames.length,
    people: rows.length,
    created,
    familiesWithoutHead: familyNames.filter((name) => !familiesWithHead.has(name)),
  };
}
