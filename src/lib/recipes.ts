import { z } from "zod";

const isHttpLink = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const optionalInt = (max: number) => z.number().int().min(1).max(max).nullable().default(null);
const perServing = () => z.number().min(0).max(20000).nullable().default(null);

export const recipeSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(120),
  ingredients: z.string().max(20000).default(""),
  method: z.string().max(20000).default(""),
  link: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((value) => value || null)
    .refine((value) => value === null || isHttpLink(value), {
      message: "Use a link that starts with http:// or https://",
    })
    .default(null),
  // Blank entries (from "a, , b") are dropped rather than rejected.
  tags: z
    .array(z.string().trim().toLowerCase())
    .max(10)
    .transform((tags) => [...new Set(tags.filter((tag) => tag.length > 0))])
    .pipe(z.array(z.string().max(30)))
    .default([]),
  servings: optionalInt(100),
  minutes: optionalInt(2880),
  kcal: perServing(),
  proteinG: perServing(),
  carbsG: perServing(),
  fatG: perServing(),
  favourite: z.boolean().default(false),
});

/** Ingredient or method text split into its non-blank lines. */
export function toLines(text: string): string[] {
  return text.split("\n").map((line) => line.trim()).filter(Boolean);
}
