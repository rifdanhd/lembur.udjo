import { EmailOtpForm } from "@/components/ticketing/EmailOtpForm";
import { PortalTitle } from "@/components/ticketing/PortalShared";
import { safeContinue } from "@/lib/ticketing/portal-data";
export const metadata = { title: "Verifikasi email" };
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string; lanjut?: string; dikirim?: string }> }) {
  const query = await searchParams;
  return <><PortalTitle title="Verifikasi email Anda" description="Masukkan kode enam digit dari email. Kode berlaku lima menit dan hanya bisa dipakai sekali." /><EmailOtpForm email={query.email || ""} next={safeContinue(query.lanjut)} initialCooldown={query.dikirim === "1" ? 60 : 0} /></>;
}
