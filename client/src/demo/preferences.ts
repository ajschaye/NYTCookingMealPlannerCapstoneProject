import { formatCookTime } from "@shared/schema";
import { DIET_EXCLUSIONS, INGREDIENT_GROUPS, sampleMeals, type Diet } from "./meals";

export type Preferences = {
  diets: Diet[];
  /** Ingredients, groups and cuisines the meals must not have. */
  exclude: Set<string>;
  /** Ingredients, groups and cuisines to put first. */
  like: Set<string>;
  maxMinutes?: number;
  /** Diets the sample meals hold no data for. */
  unchecked: string[];
};

const QUICK_MINUTES = 30;

const DIET_WORDS: [string, Diet][] = [
  ["vegetarians?|veggie|meatless", "vegetarian"],
  ["vegans?|plant based", "vegan"],
  ["pesc[ae]tarians?", "pescatarian"],
  ["celiac|coeliac", "gluten-free"],
];

/** A label of undefined takes the second word: "low carb" gives "low-carb". */
const UNCHECKED_DIETS: [string, string | undefined][] = [
  ["keto(?:genic)?", "keto"],
  ["halal", "halal"],
  ["kosher", "kosher"],
  ["paleo", "paleo"],
  ["whole ?30", "Whole30"],
  ["diabetic|diabetes", "diabetic"],
  ["sugar free|no (?:added )?sugar", "sugar-free"],
  ["salt free|no (?:added )?salt", "salt-free"],
  ["low(?:er)? (?:in )?(?:carb|sodium|salt|fat|calorie|sugar|fodmap|cholesterol)[a-z]*", undefined],
];

const DIET = [...DIET_WORDS, ...UNCHECKED_DIETS].map(([words]) => words).join("|");
const NOT_THIS_DIET = new RegExp(`\\b(?:not|non|no|isnt|arent) (?:an? )?(?:${DIET})(?: (?:or|nor|and) (?:${DIET}))*\\b`, "g");

const CUISINE_WORDS: Record<string, string[]> = {
  asian: ["Chinese", "Thai", "Japanese", "Korean", "Vietnamese"],
  mediterranean: ["Greek", "Italian", "Middle Eastern"],
};
for (const { cuisine } of sampleMeals) CUISINE_WORDS[cuisine.toLowerCase()] = [cuisine];

/** Food words that are not already an ingredient or group name. */
const SYNONYMS: Record<string, string[]> = {
  "animal products": DIET_EXCLUSIONS.vegan,
  aubergine: ["eggplant"],
  casein: ["dairy"],
  coriander: ["cilantro"],
  crustacean: ["shellfish"],
  "coconut milk": ["coconut"],
  chili: ["chile"],
  chilli: ["chile"],
  feta: ["cheese"],
  lactose: ["dairy"],
  mayo: ["mayonnaise"],
  milk: ["dairy"],
  mozzarella: ["cheese"],
  paneer: ["cheese"],
  parmesan: ["cheese"],
  "peanut butter": ["peanuts"],
  pepper: ["bell pepper"],
  prawn: ["shrimp"],
  scallion: ["onion"],
  soya: ["soy"],
  seafood: ["fish", "shellfish"],
  spaghetti: ["pasta"],
  spice: ["spicy"],
  "spicy food": ["spicy"],
  tahini: ["sesame"],
  tortilla: ["tortillas"],
  "red pepper": ["bell pepper"],
  "green pepper": ["bell pepper"],
  whey: ["dairy"],
};

/** Foods no sample meal uses. Knowing them keeps a list such as "no celery, nuts or fish" together. */
const OTHER_FOODS = [
  "artichoke", "asparagus", "beet", "brussels sprout", "cauliflower", "celery", "duck", "ham", "honey", "kale", "lentil",
  "liver", "mango", "mustard", "pineapple", "potato", "quinoa", "raisin", "sausage", "steak", "sugar", "turkey", "veal",
  "vinegar", "zucchini",
];
const OTHER_ALLERGENS = [
  "almond", "cashew", "pecan", "pistachio", "walnut", "anchovy", "sardine", "tuna",
  "clam", "crab", "lobster", "mussel", "octopus", "oyster", "scallop", "squid",
];

const ALLERGENS = new Set([
  "nuts", "tree nuts", "peanuts", "dairy", "egg", "gluten", "wheat", "soy", "sesame", "fish", "shellfish", ...OTHER_ALLERGENS,
]);
const isAllergen = (tag: string) =>
  [tag, ...(INGREDIENT_GROUPS[tag as keyof typeof INGREDIENT_GROUPS] ?? [])].some((name) => ALLERGENS.has(name));

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const alternatives = (words: string[]) =>
  [...words].sort((a, b) => b.length - a.length).map(escape).join("|");

