import { currentVisitor } from "@/lib/ticketing/visitor-server";
import { LoginPrompt } from "@/components/ticketing/PortalShared";
import { PasswordResetForm } from "@/components/ticketing/PasswordResetForm";

export const metadata = { title: "Ganti Kata Sandi — Lembur Udjo" };

export default async function PasswordPage() {
  const visitor = await currentVisitor();
  if (!visitor) return <LoginPrompt next="/account/password" />;

  return (
    <section className="rounded-3xl border border-[#d4e0d7] bg-white p-6 sm:p-8 shadow-xs">
      <div className="border-b border-[#d4e0d7] pb-5">
        <h2 className="font-serif-ticket text-2xl font-bold text-[#1f4d36]">
          Ganti Kata Sandi
        </h2>
        <p className="mt-1 text-sm text-[#44544a]">
          Atur ulang kata sandi akunmu untuk menjaga keamanan data reservasi dan tiket.
        </p>
      </div>

      <div className="mt-6 max-w-xl">
        <PasswordResetForm reset={false} />
      </div>
    </section>
  );
}
