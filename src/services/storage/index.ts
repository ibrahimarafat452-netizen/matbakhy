import { z } from 'zod';
import { createStore } from './versionedStore';
export { createStore } from './versionedStore';
export type { Backend } from './versionedStore';

export const selectedItemSchema = z.object({
  id: z.string().min(1).max(60),
  nameAr: z.string().min(1).max(40),
  role: z.enum(['main', 'secondary']),
  custom: z.boolean(),
});
export type SelectedItem = z.infer<typeof selectedItemSchema>;

export const requestSchema = z.object({
  selected: z.array(selectedItemSchema).max(60),
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'any']),
  servings: z.number().int().min(1).max(12),
  light: z.boolean(),
  within30: z.boolean(),
  difficulty: z.enum(['easy', 'medium', 'any']),
});
export type RequestState = z.infer<typeof requestSchema>;
export const defaultRequest = (): RequestState => ({
  selected: [],
  mealType: 'any',
  servings: 2,
  light: false,
  within30: false,
  difficulty: 'any',
});

export const requestStore = createStore({
  key: 'loqma.request',
  version: 1,
  schema: requestSchema,
  defaults: defaultRequest,
});
export const usualStore = createStore({
  key: 'loqma.usual',
  version: 1,
  schema: z.array(selectedItemSchema).max(60),
  defaults: () => [],
});
