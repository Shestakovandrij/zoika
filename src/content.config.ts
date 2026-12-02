import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

export const CATEGORIES = ['hard', 'semi-hard', 'soft', 'gift'] as const;
export const STATUSES = ['in_stock', 'made_to_order'] as const;

// Decap CMS може записати порожнє числове поле як "" — перетворюємо на undefined.
const optNum = z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.number().min(0).optional());

const cheeseFields = (image: () => z.ZodTypeAny) =>
  z.object({
    title: z.string(),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    category: z.enum(CATEGORIES),
    weight_g: z.coerce.number().int().positive(),
    aging_months: optNum,
    price_uah: z.coerce.number().positive(),
    status: z.enum(STATUSES),
    excerpt: z.string(),
    description: z.string(),
    composition: z.string(),
    storage: z.string(),
    pairing: z.string(),
    images: z.array(image()).default([]),
    featured: z.boolean().default(false),
    sort: z.coerce.number().default(100),
  });

// Один файл = один сир. Формат Decap CMS i18n `single_file`: { "uk": {...}, "en": {...} }.
// Українська частина обов'язкова, англійська може бути неповною (бракуючі поля беруться з uk).
const cheeses = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/cheeses' }),
  schema: ({ image }) =>
    z.object({
      uk: cheeseFields(image),
      en: cheeseFields(image).partial().optional(),
    }),
});

export const collections = { cheeses };
