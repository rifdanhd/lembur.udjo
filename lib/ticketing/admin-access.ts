import "server-only";
import { cookies } from "next/headers";
import { ticketAdminSession, STAFF_COOKIE } from "./staff-auth";
import { ticketingDb } from "./db";

export async function ticketAdmin() {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  return token ? await ticketAdminSession(ticketingDb(), token) : null;
}

export async function isTicketAdmin() {
  return Boolean(await ticketAdmin());
}
