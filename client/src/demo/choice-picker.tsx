import { useId, type ReactNode } from "react";
import { formatCookTime } from "@shared/schema";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { CUISINES, DIET_LABELS, DIETS, FOOD_LABELS, FOODS, QUICK_MINUTES, type Choices } from "./choices";

const GRID = "grid grid-cols-2 gap-x-4 sm:grid-cols-3";

function Option({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      {children(id)}
      <Label htmlFor={id} className="flex-1 cursor-pointer py-2.5" style={{ color: "var(--text-primary)" }}>
        {label}
      </Label>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-lg font-bold" style={{ color: "var(--text-primary)" }}>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

function Checkboxes<T extends string>({
  title,
  options,
  labelOf,
  chosen,
  onChange,
}: {
  title: string;
  options: T[];
  labelOf: (option: T) => string;
  chosen: T[];
  onChange: (chosen: T[]) => void;
}) {
  return (
    <Group title={title}>
      <div className={GRID}>
        {options.map((option) => (
          <Option key={option} label={labelOf(option)}>
            {(id) => (
              <Checkbox
                id={id}
                checked={chosen.includes(option)}
                onCheckedChange={(checked) =>
                  onChange(options.filter((other) => (other === option ? checked === true : chosen.includes(other))))
                }
              />
            )}
          </Option>
        ))}
      </div>
    </Group>
  );
}

/** The demo's preferences: every option comes from the sample meals, so nothing has to be read or guessed. */
export default function ChoicePicker({
  choices,
  onChange,
}: {
  choices: Choices;
  onChange: (choices: Choices) => void;
}) {
  return (
    <div className="space-y-6">
      <Checkboxes
        title="Diet"
        options={DIETS}
        labelOf={(diet) => DIET_LABELS[diet]}
        chosen={choices.diets}
        onChange={(diets) => onChange({ ...choices, diets })}
      />
      <Checkboxes
        title="Foods to avoid"
        options={FOODS}
        labelOf={(food) => FOOD_LABELS[food]}
        chosen={choices.avoidFoods}
        onChange={(avoidFoods) => onChange({ ...choices, avoidFoods })}
      />
      <Checkboxes
        title="Cuisines you'd like"
        options={CUISINES}
        labelOf={(cuisine) => cuisine}
        chosen={choices.cuisines}
        onChange={(cuisines) => onChange({ ...choices, cuisines })}
      />
      <Group title="Time">
        <RadioGroup
          aria-label="Time"
          className={GRID}
          value={choices.maxMinutes ? "quick" : "any"}
          onValueChange={(time) =>
            onChange({ ...choices, maxMinutes: time === "quick" ? QUICK_MINUTES : undefined })
          }
        >
          <Option label="Any">{(id) => <RadioGroupItem id={id} value="any" />}</Option>
          <Option label={`${formatCookTime(QUICK_MINUTES)} or less`}>
            {(id) => <RadioGroupItem id={id} value="quick" />}
          </Option>
        </RadioGroup>
      </Group>
    </div>
  );
}
