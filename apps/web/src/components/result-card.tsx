'use client';

import { motion } from 'framer-motion';
import { ArrowLeft, Award, Download, PartyPopper, HeartHandshake } from 'lucide-react';
import { Button } from './ui/button';
import { formatDate } from '@/lib/utils';

export interface StudentResult {
  student: {
    fullName: string;
    nisn: string;
    className: string;
    majorName: string;
    gender: string;
  };
  graduation: {
    status: 'LULUS' | 'TIDAK_LULUS' | 'PENDING';
    finalScore?: string | null;
    skNumber?: string | null;
    verificationId?: string | null;
    graduatedAt?: string | null;
    locked?: boolean;
  };
  school: { name: string; principalName: string };
  announcementOpen: boolean;
}

export function ResultCard({
  result,
  onBack,
  nisn,
  token,
}: {
  result: StudentResult;
  onBack: () => void;
  nisn: string;
  token: string;
}) {
  const { student, graduation, school } = result;
  const isLulus = graduation.status === 'LULUS';
  const locked = graduation.locked || !result.announcementOpen;

  return (
    <div className="mx-auto max-w-lg">
      <Button variant="ghost" size="sm" onClick={onBack} className="mb-4">
        <ArrowLeft className="h-4 w-4" /> Kembali
      </Button>

      <div className="overflow-hidden rounded-3xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-2xl">
        <div
          className={`relative px-6 py-8 text-center text-white ${
            locked
              ? 'bg-gradient-to-br from-slate-500 to-slate-700'
              : isLulus
                ? 'bg-gradient-to-br from-emerald-500 to-green-700'
                : 'bg-gradient-to-br from-slate-600 to-slate-800'
          }`}
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', delay: 0.15 }}
            className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-white/20"
          >
            {locked ? (
              <Award className="h-8 w-8" />
            ) : isLulus ? (
              <PartyPopper className="h-8 w-8" />
            ) : (
              <HeartHandshake className="h-8 w-8" />
            )}
          </motion.div>
          {locked ? (
            <>
              <h2 className="text-xl font-bold">Pengumuman Belum Dibuka</h2>
              <p className="mt-1 text-sm text-white/80">Silakan kembali saat jadwal pengumuman.</p>
            </>
          ) : (
            <>
              <p className="text-sm uppercase tracking-widest text-white/80">Dinyatakan</p>
              <h2 className="mt-1 text-4xl font-extrabold">
                {isLulus ? 'LULUS' : 'TIDAK LULUS'}
              </h2>
            </>
          )}
        </div>

        <div className="space-y-4 p-6">
          <Field label="Nama" value={student.fullName} />
          <div className="grid grid-cols-2 gap-4">
            <Field label="NISN" value={student.nisn} />
            <Field label="Kelas" value={student.className} />
          </div>
          <Field label="Jurusan" value={student.majorName} />

          {!locked && isLulus && (
            <>
              {graduation.finalScore && <Field label="Nilai Akhir" value={graduation.finalScore} />}
              {graduation.skNumber && <Field label="Nomor SK" value={graduation.skNumber} />}
              {graduation.graduatedAt && (
                <Field label="Tanggal Kelulusan" value={formatDate(graduation.graduatedAt)} />
              )}

              <div className="rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">
                Selamat! Pertahankan prestasimu dan teruslah berkarya. — {school.principalName},{' '}
                {school.name}
              </div>

              <a
                href={`/api/public/certificate?nisn=${encodeURIComponent(nisn)}&token=${encodeURIComponent(token)}`}
                target="_blank"
                rel="noreferrer"
              >
                <Button className="w-full" size="lg">
                  <Download className="h-4 w-4" /> Unduh Surat Kelulusan (PDF)
                </Button>
              </a>
            </>
          )}

          {!locked && !isLulus && (
            <div className="rounded-xl bg-slate-500/10 p-4 text-sm text-foreground/70">
              Jangan berkecil hati. Setiap langkah adalah bagian dari proses. Konsultasikan langkah
              selanjutnya dengan pihak sekolah. Tetap semangat!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-foreground/50">{label}</p>
      <p className="mt-0.5 font-medium">{value}</p>
    </div>
  );
}
