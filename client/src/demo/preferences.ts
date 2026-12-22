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
  "almond", "anchovy", "artichoke", "asparagus", "beet", "brazil nut", "brussels sprout", "cashew", "cauliflower", "celery",
  "clam", "crab", "duck", "ham", "hazelnut", "honey", "kale", "lentil", "liver", "lobster", "macadamia", "mango", "mussel",
  "mustard", "octopus", "oyster", "pecan", "pineapple", "pistachio", "potato", "quinoa", "raisin", "sardine", "sausage",
  "scallop", "squid", "steak", "sugar", "tuna", "turkey", "veal", "vinegar", "walnut", "zucchini",
];

/** The words are plain letters and spaces, so they need no escaping. */
const alternatives = (words: string[]) => [...words].sort((a, b) => b.length - a.length).join("|");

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

const NUT = "(?:(?:tree |pine |brazil )?nut|peanut|almond|cashew|hazelnut|macadamia|pecan|pistachio|walnut)s?";
/** Foods left out when merely named. People name other foods, such as pasta and cheese, because they want them. */
const ALLERGEN = `(?:${NUT}|dairy|lactose|eggs?|gluten|wheat|soya?|sesame|shellfish)`;
const hasFood = new RegExp(`\\b(?:${FOOD})\\b`);
const isNut = new RegExp(`^${NUT}$`);
const isAllergen = new RegExp(`^${ALLERGEN}$`);
/** Keeps "nut, egg and dairy free" in one segment. */
const ALLERGEN_LIST = new RegExp(`\\b(${ALLERGEN}), ?(?:and |or )?(?=${ALLERGEN}\\b)`, "g");
/** "Dairy free" and "fish, nut and dairy free" rule out those foods only, so each becomes a sentence of its own. */
const FREE_OF = new RegExp(`\\b((?:(?:(?:${FOOD}), ?)*(?:${FOOD}),? (?:and|or) )*(?:${FOOD})) free\\b(?! (?:of|from)\\b)`, "g");

// Phrases that hold a negative word but rule nothing out.
const NOT_A_RULE = new RegExp(
  "\\b(?:no|not any|without|dont have|do not have|zero) (?:any |dietary |food |particular |special |specific |known |real |other )*" +
    "(?:problems?|issues?|preferences?|restrictions?|allergies|allergy|rush|worries|limits?|requirements?|idea)\\b(?: with)?" +
    "|\\b(?:not|isnt|arent) (?:allergic|intolerant)\\b(?: to\\b)?|\\ballergic to nothing\\b" +
    "|\\b(?:allergies|allergy|restrictions?) (?:none|no|n and a)(?= ?(?:[,.]|$))" +
    "|\\bnot (?:an? )?(?:very |too |that )?(?:picky|fussy)\\b",
  "g",
);

/** Rules out every food in its segment, on either side. Anywhere in the text, it makes other foods need a positive word. */
const RESTRICTION = new RegExp(
  "\\b(?:(?:allerg|intoleran|sensitiv|anaphyla|restrict|avoid)[a-z]*|cant|cannot|can not|shouldnt|should not|ill|sick(?! of)|" +
    "unwell|hives|rash|reactions?|upsets?|problems?|issues?|trouble|off limits|not allowed|banned|forbidden|gone|removed)\\b",
);
/** "I'm allergic", "can't eat it": a restriction on foods named earlier. */
const POINTS_BACK = new RegExp(
  `${RESTRICTION.source}(?: to)?(?: (?:eat|have|do|tolerate|stand|handle|digest))?(?: (?:it|them|those|that|either|both))?$`,
);

/** "Fish? No thanks", "fish is not for me". Not "pasta without capers". */
const ENDS_IN_NO = new RegExp(
  `\\b(?:(?:no|nope|none)(?: thanks| thank you| please| go)?$|(?:not|never|(?:do|does|is|are|wo)nt)\\b(?!.*\\b(?:${FOOD}|${CUISINE})\\b))`,
);
/** What may follow an allergen that is liked: "love egg dishes", but not "want eggs taken out". */
const AFTER_LIKED = new RegExp(
  `\\b(?:${FOOD}|${CUISINE}|and|or|with|please|too|dish|dishes|meals?|dinners?|recipes?|foods?|salads?|soups?|sauces?|curry|curries|tacos?)\\b`,
  "g",
);

const NEGATIVE =
  "no|not|non|nor|never|nothing|none|zero|without|except|excluding|minus|sans|skip|less|fewer|hat(?:e|es|ing)|dislik(?:e|es|ing)|" +
  "(?:do|does|did|is|are|wo|would)nt|avoid(?:ing)?|cant|cannot|allergic|away from|clear of|cut out|leave out|hold the|free of|free from|" +
  "(?:sick|tired) of|used to|instead of|rather than";
