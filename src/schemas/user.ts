import { z } from 'zod'
import { i18n } from '@/i18n'

export function createUserSchema(mode: 'create' | 'edit') {
  const t = i18n.global.t
  return z.object({
    code: z.string().trim().min(1, t('validation.codeRequired')),
    name: z.string().trim().min(2, t('validation.nameMin')),
    password:
      mode === 'create'
        ? z.string().trim().min(1, t('validation.passwordRequired'))
        : z.string().optional(),
    isActive: z.boolean(),
    isAdmin: z.boolean(),
  })
}

export type UserFormValues = z.infer<ReturnType<typeof createUserSchema>>
