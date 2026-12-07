import "server-only";
import { cookies } from "next/headers";
import { ticketAdminSession, STAFF_COOKIE } from "./staff-auth";
import { ticketingDb } from "./db";
export async function isTicketAdmin() {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  return token ? Boolean(await ticketAdminSession(ticketingDb(), token)) : false;
}
