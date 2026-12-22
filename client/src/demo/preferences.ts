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
  /** Whether a restriction names something the demo does not know. */
  unread: boolean;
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
  buttermilk: ["dairy"],
  casein: ["dairy"],
  coriander: ["cilantro"],
  crustacean: ["shellfish"],
  "coconut milk": ["coconut"],
  chili: ["chile"],
  chilli: ["chile"],
  feta: ["cheese"],
  groundnut: ["peanuts"],
  lactose: ["dairy"],
  mayo: ["mayonnaise"],
  milk: ["dairy"],
  mozzarella: ["cheese"],
  paneer: ["cheese"],
  parmesan: ["cheese"],
  "peanut butter": ["peanuts"],
  pepper: ["bell pepper"],
  pinenut: ["pine nuts"],
  prawn: ["shrimp"],
  scallion: ["onion"],
  seafood: ["fish", "shellfish"],
  "shell fish": ["shellfish"],
  "soy bean": ["soy"],
  soya: ["soy"],
  soybean: ["soy"],
  spaghetti: ["pasta"],
  spice: ["spicy"],
  "spicy food": ["spicy"],
  tahini: ["sesame"],
  tortilla: ["tortillas"],
  treenut: ["tree nuts"],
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

const NUT = "(?:(?:(?:tree|pine|brazil) ?|ground)?nut|peanut|almond|cashew|hazelnut|macadamia|pecan|pistachio|walnut)s?";
/** Foods left out when merely named. People name other foods, such as pasta and cheese, because they want them. */
const ALLERGEN = `(?:${NUT}|dairy|lactose|eggs?|gluten|wheat|soya?|soy ?beans?|sesame|shell ?fish)`;
const hasFood = new RegExp(`\\b(?:${FOOD})\\b`);
const isNut = new RegExp(`^${NUT}$`);
const isAllergen = new RegExp(`^${ALLERGEN}$`);
/** Keeps "nut, egg and dairy free" in one segment. */
const ALLERGEN_LIST = new RegExp(`\\b(${ALLERGEN}), ?(?:and |or )?(?=${ALLERGEN}\\b)`, "g");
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
  "\\b(?:(?:all?erg|intoleran|sensitiv|anaphyla|restrict|avoid)[a-z]*|cant|cannot|can not|shouldnt|should not|ill|sick(?! of)|" +
    "unwell|hives|rash|reactions?|upsets?|problems?|issues?|trouble|off limits|not allowed|banned|forbidden|gone|removed|excluded|react|reacts|kills?|" +
    "(?:left|taken|kept|cut) out)\\b",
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
  "(?:do|does|did|is|are|wo|would)nt|exclude|omit|remove|leave off|avoid(?:ing)?|cant|cannot|allergic|away from|clear of|cut out|leave out|hold the|free of|free from|" +
  "(?:sick|tired) of|used to|instead of|rather than";
const POSITIVE =
  "lov(?:e|es|ing)|ador(?:e|es)|crav(?:e|es|ing)|enjoys?|prefers?|wants?|likes|favou?rites?|fans? of|fond of|mood for|more|extra|" +
  "(?:lots|plenty) of|(?<=^|\\b(?:i|we|they|kids|would|id|also|really) )like"; // Not "nuts like cashews".
/** The last group is any other word. */
const WORDS = new RegExp(`\\b(?:(${NEGATIVE})|(${POSITIVE})|(${FOOD})|(${CUISINE}))\\b|(\\S+)`, "g");
const hasPositive = new RegExp(`\\b(?:${POSITIVE})\\b`);

const SEGMENT_END = new RegExp(
  `[,.]|\\band (?=(?:i|im|am|we|my|have|has|quick|easy|simple|some|something|${NEGATIVE}|${POSITIVE}|sensitive|intolerant)\\b)`,
);
/** A segment that only carries on the list before it: ", fresh fish or dairy products". */
const LIST_ITEM = `(?:(?:any|the|all|raw|cooked|smoked|fried|fresh) )*(?:${FOOD}|${CUISINE})(?: products?)?`;
const MORE_OF_THE_LIST = new RegExp(`^(?:(?:and|or|nor) )?${LIST_ITEM}(?: (?:and|or|nor) ${LIST_ITEM})*(?: please)?$`);
/** A segment without food that starts a new request, so the list before it is over. */
const NEW_REQUEST_WORDS =
  `${DIET}|quick(?:ly)?|fast|easy|simple|healthy|hearty|light|cozy|comfort|cheap|friendly|tasty|delicious|hours?|time|meals?|dinners?|recipes?`;
