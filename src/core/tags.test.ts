import { describe, expect, it } from 'vitest';
import { allTags, autoTags } from './tags';
import type { Recipe } from './types';

const recipe = (title: string, ingredients: string[] = [], tags: string[] = []): Recipe => ({
  id: title, title, tags, sourceType: 'new', ingredients: ingredients.map((name) => ({ name })), steps: [],
});

describe('automatic tags', () => {
  it('finds protein, cuisine, season and course', () => {
    expect(autoTags(recipe('Chicken Tacos', ['chicken thighs', 'corn tortillas']))).toEqual(['Chicken', 'Mexican']);
    expect(autoTags(recipe('Zucchini Risotto', ['arborio rice', 'zucchini', 'vegetable broth']))).toEqual(['Vegetarian', 'Italian', 'Summer']);
    expect(autoTags(recipe('Pumpkin Pie', ['pumpkin', 'eggs', 'cream']))).toEqual(['Fall', 'Dessert']);
  });

  it('does not count stock or sauce as the protein, but they rule out vegetarian', () => {
    expect(autoTags(recipe('Mushroom Barley', ['chicken stock', 'barley', 'mushrooms']))).toEqual([]);
    expect(autoTags(recipe('Green Beans', ['green beans', 'fish sauce', 'garlic']))).toEqual(['Beans']);
  });

  it('leaves a kind alone once it has a hand-set tag, and never changes the recipe', () => {
    const r = recipe('Chicken Tacos', ['chicken', 'tortillas'], ['Turkey']);
    expect(allTags(r)).toEqual(['Turkey', 'Mexican']);
    expect(r.tags).toEqual(['Turkey']);
  });

  it('does not repeat a hand-set tag', () => {
    expect(allTags(recipe('Lentil Soup', ['lentils', 'carrot', 'water'], ['soup']))).toEqual(['soup', 'Beans', 'Vegetarian']);
  });
});

describe('look-alikes', () => {
  it('knows an oyster mushroom wherever the word mushroom sits', () => {
    expect(autoTags(recipe('Farro Soup', ['mixed mushrooms (such as shiitake, oyster, and/or maitake)', 'farro', 'water']))).not.toContain('Shellfish');
    expect(autoTags(recipe('Stir-Fry', ['mushrooms', 'oyster sauce', 'rice']))).not.toContain('Vegetarian');
  });

  it('reads burgers, sausages and mushrooms by what is in them', () => {
    expect(autoTags(recipe('Turkey Burgers', ['ground turkey', 'buns']))).toEqual(['Turkey']);
    expect(autoTags(recipe('Chicken Sausage Pasta', ['chicken sausage', 'pasta']))).not.toContain('Pork');
    expect(autoTags(recipe('Mushroom Soup', ['oyster and shiitake mushrooms', 'water', 'thyme']))).toEqual(['Vegetarian', 'Soup']);
  });

  it('keeps a cake a dessert when the title goes on to name the frosting', () => {
    expect(autoTags(recipe('Carrot Cake with Cream Cheese Frosting', ['carrots', 'flour']))).toContain('Dessert');
  });

  it('adds beans beside a hand-set Vegetarian', () => {
    expect(allTags(recipe('Black Bean Chili', ['black beans'], ['Vegetarian']))).toEqual(['Vegetarian', 'Beans', 'Winter']);
  });
});
