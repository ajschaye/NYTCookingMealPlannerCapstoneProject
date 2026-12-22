import { DIET_EXCLUSIONS, INGREDIENT_GROUPS, sampleMeals, type Diet } from "./meals";

export type Preferences = {
  diets: Diet[];
  /** Ingredients, groups and cuisines the meals must not have. */
  exclude: Set<string>;
  /** Ingredients, groups and cuisines to put first. */
  like: Set<string>;
  maxMinutes?: number;
};

const QUICK_MINUTES = 30;

const DIET_WORDS: [RegExp, Diet][] = [
  [/\b(vegetarians?|veggie|meatless)\b/, "vegetarian"],
  [/\b(vegans?|plant based)\b/, "vegan"],
  [/\bpesc[ae]tarians?\b/, "pescatarian"],
  [/\b(celiac|coeliac)\b/, "gluten-free"],
];

const CUISINE_WORDS: Record<string, string[]> = {
  asian: ["Chinese", "Thai", "Japanese", "Korean", "Vietnamese"],
  mediterranean: ["Greek", "Italian", "Middle Eastern"],
};
for (const { cuisine } of sampleMeals) CUISINE_WORDS[cuisine.toLowerCase()] = [cuisine];

/** Food words that are not already an ingredient or group name. */
const SYNONYMS: Record<string, string[]> = {
  "animal products": DIET_EXCLUSIONS.vegan,
  aubergine: ["eggplant"],
  coriander: ["cilantro"],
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
  seafood: ["fish", "shellfish"],
  spaghetti: ["pasta"],
  spice: ["spicy"],
  "spicy food": ["spicy"],
  tahini: ["sesame"],
  tortilla: ["tortillas"],
  "red pepper": ["bell pepper"],
  "green pepper": ["bell pepper"],
};

/** Foods no sample meal uses. Knowing them keeps a list such as "no celery, nuts or fish" together. */
const OTHER_FOODS = [
  "almond", "anchovy", "artichoke", "asparagus", "beet", "brussels sprout", "cashew", "cauliflower", "celery", "clam",
  "crab", "duck", "ham", "honey", "kale", "lentil", "liver", "lobster", "mango", "mustard", "mussel", "octopus", "oyster",
  "pecan", "pineapple", "pistachio", "potato", "quinoa", "raisin", "sardine", "sausage", "scallop", "squid", "steak",
  "sugar", "tuna", "turkey", "veal", "vinegar", "walnut", "zucchini",
];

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
for (const food of OTHER_FOODS) addFood(food, [food]);

const FOOD = alternatives([...FOODS.keys()]);
const CUISINE = alternatives(Object.keys(CUISINE_WORDS));
const foodAtStart = new RegExp(`^(${FOOD})\\b`);
const foodAnywhere = new RegExp(`\\b(${FOOD})\\b`, "g");
const cuisineAtStart = new RegExp(`^(${CUISINE})\\b`);
const cuisineAnywhere = new RegExp(`\\b(${CUISINE})\\b`, "g");

// "nut and dairy free", "tree nut, egg and fish allergy". A comma joins only words nobody lists as a favorite,
// so "love fish, dairy free" keeps fish.
const ALLERGEN = "gluten|wheat|tree nut|peanut|nuts?|dairy|lactose|milk|egg|soy|sesame|shellfish";
const SUFFIX_RULE = new RegExp(
  `\\b((?:(?:${ALLERGEN})(?: free)?(?: ?, ?(?:and |or )?| and | or )|(?:fish|seafood|meat)(?: free)?(?: and | or ))*)` +
    `(${FOOD}) (?:free(?! of\\b| from\\b| range\\b)|allerg(?:y|ies|ic)(?! to\\b)|intoleran(?:t|ce)(?! (?:to|of)\\b))`,
  "g",
);

// Phrases that hold a negative word but rule nothing out.
const NOT_A_RULE = new RegExp(
  "\\b(?:no|not any|without|dont have|do not have|zero) (?:any |dietary |food |particular |special |specific |known |real |other )*" +
    "(?:problems?|issues?|preferences?|restrictions?|allergies|allergy|rush|worries|limits?|requirements?|idea)\\b(?: with)?" +
    "|\\b(?:not|isnt|arent) (?:allergic|intolerant) to\\b",
  "g",
);