const NEW_REQUEST = new RegExp(`\\d|\\b(?:${NEW_REQUEST_WORDS})\\b`);

/** Words that name nothing to leave out. Any other word in a restriction is one the demo could not read. */
const PLAIN_WORDS = [
  "a about actually agree all allowed also am an and any anything are as at be because bit both can careful",
  "completely complicated contain containing contains cook cooking cut daughter day deadly diet dietary digest do",
  "does due eat eating eats either else especially even ever every family fancy feel food foods for from fuss get",
  "gets getting give gives go good got had half handle has have having he heard her high his hrs husband i id if",
  "ill im in ingredient ingredients into is it its ive just keep kept kid kids kind last least leave left life like",
  "limits longer made make makes many max maximum me min mins minute minutes more most much my need night nights of",
  "off on one only or our out over own particularly partner person please product products protein really say",
  "serious severe severely she should so some something son special spend stand strict strictly such suffer sure",
  "take taken takes than thank thanks that the their them then there these they thing things this those threatening",
  "to tolerate too touch trace traces try type under us use very want was we week weeknight weeknights weeks well",
  "were when which who wife will wish with would yes you your",
].join(" ").replaceAll(" ", "|");
const PLAIN = new RegExp(`^(?:${PLAIN_WORDS}|${NEW_REQUEST_WORDS})$`);
const isUnknown = (word: string) => /\p{L}/u.test(word) && !PLAIN.test(word) && !RESTRICTION.test(word);
/** Words that say how a food is made. Alone, as in "no fried food", the demo cannot read them. */
const MADE = /^(?:raw|cooked|smoked|fried|fresh|grilled|baked|roasted|crispy|dish|dishes|sauces?|soups?|salads?|curry|curries|tacos?)$/;

/** "Dairy free" and "fish, nut and dairy free" rule out those foods only, so each becomes a sentence of its own. */
/** A food, or a word the demo does not know. The two must not overlap, or long lists take forever to match. */
const ITEM = `(?:${FOOD}|(?!(?:${FOOD}|${PLAIN_WORDS}|${NEW_REQUEST_WORDS}|${NEGATIVE}|${POSITIVE}|${CUISINE})\\b)[^\\s,.]+)`;
const FREE_OF = new RegExp(
  `(?<![^\\s,.])((?:(?:${ITEM}, ?)*${ITEM},? (?:and|or) )*${ITEM}) free\\b(?! (?:of|from|to|range)\\b)`,
  "g",
);
const ITEM_FIRST = new RegExp(`^(?:(?:and|or|the|any) )*${ITEM}(?![^\\s,.])`);
/** Keeps "pork, venison or salmon" in one segment, so one "no" or "gone" covers it all. */
const LIST = new RegExp(`(?<![^\\s,.])${ITEM}(?:, ?${ITEM})*,? (?:and|or|nor) ${ITEM}(?![^\\s,.])`, "g");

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
    .replace(/\b(?:leave|keep|take) ([^.]+?) out\b/g, "no $1")
    .replace(/ ,/g, ",")
    .replace(EATEN_WITHOUT, "$1 free")
    .replace(/\b(?:cant (?:get enough(?: of)?|live without|wait for)|dont mind)\b/g, "love")
    .trim();
}

