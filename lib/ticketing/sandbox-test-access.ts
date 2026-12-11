import type { PrismaClient } from "@prisma/client";
import { sandboxConfig } from "./config";
import { BookingError } from "./security";
import { staffSession } from "./staff-auth";

const disposableDatabases = new Set(["/ticketing_phase2_test", "/ticketing_auth_local", "/ticketing_midtrans_e2e", "/ticketing_browser_test"]);

export function isolatedSandboxTestEnabled(flag: string) {
  if (process.env.NODE_ENV === "production" || process.env[flag] !== "true") return false;
  const urls = [process.env.DATABASE_URL, process.env.POSTGRES_URL, process.env.DATABASE_URL_UNPOOLED];
  if (urls.some(value => !value)) return false;
  try {
    return urls.every(value => {
      const url = new URL(value!);
      return url.hostname === "127.0.0.1" && disposableDatabases.has(url.pathname) && url.searchParams.get("schema") === "ticketing";
    });
  } catch { return false; }
}

export async function requireSandboxSimulationOperator(db: PrismaClient, token?: string) {
  if (!sandboxConfig() || !isolatedSandboxTestEnabled("TICKETING_SIMULATION_ENABLED")) throw new BookingError("NOT_FOUND", 404);
  const admin = await staffSession(db, token);
  if (!admin || admin.role !== "ADMIN") throw new BookingError("STAFF_REQUIRED", 403);
  return admin;
}
