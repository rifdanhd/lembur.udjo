"use client";
import { useState } from "react";
import { ProfileForm } from "./ProfileForm";
import { PhoneVerification } from "./PhoneVerification";
import { Pencil, User, Mail, Phone, MapPin, CheckCircle2 } from "lucide-react";

export function ProfilePanel({
  visitor,
}: {
  visitor: { name: string; email: string; phone?: string | null; emailVerifiedAt?: Date | string | null; phoneVerifiedAt?: Date | string | null };
}) {
  const [editing, setEditing] = useState(false);
  const verified = Boolean(visitor.emailVerifiedAt);

  return (
    <section className="rounded-3xl border border-[#d4e0d7] bg-white p-6 sm:p-8 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#d4e0d7] pb-5">
        <div>
          <h2 className="font-serif-ticket text-2xl font-bold text-[#1f4d36]">
            Kelola Profil
          </h2>
          <p className="mt-1 text-sm text-[#44544a]">
            Perbarui data diri dan informasi kontak akun pengunjungmu.
          </p>
        </div>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-5 py-2.5 text-xs font-bold text-stone-700 shadow-2xs transition-all hover:bg-stone-50"
          >
            <Pencil size={15} aria-hidden="true" /> Ubah Profil
          </button>
        )}
      </div>

      {editing ? (
        <div className="mt-6">
          <ProfileForm visitor={visitor} />
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="mt-4 text-xs font-semibold text-stone-500 hover:text-stone-800 underline underline-offset-4"
          >
            Batal Ubah
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {/* Data Diri */}
          <div>
            <h3 className="font-serif-ticket text-lg font-bold text-[#1f4d36] mb-4">
              Data Diri Pengunjung
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#e8ece9] bg-[#f8faf8] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Nama Lengkap
                </p>
                <p className="mt-1 font-semibold text-stone-800 text-sm">
                  {visitor.name}
                </p>
              </div>

              <div className="rounded-2xl border border-[#e8ece9] bg-[#f8faf8] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  Status Akun
                </p>
                <div className="mt-1 flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 size={15} className="text-emerald-600" />
                  <span>Akun Aktif &amp; Terdaftar</span>
                </div>
              </div>
            </div>
          </div>

          {/* Informasi Kontak */}
          <div className="border-t border-[#d4e0d7] pt-6">
            <h3 className="font-serif-ticket text-lg font-bold text-[#1f4d36] mb-4">
              Informasi Kontak
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#e8ece9] bg-[#f8faf8] p-4">
                <div className="flex items-center gap-2">
                  <Mail size={15} className="text-[#1f4d36]" />
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                    Alamat Email
                  </p>
                </div>
                <p className="mt-1 font-semibold text-stone-800 text-sm truncate">
                  {visitor.email}
                </p>
                {verified && (
                  <p className="mt-1.5 text-[11px] text-emerald-700 font-medium">
                    ✓ Email terverifikasi
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[#e8ece9] bg-[#f8faf8] p-4">
                <PhoneVerification initialPhone={visitor.phone} initialVerified={Boolean(visitor.phoneVerifiedAt)} />
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