function readTimeLimit(text: string): number | undefined {
  const limits: number[] = [];
  const spoken = text
    .replace(/\bhalf (?:an )?hour\b/g, "30 minutes")
    .replace(/\b(?:an|one) hour\b/g, "1 hour")
    .replace(
      /\b(\d+) ?(?:hours?|hrs?),? (?:and )?(\d+) ?(?:minutes?|mins?)\b/g,
      (_, hours, minutes) => `${Number(hours) * 60 + Number(minutes)} minutes`,
    );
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

  rules = rules
    .replace(NOT_A_RULE, ".")
    .replace(ALLERGEN_LIST, "$1 and ")
    .replace(FREE_OF, ". no $1.")
    .replace(LIST, (list) => list.replace(/, ?/g, " and "));
  const restricted = RESTRICTION.test(rules);
  const segments = rules.split(".").flatMap((sentence) => ["", ...sentence.split(SEGMENT_END)]).map((part) => part.trim());
  // "I love peanuts but I'm allergic": no food can be told to be safe, so none counts as liked.
  const likesCount = !segments.some((segment) => POINTS_BACK.test(segment) && !hasFood.test(segment));

  let mood: "no" | "yes" | undefined;
  let foodSinceNo = false;
  let lastOut = false;
  let unread = false;
  let wished = false; // The segment before asked for something, or only named it.
  for (const segment of segments) {
    const isList = MORE_OF_THE_LIST.test(segment);
    const newRequest = NEW_REQUEST.test(segment) || hasPositive.test(segment);
    const startsOver = !hasFood.test(segment) && NEW_REQUEST.test(segment);
    const afterNo = mood === "no" && !newRequest;
    // "No pork, wild boar or salmon": the "or" carries the "no" on past a word the demo does not know.
    const carriesOn = isList || (afterNo && /\b(?:and|or|nor)\b/.test(segment));
    if (!segment || startsOver || (!carriesOn && hasFood.test(segment))) mood = undefined;
    const allOut = RESTRICTION.test(segment) || ENDS_IN_NO.test(segment);
    let unknown = false;
    // "Milk, nuts are not for me" may rule out the milk too. It is read as a wish, so say that part may be missed.
    if (wished && allOut && ITEM_FIRST.test(segment) && RESTRICTION.exec(segment)?.index !== 0) unread = true;
    wished &&= isList; // "Milk, eggs, nuts are not for me".

    for (const { 0: word, 1: no, 2: yes, 3: food, 4: cuisine, index } of segment.matchAll(WORDS)) {
      const joined = /\b(?:and|or|nor) (?:any )?$/.test(segment.slice(0, index));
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
        lastOut = out;
        wished ||= !out;
      } else if (cuisine) {
        // "No nuts, Italian" wants Italian. "No Thai, Indian" and "no fish or Thai" want neither.
        lastOut = mood === "no" && (!foodSinceNo || (joined && lastOut));
        addAll(lastOut ? exclude : like, CUISINE_WORDS[cuisine]);
      } else if (isUnknown(word) && !(MADE.test(word) && hasFood.test(segment))) {
        const inRule = allOut || afterNo || mood === "no" || (restricted && !(mood === "yes" && likesCount));
        if (inRule) unknown = lastOut = true;
        else wished = true;
      }
    }
    if (NEW_REQUEST.test(segment)) wished = false; // "Quick pasta, nuts are not for me".
    if (unknown) unread = foodSinceNo = true;
    if (startsOver) mood = undefined; // "No more than 30 minutes, pasta".
  }

  const maxMinutes = readTimeLimit(text);
  // "I have allergies" names nothing at all.
  if (restricted && !exclude.size && !diets.length && !unchecked.size && !/\d/.test(text)) unread = true;
  return { diets, exclude, like, maxMinutes, unchecked: [...unchecked], unread };
}

/** Says which rules were read, so a visitor can see a misreading. */
export function describeReading({ diets, exclude, maxMinutes, unchecked, unread }: Preferences): string[] {
  const rules = [
    ...diets,
    ...[...exclude].map((name) => `no ${name}`),
    ...(maxMinutes === undefined ? [] : [`${formatCookTime(maxMinutes)} or less`]),
  ];
  return [
    ...(rules.length ? [`Read as: ${rules.join(", ")}.`] : []),
    ...(unchecked.length ? [`This demo can't check: ${unchecked.join(", ")}.`] : []),
    ...(unread ? ["This demo didn't recognize part of your allergy or restriction."] : []),
  ];
}
