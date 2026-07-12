import { z } from 'zod';

export const studentLoginSchema = z
  .object({
    nisn: z.string().regex(/^\d{10}$/, 'NISN harus 10 digit'),
    token: z.string().length(16, 'Token tidak valid'),
  })
  .strict();
export type StudentLoginDto = z.infer<typeof studentLoginSchema>;
