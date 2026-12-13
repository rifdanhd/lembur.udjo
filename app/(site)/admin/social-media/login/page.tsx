import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentSocialUser } from "@/lib/social-media/auth";
import StaffLogin from "@/components/social-media/StaffLogin";

export const metadata: Metadata = {
  title: "Masuk Content Center — Lembur Udjo",
  robots: { index: false, follow: false },
};

export default async function SocialMediaLoginPage() {
  const user = await currentSocialUser();
  if (user) redirect("/admin/social-media");
  return <StaffLogin />;
}
