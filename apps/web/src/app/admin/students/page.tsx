'use client';

import { useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Search, Download, GraduationCap, XCircle, KeyRound, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, getToken } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface Student {
  id: string;
  nisn: string;
  fullName: string;
  gender: string;
  class: { name: string };
  major: { name: string; code: string };
  graduation?: { status: string; finalScore?: string | null; skNumber?: string | null };
}

interface Paginated {
  items: Student[];
  total: number;
  page: number;
  pageSize: number;
}

const STATUS_BADGE: Record<string, string> = {
  LULUS: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  TIDAK_LULUS: 'bg-red-500/15 text-red-600 dark:text-red-400',
  PENDING: 'bg-slate-500/15 text-slate-500',
};

export default function StudentsPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (q) params.set('q', q);
  if (status) params.set('status', status);

  const { data, isLoading } = useQuery<Paginated>({
    queryKey: ['students', q, status, page],
    queryFn: () => api(`/students?${params.toString()}`),
    placeholderData: (prev) => prev,
  });

  const setGraduation = useMutation({
    mutationFn: ({ id, s }: { id: string; s: string }) =>
      api(`/graduation/students/${id}/status`, { method: 'POST', body: JSON.stringify({ status: s }) }),
    onSuccess: (_d, v) => {
      toast.success(v.s === 'LULUS' ? 'Ditandai LULUS — SK & WhatsApp diproses' : 'Status diperbarui');
      qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Gagal'),
  });

  const resetToken = useMutation({
    mutationFn: (id: string) => api<{ loginToken: string }>(`/students/${id}/reset-token`, { method: 'POST' }),
    onSuccess: (d) => toast.success(`Token baru: ${d.loginToken}`),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Gagal'),
  });

  function exportFile(kind: 'excel' | 'csv' | 'pdf') {
    const ext = kind === 'excel' ? 'xlsx' : kind;
    const url = `/api/students/export/${kind}?${params.toString()}`;
    fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } })
      .then((r) => {
        if (!r.ok) throw new Error('Export gagal');
        return r.blob();
      })
      .then((blob) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `siswa.${ext}`;
        a.click();
        URL.revokeObjectURL(a.href);
      })
      .catch(() => toast.error('Export gagal'));
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Kelola Siswa</h1>
          <p className="text-sm text-foreground/60">{data?.total ?? 0} siswa terdaftar.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => exportFile('excel')}>
            <Download className="h-4 w-4" /> Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportFile('csv')}>
            <Download className="h-4 w-4" /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportFile('pdf')}>
            <Download className="h-4 w-4" /> PDF
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40" />
              <Input
                placeholder="Cari nama / NISN..."
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-11 rounded-lg border border-[hsl(var(--border))] bg-transparent px-3 text-sm"
            >
              <option value="">Semua Status</option>
              <option value="LULUS">Lulus</option>
              <option value="TIDAK_LULUS">Tidak Lulus</option>
              <option value="PENDING">Pending</option>
            </select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[hsl(var(--border))] text-left text-xs uppercase text-foreground/50">
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">NISN</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3">Jurusan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 8 }).map((_, i) => (
                    <tr key={i} className="border-b border-[hsl(var(--border))]">
                      {Array.from({ length: 6 }).map((__, j) => (
                        <td key={j} className="px-4 py-3">
                          <Skeleton className="h-5 w-full" />
                        </td>
                      ))}
                    </tr>
                  ))
                : data?.items.map((s) => (
                    <tr key={s.id} className="border-b border-[hsl(var(--border))] hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-medium">{s.fullName}</td>
                      <td className="px-4 py-3 font-mono text-xs">{s.nisn}</td>
                      <td className="px-4 py-3">{s.class.name}</td>
                      <td className="px-4 py-3">{s.major.code}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[s.graduation?.status ?? 'PENDING']}`}>
                          {s.graduation?.status ?? 'PENDING'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Tandai Lulus"
                            onClick={() => setGraduation.mutate({ id: s.id, s: 'LULUS' })}
                          >
                            <GraduationCap className="h-4 w-4 text-emerald-500" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Tandai Tidak Lulus"
                            onClick={() => setGraduation.mutate({ id: s.id, s: 'TIDAK_LULUS' })}
                          >
                            <XCircle className="h-4 w-4 text-red-500" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Reset Token"
                            onClick={() => resetToken.mutate(s.id)}
                          >
                            <KeyRound className="h-4 w-4 text-amber-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-[hsl(var(--border))] px-4 py-3 text-sm">
          <span className="text-foreground/60">
            Halaman {page} dari {totalPages}
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
