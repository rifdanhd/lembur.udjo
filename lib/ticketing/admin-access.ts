import "server-only";
import { cookies } from "next/headers";
import { staffSession, STAFF_COOKIE } from "./staff-auth";
import { ticketingDb } from "./db";
import { isAuthed } from "@/lib/crm/auth";

export async function staffRole() {
  const token = (await cookies()).get(STAFF_COOKIE)?.value;
  if (!token) return null;
  return (await staffSession(ticketingDb(), token))?.role ?? null;
}

export async function isTicketAdmin() {
  if (await isAuthed()) return true;
  return (await staffRole()) === "ADMIN";
}

export async function isTicketMonitor() {
  if (await isAuthed()) return true;
  const role = await staffRole();
  return role === "ADMIN" || role === "MONITOR";
}

export async function isTicketStaff() {
  if (await isAuthed()) return true;
  return (await staffRole()) !== null;
}
