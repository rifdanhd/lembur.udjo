import "server-only";
import { cookies } from "next/headers";
import { ticketingDb } from "@/lib/ticketing/db";
import { staffSession, STAFF_COOKIE } from "@/lib/ticketing/staff-auth";
import { can, roleOf, type SocialAction, type SocialRole } from "./constants";

export type SocialUser = {
  id: string;
  name: string;
  email: string;
  role: SocialRole;
  rawRole: string;
};

export class SocialAuthError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function currentSocialUser(): Promise<SocialUser | null> {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  if (!token) return null;
  const db = ticketingDb();
  const session = await staffSession(db, token);
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.id },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!user) return null;
  return {
    id: user.id,
    name: user.name || user.email,
    email: user.email,
    role: roleOf(user.role),
    rawRole: user.role,
  };
}

export async function requireSocialUser(action: SocialAction): Promise<SocialUser> {
  const user = await currentSocialUser();
  if (!user) throw new SocialAuthError(401, "Sesi berakhir. Silakan masuk kembali.");
  if (!can(user.role, action)) {
    throw new SocialAuthError(403, "Peran akun Anda tidak memiliki izin untuk tindakan ini.");
  }
  return user;
}
