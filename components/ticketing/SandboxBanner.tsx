export function SandboxBanner() {
  const sandbox = typeof process !== "undefined" && process.env.TICKETING_SANDBOX_ENABLED === "true";
  if (!sandbox) return null;
  return (
    <div className="mb-6 rounded-xl border border-amber-900/20 bg-amber-50 px-5 py-4 text-sm leading-6 text-amber-900 ring-1 ring-amber-200/50">
      <span className="font-semibold uppercase tracking-wider text-[10px]">Mode Uji Coba</span>
      <p className="mt-1">MODE UJI COBA: pembayaran tidak nyata. Nomor pesanan dan tiket ini hasil simulasi sandbox, tidak ada uang yang dipindahkan, dan tidak berlaku untuk masuk kawasan.</p>
    </div>
  );
}