const NEGATIVE = new RegExp(
  "\\b(?:" +
    [
      "not (?:a |an )?(?:big |huge )?(?:fans?|lovers?) of",
      "(?:dont|doesnt|do not|does not|cant|cannot|can not|wont|will not|never) (?:really )?(?:eat|like|want|love|enjoy|have|do|use|include|add|tolerate|stand)",
      "(?:allerg(?:ic|y|ies)|intolerant|intolerance|sensitive) to",
      "allergies",
      "free (?:of|from)",
      "(?:stay|keep) away from",
      "steer clear of",
      "cut out",
      "leave out",
      "(?:hold|skip) the",
      "nothing",
      "(?:avoid|exclud|dislik|hat)(?:e|es|ing|s)?",
      "without|except|excluding|minus|sans|skip|never|non|not|no",
    ].join("|") +
    ")\\b",
);

const LEADING_WORDS =
  /^(?:(?:(?:food|foods|dishes|meals|recipes|anything|things|stuff) )?(?:with|containing|made with|that (?:has|have|contains?)) |(?:any|the|a|an|all|too|very|much|added|raw|cooked|smoked|fried|fresh|eating|into|keen on|fond of|either|to|both|kinds? of|types? of) )+/;
const TRAILING_WORDS =
  /^(?:products?|please|at all|whatsoever|either|too|thanks?|of any kinds?|in (?:it|them|anything)|allerg(?:y|ies)|ever|tonight|\s)*$/;
/** A list item with one of these is a new request, not more of the list. */
const NEW_REQUEST = new RegExp(
  `\\d|\\b(?:${CUISINE}|vegetarians?|veggies?|vegans?|plant based|pescatarians?|` +
    "loves?|likes?|wants?|prefers?|enjoys?|needs?|gives?|makes?|includes?|including|with|is|are|ok|okay|fine|good|great|lots|" +
    "plenty|more|extra|some|mostly|only|just|something|anything|everything|foods?|dish|dishes|meals?|dinners?|recipes?|" +
    "cuisines?|style|quick|fast|easy|simple|healthy|light|hearty|cozy|comfort|kids?|family|friendly|we|i|im|my|he|she|they|" +
    "you|us|for|have|has|eats?|can|high|low|vegetables?|weeknights?|half|hours?)\\b",
);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[-‐‑–—:"“”()*•]/g, " ")
    .replace(/[&/+]/g, " and ")
    .replace(/[;\n]/g, ",")
    .replace(/\b(?:anything|everything|all) (?:but|except)\b/g, "avoid")
    .replace(/\b(?:but|though|although|however|because)\b/g, ".")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ,/g, ",")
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
  const separator = / ?, ?(?:and |or |nor )?| (?:and|or|nor|plus) |$/g;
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
      } else if (first && DIET_WORDS.some(([word]) => item.search(word) === 0)) {
        return itemStart + item.length; // "not vegetarian"
      } else {
        if (NEW_REQUEST.test(item)) return used;
        const inside = [...item.matchAll(foodAnywhere)];
        if (!first && (inside.length || item.split(" ").length > 2)) return used;
        inside.forEach(([, word]) => FOODS.get(word)!.forEach((tag) => exclude.add(tag)));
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

export function readPreferences(input: string): Preferences {
  const text = normalize(input);
  const exclude = new Set<string>();
  const like = new Set<string>();

  const withoutSuffixRules = text.replace(NOT_A_RULE, ".").replace(SUFFIX_RULE, (_match, list: string, last: string) => {
    for (const [, word] of `${list}${last}`.matchAll(foodAnywhere)) {
      FOODS.get(word)!.forEach((tag) => exclude.add(tag));
    }
    return ".";
  });

  // Whatever is left after the exclusions are cut out is what the person does want.
  let wanted = "";
  for (let clause of withoutSuffixRules.split(/[.!?]/)) {
    for (let match = NEGATIVE.exec(clause); match; match = NEGATIVE.exec(clause)) {
      const listStart = match.index + match[0].length;
      wanted += `${clause.slice(0, match.index)}.`;
      clause = clause.slice(listStart + readExcludedList(clause.slice(listStart), exclude));
    }
    wanted += `${clause}.`;
  }

  const diets = DIET_WORDS.filter(([word]) => word.test(wanted)).map(([, diet]) => diet);
  for (const [, word] of wanted.matchAll(foodAnywhere)) FOODS.get(word)!.forEach((tag) => like.add(tag));
  for (const [, word] of wanted.matchAll(cuisineAnywhere)) CUISINE_WORDS[word].forEach((name) => like.add(name));

  return { diets, exclude, like, maxMinutes: readTimeLimit(text) };
}