/** Each food word, in singular and plural, with the ingredients or groups it means. */
const FOODS = new Map<string, string[]>();
function addFood(word: string, tags: string[]) {
  const singular = word.replace(/(?<=[^s])s$/, "").replace(/(?<=tomato|potato|mango)e$/, "");
  const plurals = [`${singular}s`, `${singular}es`, singular.replace(/y$/, "ies")];
  for (const form of [word, singular, ...plurals]) if (!FOODS.has(form)) FOODS.set(form, tags);
}
for (const [word, tags] of Object.entries(SYNONYMS)) addFood(word, tags);
for (const [name, groups] of Object.entries(INGREDIENT_GROUPS)) {
  addFood(name, [name]);
  for (const group of groups) addFood(group, [group]);
}
for (const food of [...OTHER_FOODS, ...OTHER_ALLERGENS]) addFood(food, [food]);

const FOOD = alternatives([...FOODS.keys()]);
const CUISINE = alternatives(Object.keys(CUISINE_WORDS));
const foodAtStart = new RegExp(`^(${FOOD})\\b`);
const foodAnywhere = new RegExp(`\\b(${FOOD})\\b`, "g");
const cuisineAtStart = new RegExp(`^(${CUISINE})\\b`);
const cuisineAnywhere = new RegExp(`\\b(${CUISINE})\\b`, "g");
const foodsIn = (text: string) => [...text.matchAll(foodAnywhere)].flatMap(([, word]) => FOODS.get(word)!);

// "nut and dairy free", "tree nut, egg and fish allergy". A comma joins only words nobody lists as a favorite,
// so "love fish, dairy free" keeps fish.
const ALLERGEN = "gluten|wheat|tree nut|peanut|nuts?|dairy|lactose|milk|egg|soy|sesame|shellfish";
const SUFFIX_RULE = new RegExp(
  `\\b(?:no )?((?:(?:${ALLERGEN})(?: free)?(?: ?, ?(?:and |or )?| and | or )|(?:fish|seafood|meat)(?: free)?(?: and | or ))*)` +
    `(${FOOD}) (?:free(?! of\\b| from\\b| range\\b)|allerg(?:y|ies|ic)(?! to\\b)|intoleran(?:t|ce)(?! (?:to|of)\\b))`,
  "g",
);

// Phrases that hold a negative word but rule nothing out.
const NOT_A_RULE = new RegExp(
  "\\b(?:no|not any|without|dont have|do not have|zero) (?:any |dietary |food |particular |special |specific |known |real |other )*" +
    "(?:problems?|issues?|preferences?|restrictions?|allergies|allergy|rush|worries|limits?|requirements?|idea)\\b(?: with)?" +
    "|\\b(?:not|isnt|arent) (?:allergic|intolerant)\\b(?: to\\b)?|\\ballergic to nothing\\b" +
    "|\\b(?:allergies|allergy|restrictions?) (?:none|no|n and a)(?= ?(?:[,.\\n]|$))" +
    "|\\bnot (?:an? )?(?:very |too |that )?(?:picky|fussy)\\b",
  "g",
);

const NEGATIVE = new RegExp(
  "\\b(?:" +
    [
      "not (?:a |an )?(?:big |huge )?(?:fans?|lovers?) of",
      "(?:(?:do|does|ca|wo|should)nt|cannot|(?:do|does|can|will|should) not|never) (?:really )?(?:eat|like|want|love|enjoy|have|do|use|include|add|tolerate|stand|contain)",
      "(?:allerg[a-z]*|intoleran[a-z]*|sensitiv[a-z]*|restrictions?)(?: to)?",
      "(?:sick|tired) of",
      `(?:less|fewer)(?= (?:${FOOD})\\b)`,
      "free (?:of|from)",
      "(?:stay|keep) away from",
      "steer clear of",
      "cut out",
      "leave out",
      "hold the",
      "nothing",
      "(?:avoid|exclud|dislik|hat)(?:e|es|ing|s)?",
      "without|except|excluding|minus|sans|skip|never|zero|non|not|no",
    ].join("|") +
    ")\\b",
);

// "Allergic", "can't have it", "nuts? No": a rule whose food was named earlier, if at all.
const POINTS_BACK = /^(?:to |of )?(?:(?:it|them)\b|(?:those|these|that|this|any|either|both)(?= ?(?:[,\n]|$)))/;
const NEEDS_A_FOOD = /^(?:allerg|intoler|sensitiv|restrict|cant|cannot|no$)/;
const NO_FOOD_FOLLOWS = /^(?:,|$|thanks?\b|thank you\b)/;

