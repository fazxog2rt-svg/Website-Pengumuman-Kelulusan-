'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { GraduationCap, XCircle, Clock, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function GraduationPage() {
  const { data } = useQuery({
    queryKey: ['grad-stats'],
    queryFn: () => api<{ total: number; lulus: number; tidakLulus: number; pending: number }>('/graduation/stats'),
    refetchInterval: 10_000,
  });

  const cards = [
    { label: 'Total', value: data?.total, icon: Users, color: 'text-blue-500' },
    { label: 'Lulus', value: data?.lulus, icon: GraduationCap, color: 'text-emerald-500' },
    { label: 'Tidak Lulus', value: data?.tidakLulus, icon: XCircle, color: 'text-red-500' },
    { label: 'Belum Diproses', value: data?.pending, icon: Clock, color: 'text-amber-500' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Kelulusan</h1>
        <p className="text-sm text-foreground/60">
          Menandai siswa LULUS otomatis membuat Nomor SK, QR verifikasi, PDF surat, dan mengantre
          notifikasi WhatsApp.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardContent className="p-5">
              <c.icon className={`mb-2 h-6 w-6 ${c.color}`} />
              <p className="text-xs text-foreground/60">{c.label}</p>
              <p className="mt-0.5 text-3xl font-bold">{c.value ?? '—'}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="font-medium">Kelola status kelulusan per siswa</p>
            <p className="text-sm text-foreground/60">
              Gunakan halaman Kelola Siswa untuk menetapkan LULUS / TIDAK LULUS dan reset token.
            </p>
          </div>
          <Link href="/admin/students">
            <Button>Buka Kelola Siswa</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
