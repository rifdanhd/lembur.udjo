import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { LoginPrompt } from "@/components/ticketing/PortalShared";
import { ProfilePanel } from "@/components/ticketing/ProfilePanel";

export const metadata = { title: "Profil — Lembur Udjo" };

export default async function AccountHome() {
  const visitor = await currentVisitor();
  if (!visitor) return <LoginPrompt next="/account" />;
  return <ProfilePanel visitor={visitor} />;
}