/** Rules out every food in the same clause, on either side: "mushrooms make me ill". */
const RESTRICTED =
  /\b(?:allerg[a-z]*|intoleran[a-z]*|anaphyla[a-z]*|sick(?! of)|ill|swell|hives|rash|reactions?|upsets?|kills?|agree with|off limits|banned|forbidden|(?:cant|cannot|shouldnt|not any ?more|no longer)(?= ?$))\b/;
const CLAUSE_BREAK = /[.,\n]|\band (?=(?:i|im|am|we|my|allergic|have|has|loves?|likes?|wants?|more)\b)/;

const DISH =
  "dish|dishes|meals?|dinners?|recipes?|foods?|tacos?|soups?|salads?|curry|curries|stews?|stir fry|stir fries|bowls?|" +
  "sandwich|sandwiches|burgers?|pizzas?|sauces?|sushi|vegetables?";
// A positive word reaches an allergen only through these words, and only if nothing unexpected follows the food.
// So "love fish tacos" is a liking, and "want nuts gone" is not.
const LIKING = new RegExp(
  "\\b(?:lov(?:e|es|ing)|ador(?:e|es)|crav(?:e|es|ing|ings)|enjoys?|prefers?|wants?|likes|favou?rites?|fans? of|fond of|mood for|" +
    "(?:lots|plenty|loads) of|more|extra|please (?:include|add)|(?:i|we) (?:do |can |also |mostly |only )?eat|" +
    "(?:(?<=^|\\. ?)|(?:i|we|they|id|wed|would|also|really|do|and|kids) )like|" +
    `(?<=^|\\. ?|\\b(?:${FOOD}|${CUISINE}|${DISH}|something) )with)\\b`,
  "g",
);
const dishAtStart = new RegExp(`^(?:${DISH})\\b`);
const BEFORE_LIKED = new RegExp(
  `^(?:${CUISINE}|${DISH}|an?|the|some|any|all|lots|plenty|more|extra|of|to|eat|eating|have|cook|cooking|include|see|is|are|` +
    "good|great|fresh|grilled|fried|roasted|baked|creamy|crispy|spicy|quick|easy|simple|healthy|hearty|something|things)\\b",
);
const AFTER_LIKED = /^(?:for|on|at|tonight|please|too|also|a lot|so much|the most|if possible|in \d+|this|every|once|twice)\b/;
/** Before a positive word in the same clause, these take the liking back: "never really love nuts". */
const TAKES_BACK =
  /\b(?:not|no|never|none|nothing|without|used to|if|when|whenever|(?:do|does|did|ca|wo|would|should|could|is|are)nt|cannot)\b|# ?n?or\b/;

const LEADING_WORDS =
  /^(?:(?:(?:food|foods|dishes|meals|recipes|anything|things|stuff) )?(?:with|containing|made with|that (?:has|have|contains?)) |(?:any|the|a|an|all|too|very|much|added|raw|cooked|smoked|fried|fresh|eating|into|keen on|fond of|either|to|both|kinds? of|types? of) )+/;
const TRAILING_WORDS =
  /^(?:products?|please|at all|whatsoever|either|too|thanks?|of any kinds?|in (?:it|them|anything)|ever|tonight|\s)*$/;
/** A list item with one of these is a new request, not more of the list. */
const NEW_REQUEST = new RegExp(
  `\\d|\\b(?:${CUISINE}|${DIET}|veggies|` +
    "loves?|likes?|wants?|prefers?|enjoys?|needs?|gives?|makes?|includes?|including|with|is|are|ok|okay|fine|good|great|lots|" +
    "plenty|more|extra|some|mostly|only|just|something|anything|everything|foods?|dish|dishes|meals?|dinners?|recipes?|" +
    "cuisines?|style|quick|fast|easy|simple|healthy|light|hearty|cozy|comfort|kids?|family|friendly|we|i|im|my|he|she|they|" +
    "you|us|for|have|has|eats?|can|high|low|vegetables?|weeknights?|half|hours?)\\b",
);

