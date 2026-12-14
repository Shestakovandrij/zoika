import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

export const CATEGORIES = ['hard', 'semi-hard', 'soft', 'gift'] as const;
export const STATUSES = ['in_stock', 'made_to_order'] as const;

// Decap CMS може записати порожнє числове поле як "" — перетворюємо на undefined.
const optNum = z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.number().min(0).optional());

// Рядок «назва — значення» (характеристики, харчова цінність). sub: підпункт (напр. «з них насичені»).
const row = z.object({ name: z.string(), value: z.string(), sub: z.boolean().optional() });

// Варіант витримки зі своєю ціною за кг. Ціну шматочка рахує lib/cheeses.ts від weight_g.
// Ключ варіанта в кошику: `${slug}@${from}` або `${slug}@${from}-${to}`.
const variant = z.object({
  aging_from: z.coerce.number().int().positive(),
  aging_to: optNum,
  price_kg: z.coerce.number().positive(),
});

const cheeseFields = (image: () => z.ZodTypeAny) =>
  z.object({
    title: z.string(),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    category: z.enum(CATEGORIES),
    weight_g: z.coerce.number().int().positive(),
    aging_months: optNum,
    // ціна за шматок; для сиру з варіантами витримки не потрібна (береться з variants)
    price_uah: optNum,
    variants: z.array(variant).default([]),
    status: z.enum(STATUSES),
    excerpt: z.string(),
    description: z.string(),
    composition: z.string(),
    storage: z.string(),
    pairing: z.string(),
    specs: z.array(row).default([]),
    nutrition: z.array(row).default([]),
    // текст етикетки; порожні поля на сайті не показуються, блок без назви не показується зовсім
    label: z
      .object({
        name: z.string().default(''),
        standard: z.string().default(''),
        fat: z.string().default(''),
        shelf_life: z.string().default(''),
        note: z.string().default(''),
      })
      .optional(),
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
      uk: cheeseFields(image).refine((c) => c.price_uah || c.variants.length, { message: 'Потрібна ціна за шт. або хоча б один варіант витримки' }),
      en: cheeseFields(image).partial().optional(),
    }),
});

export const collections = { cheeses };
