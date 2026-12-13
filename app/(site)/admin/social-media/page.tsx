import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentSocialUser } from "@/lib/social-media/auth";
import { ROLE_LABELS } from "@/lib/social-media/constants";
import SocialMediaApp from "@/components/social-media/SocialMediaApp";

export const metadata: Metadata = {
  title: "Content Center — Lembur Udjo Parahyangan",
  robots: { index: false, follow: false },
};

export default async function SocialMediaAdminPage() {
  const user = await currentSocialUser();
  if (!user) redirect("/admin/social-media/login");
  return (
    <SocialMediaApp
      view="overview"
      user={{ name: user.name, role: user.role, roleLabel: ROLE_LABELS[user.role] }}
    />
  );
}