const POSITIVE =
  "lov(?:e|es|ing)|ador(?:e|es)|crav(?:e|es|ing)|enjoys?|prefers?|wants?|likes|favou?rites?|fans? of|fond of|mood for|more|extra|" +
  "(?:lots|plenty) of|(?<=^|\\b(?:i|we|they|kids|would|id|also|really) )like"; // Not "nuts like cashews".
const WORDS = new RegExp(`\\b(?:(${NEGATIVE})|(${POSITIVE})|(${FOOD})|(${CUISINE}))\\b`, "g");

const SEGMENT_END = new RegExp(
  `[,.]|\\band (?=(?:i|im|am|we|my|have|has|quick|easy|simple|some|something|${NEGATIVE}|${POSITIVE}|sensitive|intolerant)\\b)`,
);
/** A segment that only carries on the list before it: ", fresh fish or dairy products". */
const LIST_ITEM = `(?:(?:any|the|all|raw|cooked|smoked|fried|fresh) )*(?:${FOOD}|${CUISINE})(?: products?)?`;
const MORE_OF_THE_LIST = new RegExp(`^(?:(?:and|or|nor) )?${LIST_ITEM}(?: (?:and|or|nor) ${LIST_ITEM})*(?: please)?$`);
/** A segment without food that starts a new request, so the list before it is over. */
const NEW_REQUEST = new RegExp(`\\d|\\b(?:${DIET}|quick|fast|easy|simple|healthy|hours?|time|meals?|dinners?|recipes?)\\b`);

/** "eggless", "glutenfree". "Meatless" is a diet. */
const EATEN_WITHOUT = new RegExp(`\\b(?!meatless)(${FOOD})(?:less|free)\\b`, "g");

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]ll\b/g, " will") // Not "ill".
    .replace(/['’]/g, "")
    .replace(/!|\s*\n\s*\n\s*/g, ".")
    .replace(/:\s*/g, " ")
    .replace(/[;\n()]/g, ",")
    .replace(/[-‐‑–—"“”*•?]/g, " ")
    .replace(/[&/+]/g, " and ")
    .replace(/\b(?:anything|everything|all) (?:but|except)\b/g, "no")
    .replace(/\b(?:but|though|although|however|because)\b/g, ".")
    .replace(/\s+/g, " ")
    .replace(/ ,/g, ",")
    .replace(EATEN_WITHOUT, "$1 free")
    .replace(/\b(?:cant (?:get enough(?: of)?|live without)|dont mind)\b/g, "love")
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

  rules = rules.replace(NOT_A_RULE, ".").replace(ALLERGEN_LIST, "$1 and ").replace(FREE_OF, ". no $1.");
  const restricted = RESTRICTION.test(rules);
  const segments = rules.split(".").flatMap((sentence) => ["", ...sentence.split(SEGMENT_END)]).map((part) => part.trim());
  // "I love peanuts but I'm allergic": no food can be told to be safe, so none counts as liked.
  const likesCount = !segments.some((segment) => POINTS_BACK.test(segment) && !hasFood.test(segment));

  let mood: "no" | "yes" | undefined;
  let foodSinceNo = false;
  for (const segment of segments) {
    const isList = MORE_OF_THE_LIST.test(segment);
    const startsOver = !hasFood.test(segment) && NEW_REQUEST.test(segment);
    if (!segment || startsOver || (!isList && hasFood.test(segment))) mood = undefined;
    const allOut = RESTRICTION.test(segment) || ENDS_IN_NO.test(segment);

    for (const { 0: word, 1: no, 2: yes, 3: food, 4: cuisine, index } of segment.matchAll(WORDS)) {
      if (no) {
        mood = "no";
        foodSinceNo = false;
      } else if (yes) {
        if (mood !== "no" || foodSinceNo) mood = "yes"; // "Don't particularly love nuts" stays a no.
      } else if (food) {
        const allergen = isAllergen.test(food);
        const clear = !allergen || (!isList && !segment.slice(index + word.length).replace(AFTER_LIKED, "").trim());
        const wanted = mood === "yes" && likesCount && clear;
        const out = allOut || mood === "no" || (!wanted && (restricted || allergen));
        // Someone allergic to walnuts should not get pine nuts.
        addAll(out ? exclude : like, out && isNut.test(food) ? ["nuts"] : FOODS.get(food)!);
        foodSinceNo = true;
      } else {
        // "No nuts, Italian" wants Italian, and "no Thai, Indian" wants neither.
        addAll(mood === "no" && !foodSinceNo ? exclude : like, CUISINE_WORDS[cuisine]);
      }
    }
    if (startsOver) mood = undefined; // "No more than 30 minutes, pasta".
  }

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
