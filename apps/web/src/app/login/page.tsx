'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Lock, ShieldCheck, User } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, setToken } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ThemeToggle } from '@/components/theme-toggle';

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [needs2fa, setNeeds2fa] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api<{ accessToken: string }>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({
            identifier,
            password,
            rememberMe,
            twoFactorCode: twoFactorCode || undefined,
          }),
        },
        false,
      );
      setToken(res.accessToken);
      toast.success('Berhasil masuk');
      router.push('/admin');
    } catch (err) {
      if (err instanceof ApiError && err.body?.twoFactorRequired) {
        setNeeds2fa(true);
        toast.info('Masukkan kode 2FA');
      } else {
        toast.error(err instanceof ApiError ? err.message : 'Login gagal');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center aurora px-4">
      <div className="absolute right-5 top-5">
        <ThemeToggle />
      </div>
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="glass w-full max-w-md rounded-3xl p-8 shadow-2xl"
      >
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold">Admin Panel</h1>
          <p className="mt-1 text-sm text-foreground/60">Masuk untuk mengelola pengumuman</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40" />
            <Input
              placeholder="Email atau username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="pl-9"
              autoComplete="username"
            />
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/40" />
            <Input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-9"
              autoComplete="current-password"
            />
          </div>

          {needs2fa && (
            <Input
              inputMode="numeric"
              maxLength={6}
              placeholder="Kode 2FA (6 digit)"
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))}
              className="text-center font-mono tracking-[0.5em]"
            />
          )}

          <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground/70">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded accent-brand-600"
            />
            Ingat saya
          </label>

          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Masuk
          </Button>
        </form>
      </motion.div>
    </main>
  );
}
