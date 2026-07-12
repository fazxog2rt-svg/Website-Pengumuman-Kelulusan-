'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Users,
  GraduationCap,
  XCircle,
  Activity,
  Eye,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

interface Overview {
  totalStudents: number;
  lulus: number;
  tidakLulus: number;
  pending: number;
  loginsToday: number;
  activeAdminSessions: number;
  realtimeVisitors: number;
  graduationRate: number;
}

export default function DashboardPage() {
  const { data, isLoading } = useQuery<Overview>({
    queryKey: ['overview'],
    queryFn: () => api('/dashboard/overview'),
    refetchInterval: 10_000,
  });
  const { data: trend } = useQuery({
    queryKey: ['login-trend'],
    queryFn: () => api('/dashboard/login-trend'),
  });
  const { data: byMajor } = useQuery({
    queryKey: ['by-major'],
    queryFn: () => api('/dashboard/by-major'),
  });

  const stats = [
    { label: 'Total Siswa', value: data?.totalStudents, icon: Users, color: 'text-blue-500' },
    { label: 'Lulus', value: data?.lulus, icon: GraduationCap, color: 'text-emerald-500' },
    { label: 'Tidak Lulus', value: data?.tidakLulus, icon: XCircle, color: 'text-red-500' },
    { label: 'Login Hari Ini', value: data?.loginsToday, icon: Activity, color: 'text-amber-500' },
    { label: 'Visitor Realtime', value: data?.realtimeVisitors, icon: Eye, color: 'text-fuchsia-500' },
    { label: 'Tingkat Kelulusan', value: data ? `${data.graduationRate}%` : undefined, icon: TrendingUp, color: 'text-brand-500' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-foreground/60">Ringkasan statistik & aktivitas realtime.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <s.icon className={`mb-2 h-5 w-5 ${s.color}`} />
              <p className="text-xs text-foreground/60">{s.label}</p>
              {isLoading || s.value === undefined ? (
                <Skeleton className="mt-1 h-7 w-16" />
              ) : (
                <p className="mt-0.5 text-2xl font-bold">{s.value}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tren Login (14 hari)</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={(trend as any[]) ?? []}>
                <defs>
                  <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.6} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,120,120,0.15)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(d) => String(d).slice(5)} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} width={28} />
                <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                <Area type="monotone" dataKey="success" stroke="#6366f1" fill="url(#g)" name="Sukses" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Kelulusan per Jurusan</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={(byMajor as any[]) ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(120,120,120,0.15)" />
                <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} width={28} />
                <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                <Bar dataKey="lulus" fill="#10b981" name="Lulus" radius={[4, 4, 0, 0]} />
                <Bar dataKey="tidakLulus" fill="#ef4444" name="Tidak Lulus" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
