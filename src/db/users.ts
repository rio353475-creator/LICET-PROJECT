import { eq, sql } from "drizzle-orm";
import { db } from "./index.ts";
import { users } from "./schema.ts";

export type UserRow = typeof users.$inferSelect;

export function buildTempReg(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 14) || "STUDENT";
  return `PENDING${clean}`;
}

export async function getOrCreateUserByFirebase(
  uid: string,
  email: string,
  displayName?: string
): Promise<UserRow> {
  try {
    const normalizedEmail = (email || "").trim().toLowerCase();
    const envAdminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const shouldBeAdmin = Boolean(envAdminEmail && normalizedEmail === envAdminEmail);

    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing[0]) {
      const current = existing[0];
      if (
        current.email !== normalizedEmail ||
        (shouldBeAdmin && current.role !== "admin")
      ) {
        const updated = await db
          .update(users)
          .set({
            email: normalizedEmail,
            ...(shouldBeAdmin ? { role: "admin" } : {}),
          })
          .where(eq(users.id, current.id))
          .returning();
        return updated[0];
      }
      return current;
    }

    const fallbackName = (displayName || normalizedEmail.split("@")[0] || "Hunter").trim().slice(0, 80);
    const tempReg = buildTempReg(uid);

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        reg: tempReg,
        name: fallbackName,
        role: shouldBeAdmin ? "admin" : "student",
        onboarded: false,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: normalizedEmail },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error("Database user upsert failed:", error);
    throw new Error("Database query failed. Please try again later.", { cause: error });
  }
}

export async function hasAnyAdmin(): Promise<boolean> {
  try {
    const rows = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, "admin"));
    return (rows[0]?.n ?? 0) > 0;
  } catch (error) {
    console.error("Database admin check failed:", error);
    throw new Error("Database query failed. Please try again later.", { cause: error });
  }
}
