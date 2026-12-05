/** Types for scripts/dish-cost.mjs (a plain node script the test suite imports). */
export interface PriceGroup { group: string; egp_per_kg: number; priced_from?: string; source_note?: string; examples?: string[]; spellings?: string[] | number }
export interface Prices { read_at: string; sources: string[]; units: Record<string, number>; piece_weights_g?: Record<string, number>; groups: PriceGroup[] }
export interface IngredientLine { name: string; quantity?: number; unit?: string }
export interface CostDetail { name: string; qty?: number; unit?: string; grams: number; billed: number; group: string; egp: number }
export interface DishCost { name: string; id?: string; servings: number; total: number; perPortion: number; detail: CostDetail[]; unpriced: string[] }
export const PRICES: Prices;
export const SOAKED_OIL: number;
export function groupFor(name: string): PriceGroup | undefined;
export function gramsOf(ing: IngredientLine): number;
export function defaultGrams(ing: IngredientLine, group?: PriceGroup): number;
export function dishCost(dish: { recipe?: { name?: string; servings?: number; ingredients?: IngredientLine[] }; id?: string }, groups?: PriceGroup[]): DishCost;
