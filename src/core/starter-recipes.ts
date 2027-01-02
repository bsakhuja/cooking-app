/**
 * Starter dinners for a new household. Written for this app (not copied or adapted from any site or book), so they
 * can be shipped with it. Ids are fixed, so adding them twice never makes duplicates.
 */
import { splitIngredient } from './draft.js';
import type { Recipe } from './types.js';

const starter = (slug: string, title: string, totalMinutes: number, ingredients: string[], steps: string[]): Recipe => ({
  id: `starter-${slug}`, title, sourceType: 'other', sourceName: 'Simmer & Fig starter', tags: [], servings: 4, totalMinutes,
  ingredients: ingredients.map(splitIngredient), steps,
});

export const STARTER_RECIPES: Recipe[] = [
  starter('sheet-pan-chicken', 'Sheet-Pan Chicken Thighs with Potatoes', 50,
    ['2 pounds bone-in chicken thighs', '1 1/2 pounds small potatoes, halved', '1 pound green beans, trimmed', '3 tablespoons olive oil', '4 cloves garlic, minced', '1 teaspoon smoked paprika', '1 1/2 teaspoons salt', '1 lemon, cut into wedges'],
    ['Heat the oven to 425°F. Toss the potatoes with half the oil and half the salt on a large sheet pan.', 'Rub the chicken with the rest of the oil and salt, the garlic and paprika. Nestle it among the potatoes and roast for 25 minutes.', 'Add the green beans, turning them in the pan juices. Roast for 15 minutes more, until the chicken reaches 165°F.', 'Squeeze lemon over everything and serve.']),
  starter('chicken-rice-soup', 'Chicken and Rice Soup', 45,
    ['1 tablespoon olive oil', '1 onion, diced', '3 carrots, sliced', '3 stalks celery, sliced', '8 cups chicken broth', '1 1/2 pounds boneless chicken thighs', '3/4 cup long-grain white rice', '1 teaspoon salt', '1/4 cup chopped parsley'],
    ['Heat the oil in a large pot over medium heat. Cook the onion, carrots and celery for 6 minutes.', 'Add the broth, chicken and salt. Bring to a boil, then simmer for 15 minutes, until the chicken reaches 165°F.', 'Lift out the chicken and stir the rice into the pot. Simmer for 15 minutes.', 'Shred the chicken, return it to the pot, and stir in the parsley.']),
  starter('turkey-tacos', 'Weeknight Turkey Tacos', 30,
    ['1 tablespoon olive oil', '1 onion, diced', '1 1/2 pounds ground turkey', '2 teaspoons chili powder', '1 teaspoon cumin', '1 teaspoon salt', '1/2 cup salsa', '12 small tortillas', '2 cups shredded lettuce', '1 cup shredded cheddar', '1 lime, cut into wedges'],
    ['Heat the oil in a skillet over medium-high heat and cook the onion for 4 minutes.', 'Add the turkey, breaking it up, and cook until no pink remains and it reaches 165°F, about 8 minutes.', 'Stir in the chili powder, cumin, salt and salsa. Simmer for 3 minutes.', 'Warm the tortillas. Serve with the lettuce, cheese and lime.']),
  starter('beef-broccoli', 'Beef and Broccoli Stir-Fry', 30,
    ['1 1/4 cups long-grain white rice', '1 1/4 pounds flank steak, thinly sliced against the grain', '1/3 cup soy sauce', '1 tablespoon brown sugar', '2 teaspoons cornstarch', '2 tablespoons vegetable oil', '1 pound broccoli florets', '3 cloves garlic, minced', '1 tablespoon grated ginger'],
    ['Cook the rice following the package directions.', 'Stir the soy sauce, brown sugar, cornstarch and 1/4 cup water together.', 'Heat half the oil in a large skillet over high heat. Sear the beef for 2 to 3 minutes, then set it aside.', 'Add the rest of the oil and the broccoli with 3 tablespoons water. Cover for 3 minutes, then add the garlic and ginger for 1 minute.', 'Return the beef, pour in the sauce and toss until glossy. Serve over the rice.']),
  starter('pork-chops', 'Skillet Pork Chops with Apples', 35,
    ['4 boneless pork chops', '1 teaspoon salt', '1/2 teaspoon black pepper', '2 tablespoons olive oil', '2 apples, sliced', '1 onion, sliced', '1/2 cup chicken broth', '1 tablespoon Dijon mustard', '1 tablespoon butter'],
    ['Season the chops with the salt and pepper. Brown them in the oil over medium-high heat, 3 minutes a side, then set aside.', 'Cook the apples and onion in the same skillet for 7 minutes.', 'Stir in the broth and mustard. Return the chops, cover and cook until they reach 145°F, about 5 minutes.', 'Stir in the butter and let the chops rest for 3 minutes.']),
  starter('lemon-salmon', 'Lemon Butter Salmon with Asparagus', 25,
    ['4 salmon fillets', '1 pound asparagus, trimmed', '2 tablespoons butter, melted', '1 tablespoon olive oil', '2 cloves garlic, minced', '1 lemon', '1 teaspoon salt'],
    ['Heat the oven to 400°F. Toss the asparagus with the oil and half the salt on a sheet pan.', 'Add the salmon. Mix the butter, garlic, lemon zest and the rest of the salt, and spoon it over the fish.', 'Roast for 12 to 15 minutes, until the salmon reaches 145°F and flakes easily.', 'Squeeze the lemon over the pan and serve.']),
  starter('shrimp-pasta', 'Garlic Shrimp Linguine', 25,
    ['12 ounces linguine', '1 1/4 pounds shrimp, peeled', '3 tablespoons olive oil', '5 cloves garlic, sliced', '1/4 teaspoon red pepper flakes', '1 pint cherry tomatoes, halved', '2 tablespoons butter', '1/4 cup chopped parsley', '1 teaspoon salt'],
    ['Boil the linguine in well-salted water. Save 1 cup of the water before draining.', 'Cook the shrimp in half the oil over medium-high heat until pink and opaque, about 3 minutes. Set aside.', 'Add the rest of the oil, the garlic and pepper flakes for 1 minute, then the tomatoes and salt for 4 minutes.', 'Toss in the pasta, shrimp, butter, parsley and enough pasta water to coat.']),
  starter('sausage-pasta', 'Sausage and Spinach Pasta', 30,
    ['12 ounces rigatoni', '1 pound Italian sausage, casings removed', '1 onion, diced', '3 cloves garlic, minced', '28 ounces canned crushed tomatoes', '5 ounces baby spinach', '1/2 cup grated parmesan', '1/2 teaspoon salt'],
    ['Boil the rigatoni in salted water and drain.', 'Brown the sausage with the onion, breaking it up, until no pink remains and it reaches 160°F.', 'Add the garlic for 1 minute, then the tomatoes and salt. Simmer for 10 minutes.', 'Stir in the spinach until wilted, then the pasta and parmesan.']),
  starter('chickpea-curry', 'Chickpea and Spinach Curry', 35,
    ['1 1/4 cups basmati rice', '2 tablespoons vegetable oil', '1 onion, diced', '3 cloves garlic, minced', '1 tablespoon grated ginger', '2 tablespoons curry powder', '14 ounces canned diced tomatoes', '14 ounces coconut milk', '2 cans chickpeas, drained', '5 ounces baby spinach', '1 teaspoon salt'],
    ['Cook the rice following the package directions.', 'Cook the onion in the oil for 6 minutes. Add the garlic, ginger and curry powder and stir for 1 minute.', 'Add the tomatoes, coconut milk, chickpeas and salt. Simmer for 15 minutes.', 'Stir in the spinach until wilted and serve over the rice.']),
  starter('tofu-noodles', 'Crispy Tofu Noodle Bowls', 35,
    ['14 ounces extra-firm tofu, cubed', '2 tablespoons cornstarch', '3 tablespoons vegetable oil', '8 ounces rice noodles', '1/4 cup soy sauce', '2 tablespoons rice vinegar', '1 tablespoon honey', '1 tablespoon sesame oil', '2 carrots, cut into thin strips', '1 cucumber, sliced', '2 scallions, sliced'],
    ['Pat the tofu dry and toss it with the cornstarch.', 'Fry it in the vegetable oil over medium-high heat, turning, until crisp all over, about 12 minutes.', 'Cook the noodles following the package directions, then rinse under cold water.', 'Whisk the soy sauce, vinegar, honey and sesame oil. Toss with the noodles.', 'Top with the tofu, carrots, cucumber and scallions.']),
  starter('black-bean-chili', 'Black Bean and Sweet Potato Chili', 45,
    ['2 tablespoons olive oil', '1 onion, diced', '1 bell pepper, diced', '3 cloves garlic, minced', '1 tablespoon chili powder', '2 teaspoons cumin', '2 sweet potatoes, peeled and cubed', '28 ounces canned diced tomatoes', '2 cans black beans, drained', '2 cups vegetable broth', '1 teaspoon salt'],
    ['Cook the onion and pepper in the oil for 6 minutes. Add the garlic, chili powder and cumin for 1 minute.', 'Add everything else and bring to a boil.', 'Simmer, partly covered, until the sweet potatoes are tender, about 25 minutes. Taste and add salt if needed.']),
  starter('veggie-fried-rice', 'Vegetable Fried Rice with Eggs', 25,
    ['2 tablespoons vegetable oil', '4 eggs, beaten', '1 onion, diced', '2 carrots, diced', '1 cup frozen peas', '4 cups cold cooked rice', '3 tablespoons soy sauce', '1 tablespoon sesame oil', '3 scallions, sliced'],
    ['Scramble the eggs in half the vegetable oil until set, then set aside.', 'Add the rest of the oil and cook the onion and carrots for 5 minutes. Add the peas for 2 minutes.', 'Add the rice, breaking up clumps, and fry until steaming hot.', 'Stir in the eggs, soy sauce, sesame oil and scallions.']),
  starter('white-bean-shakshuka', 'Shakshuka with White Beans', 35,
    ['2 tablespoons olive oil', '1 onion, sliced', '1 bell pepper, sliced', '3 cloves garlic, minced', '2 teaspoons paprika', '1 teaspoon cumin', '28 ounces canned crushed tomatoes', '1 can white beans, drained', '6 eggs', '1/2 cup crumbled feta', '1 loaf crusty bread', '1 teaspoon salt'],
    ['Cook the onion and pepper in the oil for 8 minutes. Add the garlic, paprika and cumin for 1 minute.', 'Add the tomatoes, beans and salt. Simmer for 10 minutes.', 'Make six wells and crack an egg into each. Cover and cook until the whites and yolks are set, 7 to 10 minutes.', 'Scatter the feta over and serve with the bread.']),
  starter('mushroom-risotto', 'Mushroom Risotto', 45,
    ['6 cups vegetable broth', '3 tablespoons butter', '1 pound mushrooms, sliced', '1 onion, finely diced', '1 1/2 cups arborio rice', '1/2 cup white wine', '3/4 cup grated parmesan', '1 teaspoon salt'],
    ['Keep the broth warm in a saucepan.', 'Brown the mushrooms in 1 tablespoon butter, about 8 minutes, then set aside.', 'Cook the onion in 1 tablespoon butter for 5 minutes, add the rice for 1 minute, then the wine until it is absorbed.', 'Add the broth a ladle at a time, stirring often, until the rice is tender, about 20 minutes.', 'Stir in the mushrooms, parmesan, salt and the last of the butter.']),
];
