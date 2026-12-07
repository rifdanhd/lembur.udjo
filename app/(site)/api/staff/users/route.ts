import { isTicketAdmin } from "@/lib/ticketing/admin-access";
import { ticketingDb } from "@/lib/ticketing/db";
import { json, failure } from "@/lib/ticketing/http";
export async function GET() {
  try {
    if (!(await isTicketAdmin())) return json({ error: "Akses admin tiket diperlukan." }, 403);
    return json({ users: await ticketingDb().user.findMany({ select: { id: true, name: true, email: true, active: true, role: true }, take: 200, orderBy: { email: "asc" } }) });
  } catch (error) { return failure(error); }
}
export async function POST() {
  if (!(await isTicketAdmin())) return json({ error: "Akses admin tiket diperlukan." }, 403);
  return json({ error: "Kelola akun petugas melalui perintah ticketing-user lokal." }, 405);
}
