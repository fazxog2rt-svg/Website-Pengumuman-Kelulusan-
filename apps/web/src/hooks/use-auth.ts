'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface Me {
  id: string;
  email: string;
  username: string;
  fullName: string;
  role: string;
  twoFactorEnabled: boolean;
  permissions: string[];
}

export function useAuth() {
  return useQuery<Me>({
    queryKey: ['me'],
    queryFn: () => api<Me>('/auth/me'),
    retry: false,
    staleTime: 60_000,
  });
}
