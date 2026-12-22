/** Every ingredient a sample meal uses, with the wider groups it belongs to. */
export const INGREDIENT_GROUPS = {
  avocado: [],
  bacon: ["pork", "red meat", "meat"],
  basil: [],
  "bean sprouts": [],
  beef: ["red meat", "meat"],
  "bell pepper": [],
  "black beans": ["beans"],
  bread: ["gluten", "wheat", "carbs"],
  broccoli: [],
  butter: ["dairy"],
  "butternut squash": ["squash"],
  cabbage: [],
  carrot: [],
  cheese: ["dairy"],
  chicken: ["poultry", "meat"],
  chickpeas: ["beans"],
  chile: ["spicy"],
  cilantro: [],
  coconut: [],
  cod: ["fish"],
  "corn tortillas": ["corn", "tortillas", "carbs"],
  cream: ["dairy"],
  cucumber: [],
  egg: [],
  eggplant: [],
  "fish sauce": ["fish"],
  flour: ["gluten", "wheat"],
  "flour tortillas": ["gluten", "wheat", "tortillas", "carbs"],
  garlic: [],
  ginger: [],
  lamb: ["red meat", "meat"],
  lemon: ["citrus"],
  lettuce: [],
  lime: ["citrus"],
  mayonnaise: ["egg"],
  milk: ["dairy"],
  miso: ["soy", "gluten"],
  mushrooms: [],
  "olive oil": [],
  olives: [],
  onion: [],
  parsley: [],
  pasta: ["gluten", "wheat", "carbs"],
  peanuts: ["nuts"],
  pear: [],
  peas: [],
  pickles: [],
  "pine nuts": ["tree nuts", "nuts"],
  rice: ["carbs"],
  "rice noodles": ["rice", "noodles", "carbs"],
  salmon: ["fish"],
  sesame: [],
  shrimp: ["shellfish"],
  "soy sauce": ["soy", "gluten", "wheat"],
  spinach: [],
  tofu: ["soy"],
  tomato: [],
  wine: ["alcohol"],
  yogurt: ["dairy"],
} satisfies Record<string, string[]>;

export type Ingredient = keyof typeof INGREDIENT_GROUPS;

/** What each diet rules out, as ingredients or groups. */
export const DIET_EXCLUSIONS = {
  vegetarian: ["meat", "fish", "shellfish"],
  vegan: ["meat", "fish", "shellfish", "dairy", "egg", "honey"],
  pescatarian: ["meat"],
  "gluten-free": ["gluten"],
  "dairy-free": ["dairy"],
} satisfies Record<string, string[]>;

export type Diet = keyof typeof DIET_EXCLUSIONS;

export type SampleMeal = {
  mealName: string;
  cuisine: string;
  minutes: number;
  reason: string;
  ingredients: Ingredient[];
  diets: Diet[];
};

/** A meal's ingredients plus every group they belong to. */
export function tagsOf(ingredients: Ingredient[]): Set<string> {
  return new Set(ingredients.flatMap((name) => [name, ...INGREDIENT_GROUPS[name]]));
}

// Diets come from the ingredients, so a meal cannot carry a diet that it breaks.
function dietsOf(ingredients: Ingredient[]): Diet[] {
  const tags = tagsOf(ingredients);
  return (Object.keys(DIET_EXCLUSIONS) as Diet[]).filter(
    (diet) => !DIET_EXCLUSIONS[diet].some((tag) => tags.has(tag)),
  );
}

