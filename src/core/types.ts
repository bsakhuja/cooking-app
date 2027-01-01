export type RecipeId = string;

export interface Ingredient {
  name: string;
  quantity?: string; // free text, e.g. "1 1/2 cups"
  section?: boolean; // a heading such as "Dressing", not an ingredient
}

/** Prefix marking a step that is a section heading. */
export const SECTION = '## ';

export interface Recipe {
  id: RecipeId;
  title: string;
  sourceUrl?: string;
  sourceName?: string;
  sourceType: 'nyt' | 'saved' | 'new' | 'other';
  ingredients: Ingredient[];
  steps: string[];
  tags: string[]; // protein, season, cuisine, folders all live here for now
  servings?: number;
  totalMinutes?: number;
  notes?: string;
  rating?: number; // 1-5, carried over from Crouton
  favorite?: boolean; // hearted by anyone in the household
  photoCount?: number; // photos are stored apart from the recipe, see data/photos.ts
  createdAt?: string; // set by the database when the recipe was added
  /** Manual "cooked before the app existed" override. */
  markedCooked?: boolean;
}

/** One time a recipe was cooked. Ratings are keyed by person name (user-entered settings). */
export interface CookLogEntry {
  id: string;
  recipeId: RecipeId;
  date: string; // YYYY-MM-DD
  ratings: Record<string, number>; // 1-5 per person
  notes?: string;
  wouldRepeat?: boolean;
}

export interface PlanSlot {
  date: string;
  meal: 'dinner' | 'lunch';
  recipeId: RecipeId;
  leftoverOf?: RecipeId;
}

export type CookStatus = 'cooked' | 'planned' | 'not-cooked';
