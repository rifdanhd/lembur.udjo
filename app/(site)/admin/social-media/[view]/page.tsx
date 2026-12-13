import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { currentSocialUser } from "@/lib/social-media/auth";
import { CONTENT_VIEWS, ROLE_LABELS, type ContentView } from "@/lib/social-media/constants";
import SocialMediaApp from "@/components/social-media/SocialMediaApp";

export const metadata: Metadata = {
  title: "Content Center — Lembur Udjo Parahyangan",
  robots: { index: false, follow: false },
};

export default async function SocialMediaAdminViewPage({
  params,
}: {
  params: Promise<{ view: string }>;
}) {
  const { view } = await params;
  if (!CONTENT_VIEWS.includes(view as ContentView) || view === "overview") notFound();
  const user = await currentSocialUser();
  if (!user) redirect("/admin/social-media/login");
  return (
    <SocialMediaApp
      view={view as ContentView}
      user={{ name: user.name, role: user.role, roleLabel: ROLE_LABELS[user.role] }}
    />
  );
}
