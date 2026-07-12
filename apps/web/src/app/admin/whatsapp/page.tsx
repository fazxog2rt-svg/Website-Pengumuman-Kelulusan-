'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Send } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const BADGE: Record<string, string> = {
  SENT: 'text-emerald-500',
  DELIVERED: 'text-emerald-500',
  READ: 'text-emerald-500',
  QUEUED: 'text-amber-500',
  SENDING: 'text-blue-500',
  FAILED: 'text-red-500',
};

export default function WhatsappPage() {
  const qc = useQueryClient();
  const [to, setTo] = useState('');
  const [msg, setMsg] = useState('');

  const { data } = useQuery({
    queryKey: ['wa-history'],
    queryFn: () => api('/whatsapp/history?page=1&pageSize=20'),
    refetchInterval: 8000,
  });
  const { data: stats } = useQuery({
    queryKey: ['wa-stats'],
    queryFn: () => api<Record<string, number>>('/whatsapp/stats'),
    refetchInterval: 8000,
  });

  const testSend = useMutation({
    mutationFn: () => api('/whatsapp/test', { method: 'POST', body: JSON.stringify({ toNumber: to, message: msg }) }),
    onSuccess: (r: any) =>
      r?.ok ? toast.success('Pesan terkirim') : toast.error(r?.error || 'Gagal / provider nonaktif'),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Gagal'),
  });

  const retryFailed = useMutation({
    mutationFn: () => api('/whatsapp/retry-failed', { method: 'POST' }),
    onSuccess: (r: any) => {
      toast.success(`${r.requeued} pesan di-antre ulang`);
      qc.invalidateQueries({ queryKey: ['wa-history'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">WhatsApp Automation</h1>
        <p className="text-sm text-foreground/60">Antrian, retry, dan riwayat pengiriman.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {['QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED'].map((s) => (
          <Card key={s}>
            <CardContent className="p-4">
              <p className="text-xs text-foreground/60">{s}</p>
              <p className={`text-2xl font-bold ${BADGE[s]}`}>{stats?.[s] ?? 0}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Uji Kirim</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input placeholder="628xxxx / 08xxxx" value={to} onChange={(e) => setTo(e.target.value)} />
            <textarea
              placeholder="Pesan..."
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              rows={4}
              className="w-full rounded-lg border border-[hsl(var(--border))] bg-transparent p-3 text-sm"
            />
            <Button className="w-full" loading={testSend.isPending} onClick={() => testSend.mutate()}>
              <Send className="h-4 w-4" /> Kirim
            </Button>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Riwayat</CardTitle>
            <Button size="sm" variant="outline" onClick={() => retryFailed.mutate()} loading={retryFailed.isPending}>
              <RefreshCw className="h-4 w-4" /> Retry Gagal
            </Button>
          </CardHeader>
          <CardContent>
            <div className="max-h-[420px] space-y-2 overflow-y-auto">
              {(data as any)?.items?.length ? (
                (data as any).items.map((it: any) => (
                  <div key={it.id} className="flex items-center justify-between rounded-lg border border-[hsl(var(--border))] p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{it.student?.fullName ?? it.toNumber}</p>
                      <p className="truncate text-xs text-foreground/50">{it.message}</p>
                    </div>
                    <span className={`ml-3 shrink-0 text-xs font-semibold ${BADGE[it.status]}`}>{it.status}</span>
                  </div>
                ))
              ) : (
                <p className="py-8 text-center text-sm text-foreground/50">Belum ada pengiriman.</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
