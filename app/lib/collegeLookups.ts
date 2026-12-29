import { prisma } from "@/app/lib/prisma";
import { INDIAN_STATES, INSTITUTION_TYPE_OPTIONS } from "@/app/lib/validation";

export interface UniversityTypeOption {
  id: number | null;
  code: string;
  name: string;
  description: string | null;
}

export interface StateOption {
  id: number | null;
  code: string;
  name: string;
  country: string;
}

function fallbackUniversityTypes(): UniversityTypeOption[] {
  return INSTITUTION_TYPE_OPTIONS.map((t) => ({
    id: null,
    code: t.value.toUpperCase().replace(/[^A-Z0-9]+/g, "_"),
    name: t.value,
    description: t.hint,
  }));
}

function fallbackStates(): StateOption[] {
  return INDIAN_STATES.map((name) => ({
    id: null,
    code: name.slice(0, 3).toUpperCase(),
    name,
    country: "India",
  }));
}

/**
 * Loads active UniversityTypes and States from PostgreSQL, with a safe fallback
 * if the tables haven't been created/seeded yet.
 */
export async function getCollegeLookupOptions(): Promise<{
  universityTypes: UniversityTypeOption[];
  states: StateOption[];
}> {
  try {
    const [typesRows, statesRows] = await Promise.all([
      prisma.universityTypes.findMany({
        where: { IsActive: 1 },
        orderBy: [{ DisplayOrder: "asc" }, { TypeName: "asc" }],
        select: {
          UniversityTypeID: true,
          TypeCode: true,
          TypeName: true,
          Description: true,
        },
      }),
      prisma.states.findMany({
        where: { IsActive: 1 },
        orderBy: [{ DisplayOrder: "asc" }, { StateName: "asc" }],
        select: {
          StateID: true,
          StateCode: true,
          StateName: true,
          Country: true,
        },
      }),
    ]);

    return {
      universityTypes:
        typesRows.length > 0
          ? typesRows.map((t) => ({
              id: t.UniversityTypeID,
              code: t.TypeCode,
              name: t.TypeName,
              description: t.Description,
            }))
          : fallbackUniversityTypes(),
      states:
        statesRows.length > 0
          ? statesRows.map((s) => ({
              id: s.StateID,
              code: s.StateCode,
              name: s.StateName,
              country: s.Country,
            }))
          : fallbackStates(),
    };
  } catch (err) {
    console.warn("Falling back to static college lookup options:", err);
    return {
      universityTypes: fallbackUniversityTypes(),
      states: fallbackStates(),
    };
  }
}
