"use client";

import { Lock } from "lucide-react";
import {
  CATEGORIES,
  REGISTRATION_LABEL,
  STATES_BY_ZONE,
  TYPES_BY_CATEGORY,
  ZONES,
  checkLicenceType,
  hasScreens,
  type Category,
  type LicenceType,
} from "@/convex/lib/domain";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Combobox } from "@/components/ldd/combobox";
import { cn } from "@/lib/utils";

const STATE_GROUPS = ZONES.map((z) => ({ heading: z, options: STATES_BY_ZONE[z] }));

/** Who holds the licence, what kind it is, and where. */
export type RegistrationForm = {
  holder: string;
  category: Category | null;
  licenceType: LicenceType | null;
  state: string;
};

export const EMPTY_REGISTRATION: RegistrationForm = { holder: "", category: null, licenceType: null, state: "" };

export function registrationFromLicence(l: {
  holder: string;
  category: Category;
  licenceType?: LicenceType;
  state: string;
}): RegistrationForm {
  return { holder: l.holder, category: l.category, licenceType: l.licenceType ?? null, state: l.state };
}

export type RegistrationErrors = Partial<Record<keyof RegistrationForm, string>>;

/** `hasDeclaredScreens`: screens are on record, so the category must be one with screens. */
export function registrationErrors(r: RegistrationForm, hasDeclaredScreens = false): RegistrationErrors {
  const e: RegistrationErrors = {};
  if (r.holder.trim().length < 3) e.holder = "Enter the licence holder's name.";
  if (!r.category) e.category = "Choose a category.";
  else if (hasDeclaredScreens && !hasScreens(r.category))
    e.category = `Screens are on record, so this cannot be a ${r.category.toLowerCase()} licence.`;
  if (r.category) {
    const typeError = checkLicenceType(r.category, r.licenceType ?? undefined);
    if (typeError) e.licenceType = typeError;
  }
  if (!r.state) e.state = "Choose the state.";
  return e;
}

export function RegistrationFields({
  value,
  onChange,
  errors,
  showErrors,
  lockClassification = false,
  classificationNote,
}: {
  value: RegistrationForm;
  onChange: (v: RegistrationForm) => void;
  errors: RegistrationErrors;
  showErrors: boolean;
  /** Category and type are read-only (the user is not an administrator). */
  lockClassification?: boolean;
  /** Shown under the category and type, e.g. that the licence number keeps its code. */
  classificationNote?: React.ReactNode;
}) {
  const types = value.category ? TYPES_BY_CATEGORY[value.category] : [];
  const invalid = (k: keyof RegistrationForm) => (showErrors && !!errors[k]) || undefined;
  const err = (k: keyof RegistrationForm) =>
    showErrors && errors[k] ? (
      <p className="text-[13px] font-semibold text-band-due30-fg" role="alert">
        {errors[k]}
      </p>
    ) : null;

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="holder">{REGISTRATION_LABEL.holder}</Label>
        <Input
          id="holder"
          value={value.holder}
          onChange={(e) => onChange({ ...value, holder: e.target.value })}
          placeholder="Registered business name"
          aria-invalid={invalid("holder")}
          autoComplete="organization"
        />
        {err("holder")}
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="category">
            {REGISTRATION_LABEL.category}
            {lockClassification && <Lock className="size-3.5 text-muted-foreground" aria-label="Locked" />}
          </Label>
          <Select
            value={value.category}
            onValueChange={(v) => onChange({ ...value, category: v as Category, licenceType: null })}
            disabled={lockClassification}
          >
            <SelectTrigger id="category" className="w-full" aria-invalid={invalid("category")}>
              <SelectValue placeholder="Choose a category" />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((c) => (
                <SelectItem key={c} value={c} className="min-h-11 md:min-h-8">
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {err("category")}
        </div>
        {types.length > 0 && (
          <div className="space-y-2">
            <Label htmlFor="licence-type">
              {REGISTRATION_LABEL.licenceType}
              {lockClassification && <Lock className="size-3.5 text-muted-foreground" aria-label="Locked" />}
            </Label>
            <Select
              value={value.licenceType}
              onValueChange={(v) => onChange({ ...value, licenceType: v as LicenceType })}
              disabled={lockClassification}
            >
              <SelectTrigger id="licence-type" className="w-full" aria-invalid={invalid("licenceType")}>
                <SelectValue placeholder="Choose a type" />
              </SelectTrigger>
              <SelectContent>
                {types.map((t) => (
                  <SelectItem key={t} value={t} className="min-h-11 md:min-h-8">
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {err("licenceType")}
          </div>
        )}
        {classificationNote && (
          <p className="text-[13px] text-muted-foreground md:col-span-2">{classificationNote}</p>
        )}
        <div className={cn("space-y-2", (types.length > 0 || classificationNote) && "md:col-span-2")}>
          <Label htmlFor="state">{REGISTRATION_LABEL.state}</Label>
          <Combobox
            id="state"
            value={value.state}
            onChange={(state) => onChange({ ...value, state })}
            groups={STATE_GROUPS}
            placeholder="Choose a state"
            searchPlaceholder="Search states"
            emptyText="No state matches."
            label="State"
            invalid={showErrors && !!errors.state}
          />
          {err("state")}
        </div>
      </div>
    </>
  );
}