const meals: Omit<SampleMeal, "diets">[] = [
  {
    mealName: "Pasta Pomodoro",
    cuisine: "Italian",
    minutes: 25,
    reason: "A bright tomato and basil sauce that comes together while the pasta boils.",
    ingredients: ["pasta", "tomato", "garlic", "basil", "olive oil"],
  },
  {
    mealName: "Margherita Flatbread",
    cuisine: "Italian",
    minutes: 25,
    reason: "All the comfort of pizza night without waiting on dough.",
    ingredients: ["bread", "tomato", "cheese", "basil", "olive oil"],
  },
  {
    mealName: "Linguine With Pesto",
    cuisine: "Italian",
    minutes: 20,
    reason: "Fresh basil and pine nuts make a fast sauce that tastes like summer.",
    ingredients: ["pasta", "basil", "pine nuts", "cheese", "garlic", "olive oil"],
  },
  {
    mealName: "Pasta alla Norma",
    cuisine: "Italian",
    minutes: 45,
    reason: "Silky roasted eggplant makes a meatless pasta feel generous.",
    ingredients: ["pasta", "eggplant", "tomato", "cheese", "garlic", "basil", "chile", "olive oil"],
  },
  {
    mealName: "Shrimp Scampi",
    cuisine: "Italian",
    minutes: 20,
    reason: "Garlicky, buttery shrimp over pasta feels special on a weeknight.",
    ingredients: ["shrimp", "pasta", "butter", "garlic", "lemon", "wine", "parsley", "chile", "olive oil"],
  },
  {
    mealName: "Black Bean Tacos",
    cuisine: "Mexican",
    minutes: 20,
    reason: "Pantry beans, avocado and lime make a satisfying dinner with little cooking.",
    ingredients: ["black beans", "corn tortillas", "avocado", "onion", "cilantro", "lime", "chile"],
  },
  {
    mealName: "Cheese and Pepper Quesadillas",
    cuisine: "Mexican",
    minutes: 15,
    reason: "Crisp, melty and ready in minutes, with sweet peppers for balance.",
    ingredients: ["flour tortillas", "cheese", "bell pepper", "onion"],
  },
  {
    mealName: "Sheet-Pan Chicken Fajitas",
    cuisine: "Mexican",
    minutes: 30,
    reason: "Everything roasts on one pan, so cleanup is as quick as dinner.",
    ingredients: ["chicken", "bell pepper", "onion", "flour tortillas", "lime", "chile", "olive oil"],
  },
  {
    mealName: "Baja Fish Tacos",
    cuisine: "Mexican",
    minutes: 30,
    reason: "Flaky fish and crunchy cabbage keep these tacos light.",
    ingredients: ["cod", "corn tortillas", "cabbage", "mayonnaise", "lime", "cilantro", "chile"],
  },
  {
    mealName: "Chana Masala",
    cuisine: "Indian",
    minutes: 40,
    reason: "Chickpeas simmered with tomato and spices are hearty and good for leftovers.",
    ingredients: ["chickpeas", "tomato", "onion", "garlic", "ginger", "chile", "cilantro"],
  },
  {
    mealName: "Palak Paneer",
    cuisine: "Indian",
    minutes: 35,
    reason: "Creamy spinach and soft cheese make greens the best part of dinner.",
    ingredients: ["spinach", "cheese", "cream", "onion", "garlic", "ginger", "chile"],
  },
  {
    mealName: "Chicken Tikka Masala",
    cuisine: "Indian",
    minutes: 50,
    reason: "Yogurt-marinated chicken in a creamy tomato sauce pleases almost everyone.",
    ingredients: ["chicken", "yogurt", "cream", "butter", "tomato", "onion", "garlic", "ginger", "chile"],
  },
  {
    mealName: "Shakshuka",
    cuisine: "Middle Eastern",
    minutes: 30,
    reason: "Eggs poached in peppery tomato sauce turn staples into a one-pan dinner.",
    ingredients: ["egg", "tomato", "bell pepper", "onion", "garlic", "chile", "parsley", "olive oil"],
  },
  {
    mealName: "Falafel Pitas With Tahini",
    cuisine: "Middle Eastern",
    minutes: 45,
    reason: "Crisp chickpea patties and cool cucumber make a filling sandwich.",
    ingredients: ["chickpeas", "bread", "sesame", "onion", "garlic", "parsley", "cucumber", "tomato", "lemon"],
  },
  {
    mealName: "Vegetable Fried Rice",
    cuisine: "Chinese",
    minutes: 20,
    reason: "A fast way to turn leftover rice and vegetables into a full meal.",
    ingredients: ["rice", "egg", "peas", "carrot", "onion", "garlic", "ginger", "soy sauce", "sesame"],
  },
  {
    mealName: "Tofu and Broccoli Stir-Fry",
    cuisine: "Chinese",
    minutes: 25,
    reason: "Crisp tofu and broccoli soak up a savory ginger sauce.",
    ingredients: ["tofu", "broccoli", "soy sauce", "garlic", "ginger", "sesame", "rice"],
  },
  {
    mealName: "Butternut Squash Coconut Curry",
    cuisine: "Thai",
    minutes: 45,
    reason: "Sweet squash and coconut milk mellow a warmly spiced curry.",
    ingredients: ["butternut squash", "coconut", "onion", "garlic", "ginger", "chile", "lime", "rice"],
  },
  {
    mealName: "Pad Thai",
    cuisine: "Thai",
    minutes: 35,
    reason: "Sweet, sour and salty noodles beat takeout and cook in one pan.",
    ingredients: [
      "rice noodles", "shrimp", "tofu", "egg", "peanuts", "fish sauce", "bean sprouts", "onion", "garlic", "lime", "chile",
    ],
  },
  {
    mealName: "Miso-Glazed Salmon",
    cuisine: "Japanese",
    minutes: 25,
    reason: "A four-ingredient glaze gives salmon deep flavor with little work.",
    ingredients: ["salmon", "miso", "soy sauce", "ginger", "sesame", "onion", "rice"],
  },
  {
    mealName: "Beef Bulgogi",
    cuisine: "Korean",
    minutes: 30,
    reason: "Thin-sliced beef in a sweet soy marinade sears in minutes.",
    ingredients: ["beef", "soy sauce", "pear", "garlic", "ginger", "sesame", "onion", "rice"],
  },
  {
    mealName: "Chicken Pho",
    cuisine: "Vietnamese",
    minutes: 75,
    reason: "A fragrant broth with herbs and lime is worth a slower evening.",
    ingredients: ["chicken", "rice noodles", "onion", "ginger", "fish sauce", "bean sprouts", "basil", "cilantro", "lime"],
  },
  {
    mealName: "Greek Salad With Chickpeas",
    cuisine: "Greek",
    minutes: 15,
    reason: "Chickpeas turn a crisp, briny salad into a no-cook dinner.",
    ingredients: ["chickpeas", "cucumber", "tomato", "cheese", "olives", "onion", "lemon", "olive oil"],
  },
  {
    mealName: "Moussaka",
    cuisine: "Greek",
    minutes: 90,
    reason: "Layers of eggplant and spiced lamb make a weekend centerpiece.",
    ingredients: ["lamb", "eggplant", "tomato", "onion", "garlic", "milk", "butter", "flour", "cheese", "egg", "olive oil"],
  },
  {
    mealName: "Mushroom Omelet",
    cuisine: "French",
    minutes: 15,
    reason: "Buttery mushrooms and eggs make a small dinner feel complete.",
    ingredients: ["egg", "mushrooms", "butter", "cheese", "parsley"],
  },
  {
    mealName: "Boeuf Bourguignon",
    cuisine: "French",
    minutes: 180,
    reason: "A slow braise fills the house with good smells and feeds you twice.",
    ingredients: ["beef", "bacon", "wine", "mushrooms", "carrot", "onion", "garlic", "butter", "flour"],
  },
  {
    mealName: "Grilled Cheese and Tomato Soup",
    cuisine: "American",
    minutes: 30,
    reason: "A classic pairing that suits kids, cold nights and tired cooks.",
    ingredients: ["bread", "cheese", "butter", "tomato", "cream", "onion", "garlic"],
  },
  {
    mealName: "Classic Cheeseburgers",
    cuisine: "American",
    minutes: 25,
    reason: "Juicy burgers at home are faster than a trip out.",
    ingredients: ["beef", "bread", "cheese", "sesame", "lettuce", "tomato", "onion", "pickles"],
  },
];

export const sampleMeals: SampleMeal[] = meals.map((meal) => ({
  ...meal,
  diets: dietsOf(meal.ingredients),
}));
