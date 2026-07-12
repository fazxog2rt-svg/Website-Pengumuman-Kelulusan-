import { z } from 'zod';

export const loginSchema = z
  .object({
    identifier: z.string().min(3).max(120), // email or username
    password: z.string().min(6).max(200),
    rememberMe: z.boolean().optional().default(false),
    twoFactorCode: z.string().length(6).optional(),
    captchaToken: z.string().optional(),
  })
  .strict();
export type LoginDto = z.infer<typeof loginSchema>;

export const refreshSchema = z
  .object({ refreshToken: z.string().optional() })
  .strict();
export type RefreshDto = z.infer<typeof refreshSchema>;

export const enable2faSchema = z.object({ code: z.string().length(6) }).strict();
export type Enable2faDto = z.infer<typeof enable2faSchema>;
