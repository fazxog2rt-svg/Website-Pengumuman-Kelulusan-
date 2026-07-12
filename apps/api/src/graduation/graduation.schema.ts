import { z } from 'zod';

export const setStatusSchema = z
  .object({
    status: z.enum(['LULUS', 'TIDAK_LULUS', 'PENDING']),
    finalScore: z.coerce.number().min(0).max(100).optional(),
  })
  .strict();
export type SetStatusDto = z.infer<typeof setStatusSchema>;

export const bulkSetStatusSchema = z
  .object({
    studentIds: z.array(z.string().uuid()).min(1),
    status: z.enum(['LULUS', 'TIDAK_LULUS', 'PENDING']),
  })
  .strict();
export type BulkSetStatusDto = z.infer<typeof bulkSetStatusSchema>;
