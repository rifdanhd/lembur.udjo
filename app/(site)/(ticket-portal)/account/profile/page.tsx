import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { LoginPrompt } from "@/components/ticketing/PortalShared";
import { ProfilePanel } from "@/components/ticketing/ProfilePanel";

export const metadata = { title: "Kelola Profil — Lembur Udjo" };

export default async function ProfilePage() {
  const visitor = await currentVisitor();
  if (!visitor) return <LoginPrompt next="/account/profile" />;
  return <ProfilePanel visitor={visitor} />;
}