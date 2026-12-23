import { z } from 'zod';

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^[a-z0-9_]{3,30}$/,
        'Username must be 3-30 lowercase letters, numbers, or underscores'
      )
      .optional(),
    avatar: z.string().trim().max(300).optional(),
    favoriteTeam: z.string().trim().min(2).max(60).optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    'At least one permitted profile field must be provided'
  );
