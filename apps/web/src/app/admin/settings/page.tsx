'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function SettingsPage() {
  const qc = useQueryClient();
  const { data } = useQuery<Record<string, any>>({ queryKey: ['settings'], queryFn: () => api('/settings') });
  const [schoolName, setSchoolName] = useState('');
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    if (data) {
      setSchoolName(String(data['school.name'] ?? ''));
      setAnnouncement(String(data['announcement.datetime'] ?? '').slice(0, 16));
    }
  }, [data]);

  const save = useMutation({
    mutationFn: (payload: { key: string; value: any }) =>
      api('/settings', { method: 'PUT', body: JSON.stringify(payload) }),
    onSuccess: () => {
      toast.success('Pengaturan disimpan');
      qc.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Gagal'),
  });

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pengaturan Website</h1>
        <p className="text-sm text-foreground/60">Konfigurasi sekolah & jadwal pengumuman.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Identitas Sekolah</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="block text-sm font-medium">Nama Sekolah</label>
          <Input value={schoolName} onChange={(e) => setSchoolName(e.target.value)} />
          <Button
            size="sm"
            loading={save.isPending}
            onClick={() => save.mutate({ key: 'school.name', value: schoolName })}
          >
            <Save className="h-4 w-4" /> Simpan
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Jadwal Pengumuman</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="block text-sm font-medium">Tanggal & Jam Pengumuman Dibuka</label>
          <Input
            type="datetime-local"
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
          />
          <p className="text-xs text-foreground/50">
            Siswa hanya dapat melihat hasil setelah waktu ini terlewati.
          </p>
          <Button
            size="sm"
            loading={save.isPending}
            onClick={() => save.mutate({ key: 'announcement.datetime', value: `${announcement}:00` })}
          >
            <Save className="h-4 w-4" /> Simpan
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
