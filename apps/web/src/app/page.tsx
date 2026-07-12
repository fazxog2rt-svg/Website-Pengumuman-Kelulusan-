'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GraduationCap, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ThemeToggle } from '@/components/theme-toggle';
import { ResultCard, type StudentResult } from '@/components/result-card';

export default function StudentPage() {
  const [nisn, setNisn] = useState('');
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<StudentResult | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{10}$/.test(nisn)) return toast.error('NISN harus 10 digit angka');
    if (token.length !== 16) return toast.error('Token harus 16 karakter');
    setLoading(true);
    try {
      const data = await api<StudentResult>(
        '/public/student/login',
        { method: 'POST', body: JSON.stringify({ nisn, token }) },
        false,
      );
      setResult(data);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Terjadi kesalahan';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative min-h-screen aurora overflow-hidden">
      <header className="relative z-10 flex items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2 font-semibold">
          <GraduationCap className="h-6 w-6 text-brand-500" />
          <span>Pengumuman Kelulusan</span>
        </div>
        <ThemeToggle />
      </header>

      <div className="relative z-10 mx-auto flex max-w-2xl flex-col items-center px-4 pb-24 pt-8">
        <AnimatePresence mode="wait">
          {!result ? (
            <motion.div
              key="form"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4 }}
              className="w-full max-w-md"
            >
              <div className="mb-8 text-center">
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.1 }}
                  className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600/20 text-brand-500"
                >
                  <GraduationCap className="h-8 w-8" />
                </motion.div>
                <h1 className="text-2xl font-bold sm:text-3xl">Cek Status Kelulusan</h1>
                <p className="mt-2 text-sm text-foreground/60">
                  Masukkan NISN dan Token yang telah dibagikan sekolah.
                </p>
              </div>

              <form onSubmit={onSubmit} className="glass rounded-2xl p-6 shadow-xl">
                <label className="mb-1.5 block text-sm font-medium">NISN</label>
                <Input
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="10 digit NISN"
                  value={nisn}
                  onChange={(e) => setNisn(e.target.value.replace(/\D/g, ''))}
                  className="mb-4"
                />
                <label className="mb-1.5 block text-sm font-medium">Token</label>
                <Input
                  maxLength={16}
                  placeholder="16 karakter token"
                  value={token}
                  onChange={(e) => setToken(e.target.value.trim())}
                  className="mb-6 font-mono tracking-wider"
                />
                <Button type="submit" size="lg" className="w-full" loading={loading}>
                  {loading ? 'Memeriksa...' : 'Lihat Hasil'}
                </Button>
                <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-foreground/50">
                  <ShieldCheck className="h-3.5 w-3.5" /> Data terenkripsi & aman
                </p>
              </form>
            </motion.div>
          ) : (
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full"
            >
              <ResultCard result={result} onBack={() => setResult(null)} nisn={nisn} token={token} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {loading && (
        <div className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center opacity-30">
          <Loader2 className="h-40 w-40 animate-spin text-brand-500/30" />
        </div>
      )}
    </main>
  );
}
