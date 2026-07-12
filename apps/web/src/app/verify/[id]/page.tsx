'use client';

import { use, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BadgeCheck, ShieldX } from 'lucide-react';
import { api } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { formatDate } from '@/lib/utils';

export default function VerifyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const search = useSearchParams();
  const sig = search.get('sig') ?? '';
  const [state, setState] = useState<'loading' | 'valid' | 'invalid'>('loading');
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api(`/public/verify?id=${encodeURIComponent(id)}&sig=${encodeURIComponent(sig)}`, {}, false)
      .then((d) => {
        setData(d);
        setState('valid');
      })
      .catch(() => setState('invalid'));
  }, [id, sig]);

  return (
    <main className="flex min-h-screen items-center justify-center aurora px-4">
      <Card className="w-full max-w-md">
        <CardContent className="p-8 text-center">
          {state === 'loading' && <p className="text-foreground/60">Memverifikasi...</p>}
          {state === 'invalid' && (
            <>
              <ShieldX className="mx-auto mb-3 h-14 w-14 text-red-500" />
              <h1 className="text-xl font-bold">Sertifikat Tidak Valid</h1>
              <p className="mt-1 text-sm text-foreground/60">
                Data verifikasi tidak ditemukan atau telah diubah.
              </p>
            </>
          )}
          {state === 'valid' && data && (
            <>
              <BadgeCheck className="mx-auto mb-3 h-14 w-14 text-emerald-500" />
              <h1 className="text-xl font-bold">Sertifikat Terverifikasi</h1>
              <p className="mb-4 text-sm text-foreground/60">{data.schoolName}</p>
              <div className="space-y-2 rounded-xl bg-black/[0.03] p-4 text-left text-sm dark:bg-white/[0.03]">
                <Row label="Nama" value={data.fullName} />
                <Row label="NISN" value={data.nisn} />
                <Row label="Kelas" value={data.className} />
                <Row label="Jurusan" value={data.majorName} />
                <Row label="Nomor SK" value={data.skNumber} />
                <Row label="Tanggal Lulus" value={formatDate(data.graduatedAt)} />
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-foreground/50">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