/** "eggless", "glutenfree". "Meatless" is a diet. */
const EATEN_WITHOUT = new RegExp(`\\b(?!meatless)(${FOOD})(?:less|free)\\b`, "g");

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]ll\b/g, " will") // Not "ill".
    .replace(/['’]/g, "")
    .replace(/\s*\n\s*\n\s*|[!?]/g, ".")
    .replace(/;|[()]| [-‐‑–—]+ /g, "\n")
    .replace(/[-‐‑–—:"“”*•]/g, " ")
    .replace(/[&/+]/g, " and ")
    .replace(/\b(?:anything|everything|all) (?:but|except)\b/g, "avoid")
    .replace(/\b(?:but|though|although|however|because)\b/g, ".")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ,/g, ",")
    .replace(EATEN_WITHOUT, "$1 free")
    .replace(/\bcant (?:get enough(?: of)?|live without)\b/g, "love")
    .trim();
}

function readTimeLimit(text: string): number | undefined {
  const limits: number[] = [];
  const spoken = text.replace(/\bhalf (?:an )?hour\b/g, "30 minutes").replace(/\b(?:an|one) hour\b/g, "1 hour");
  const pattern =
    /(\b(?:no|not|never|dont have|cant spend) )?(\b(?:at least|more than|over|longer than) )?\b(\d+(?:\.\d+)?) ?(minutes?|mins?|hours?|hrs?)\b/g;
  for (const [, negative, atLeast, amount, unit] of spoken.matchAll(pattern)) {
    if (atLeast && !negative) continue;
    limits.push(Number(amount) * (unit.startsWith("h") ? 60 : 1));
  }
  if (limits.length) return Math.min(...limits);
  return /\b(?:quick|quickly|fast(?! food))\b/.test(text) ? QUICK_MINUTES : undefined;
}

/**
 * Reads the list after a negative word, such as "nuts, fish or dairy", into `exclude`.
 * Returns how much of the text the list used. When in doubt it excludes, because a missed allergy is the worse mistake.
 */
function readExcludedList(text: string, exclude: Set<string>): number {
  const separator = / ?[,\n] ?(?:and |or |nor )?| (?:and|or|nor|plus) |$/g;
  let start = 0;
  let used = 0;
  let joiner = "";
  let onlyCuisines = true;

  for (let first = true; start < text.length; ) {
    separator.lastIndex = start;
    const end = separator.exec(text)!;
    const raw = text.slice(start, end.index);
    const lead = /^\s*/.exec(raw)![0].length;
    const item = raw.slice(lead).replace(LEADING_WORDS, "");
    const itemStart = start + raw.length - item.length;
    const next = end.index + end[0].length;

    if (item) {
      if (NEGATIVE.exec(item)?.index === 0) return used;

      const cuisine = cuisineAtStart.exec(item);
      const food = foodAtStart.exec(item);
      if (cuisine && onlyCuisines) {
        CUISINE_WORDS[cuisine[1]].forEach((name) => exclude.add(name));
        used = itemStart + cuisine[0].length;
      } else if (food) {
        const rest = item.slice(food[0].length).trim();
        const isListItem = TRAILING_WORDS.test(rest);
        const isNewRequest = NEW_REQUEST.test(rest);
        if (!first && !isListItem && (isNewRequest || !/\b(?:or|nor)\b/.test(joiner))) return used;
        FOODS.get(food[1])!.forEach((tag) => exclude.add(tag));
        used = itemStart + food[0].length;
        if (isNewRequest) return used;
        onlyCuisines = false;
      } else {
        if (NEW_REQUEST.test(item)) return used;
        const inside = foodsIn(item);
        if (!first && (inside.length || item.split(" ").length > 2)) return used;
        inside.forEach((tag) => exclude.add(tag));
        used = itemStart + item.length;
        onlyCuisines = false;
      }
      first = false;
    }

    joiner = end[0];
    start = Math.max(next, start + 1);
  }
  return used;
}

/** Reads the foods a positive word governs, such as "fish tacos, shrimp and pasta". */
function readLikedList(text: string): string[] {
  const liked: string[] = [];
  let group: string[] = []; // Joined by "and", "or" or "with", so the words after the last one apply to all.
  let itemHasFood = false;
  let rest = text;

  for (;;) {
    rest = rest.replace(/^ +/, "");
    const food = foodAtStart.exec(rest);
    const joiner = /^(?:and|or|with)\b/.exec(rest);
    const filler = BEFORE_LIKED.exec(rest);
    let used: number;
    if (food) {
      group.push(...FOODS.get(food[1])!);
      itemHasFood = true;
      used = food[0].length;
    } else if (/^[,\n]/.test(rest)) {
      const isHeading = /^ *\n/.test(text);
      const namedFood = liked.length + group.length > 0;
      // The next item belongs to "love shrimp, pasta", but not to "love Italian, nuts" or a new line.
      if (!isHeading && (!namedFood || rest[0] === "\n")) break;
      liked.push(...group);
      group = [];
      itemHasFood = false;
      used = 1;
    } else if (joiner) {
      itemHasFood = false;
      used = joiner[0].length;
    } else if (filler && (!itemHasFood || dishAtStart.test(rest))) {
      used = filler[0].length;
    } else {
      break;
    }
    rest = rest.slice(used);
  }

  const endsCleanly = !itemHasFood || !rest || /^[.#\n]/.test(rest) || AFTER_LIKED.test(rest);
  return endsCleanly ? [...liked, ...group] : liked;
}

export function readPreferences(input: string): Preferences {
  const text = normalize(input);
  const exclude = new Set<string>();
  const like = new Set<string>();
  const addAll = (set: Set<string>, tags: string[]) => tags.forEach((tag) => set.add(tag));

  const dietText = text.replace(NOT_THIS_DIET, " ");
  const diets = DIET_WORDS.filter(([words]) => new RegExp(`\\b(?:${words})\\b`).test(dietText)).map(([, diet]) => diet);
  const unchecked = new Set<string>();
  let rules = dietText;
  for (const [words, label] of UNCHECKED_DIETS) {
    rules = rules.replace(new RegExp(`\\b(?:${words})\\b`, "g"), (match) => {
      unchecked.add(label ?? `low-${/(carb|sodium|salt|fat|calorie|sugar|fodmap|cholesterol)/.exec(match)![0]}`);
      return " ";
    });
  }

  rules = rules.replace(NOT_A_RULE, ".").replace(SUFFIX_RULE, (_match, list: string, last: string) => {
    addAll(exclude, foodsIn(list + last));
    return ".";
  });

  // "I love peanuts but I'm allergic": the rule names no food, so no allergen counts as liked.
  let allergensMayBeLiked = true;
  for (const clause of rules.split(CLAUSE_BREAK)) {
    if (!RESTRICTED.test(clause)) continue;
    const foods = foodsIn(clause);
    addAll(exclude, foods);
    // "Allergic to strawberries" names its food, so the pass below judges those words.
    if (!foods.length && !/allerg|intoleran/.test(clause)) allergensMayBeLiked = false;
  }

  // Whatever is left after the exclusions are cut out is what the person may want. Each cut leaves a mark: "#" for a rule
  // that named a food, "~" for one that did not ("nuts not allowed"), "not" for one whose words are still in the text.
  let wanted = "";
  for (let clause of rules.split(".")) {
    for (let match = NEGATIVE.exec(clause); match; match = NEGATIVE.exec(clause)) {
      const list = clause.slice(match.index + match[0].length);
      const object = list.replace(/^ +/, "");
      if (POINTS_BACK.test(object) || (NEEDS_A_FOOD.test(match[0]) && NO_FOOD_FOLLOWS.test(object))) allergensMayBeLiked = false;
      const used = readExcludedList(list, exclude);
      const [firstItem] = list.slice(0, used).split(/[,\n]/);
      const namesFood = foodsIn(firstItem).length || firstItem.search(cuisineAnywhere) >= 0;
      const marker = !used ? "not" : namesFood ? "#" : "~";
      wanted += clause.slice(0, match.index) + marker;
      clause = list.slice(used);
    }
    wanted += `${clause}.`;
  }

  const likedAllergens = new Set<string>();
  if (allergensMayBeLiked) {
    for (const match of wanted.matchAll(LIKING)) {
      const before = wanted.slice(0, match.index).split(/[.,\n]/).at(-1)!;
      if (!TAKES_BACK.test(before)) addAll(likedAllergens, readLikedList(wanted.slice(match.index + match[0].length)));
    }
  }
  // Any other mention of an allergen rules it out, because a missed allergy is the worse mistake.
  for (const tag of foodsIn(wanted)) (isAllergen(tag) && !likedAllergens.has(tag) ? exclude : like).add(tag);
  for (const [, word] of wanted.matchAll(cuisineAnywhere)) addAll(like, CUISINE_WORDS[word]);

  return { diets, exclude, like, maxMinutes: readTimeLimit(text), unchecked: [...unchecked] };
}

/** Says which rules were read, so a visitor can see a misreading. */
export function describeReading({ diets, exclude, maxMinutes, unchecked }: Preferences): string[] {
  const rules = [
    ...diets,
    ...[...exclude].map((name) => `no ${name}`),
    ...(maxMinutes === undefined ? [] : [`${formatCookTime(maxMinutes)} or less`]),
  ];
  return [
    ...(rules.length ? [`Read as: ${rules.join(", ")}.`] : []),
    ...(unchecked.length ? [`This demo can't check: ${unchecked.join(", ")}.`] : []),
  ];
}
