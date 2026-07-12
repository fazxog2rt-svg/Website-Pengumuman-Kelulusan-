import { z } from 'zod';

export const genderEnum = z.enum(['MALE', 'FEMALE']);

export const createStudentSchema = z
  .object({
    nisn: z.string().regex(/^\d{10}$/, 'NISN must be exactly 10 digits'),
    nis: z.string().max(30).optional(),
    fullName: z.string().min(2).max(150),
    gender: genderEnum,
    birthPlace: z.string().max(100).optional(),
    birthDate: z.coerce.date().optional(),
    address: z.string().max(300).optional(),
    phone: z.string().max(25).optional(),
    whatsapp: z.string().max(25).optional(),
    email: z.string().email().optional(),
    classId: z.string().uuid(),
    majorId: z.string().uuid(),
  })
  .strict();
export type CreateStudentDto = z.infer<typeof createStudentSchema>;

export const updateStudentSchema = createStudentSchema.partial().strict();
export type UpdateStudentDto = z.infer<typeof updateStudentSchema>;

export const bulkDeleteSchema = z.object({ ids: z.array(z.string().uuid()).min(1) }).strict();
export type BulkDeleteDto = z.infer<typeof bulkDeleteSchema>;

export const bulkUpdateSchema = z
  .object({
    ids: z.array(z.string().uuid()).min(1),
    data: z
      .object({ classId: z.string().uuid().optional(), majorId: z.string().uuid().optional() })
      .strict(),
  })
  .strict();
export type BulkUpdateDto = z.infer<typeof bulkUpdateSchema>;

export const queryStudentsSchema = z
  .object({
    q: z.string().max(120).optional(),
    classId: z.string().uuid().optional(),
    majorId: z.string().uuid().optional(),
    status: z.enum(['PENDING', 'LULUS', 'TIDAK_LULUS']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(['fullName', 'nisn', 'createdAt']).default('createdAt'),
    sortDir: z.enum(['asc', 'desc']).default('desc'),
  })
  .strip();
export type QueryStudentsDto = z.infer<typeof queryStudentsSchema>;
