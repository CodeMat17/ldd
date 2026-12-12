"use client";

import { Lock } from "lucide-react";
import { PARTICULAR_LABEL, hasScreens, type Category, type ParticularKey } from "@/convex/lib/domain";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Form state for a business's particulars. Numbers are kept as text while typing. */
export type ParticularsForm = Record<ParticularKey, string>;

export const EMPTY_PARTICULARS: ParticularsForm = {
  address: "",
  contactPerson: "",
  contactRole: "",
  phone: "",
  email: "",
  chain: "",
  originalScreens: "",
  originalScreenDetails: "",
  originalSeats: "",
  remarks: "",
};

const NUMBER_KEYS = ["originalScreens", "originalSeats"] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function particularsFromLicence(l: Partial<Record<ParticularKey, string | number>>): ParticularsForm {
  const out = { ...EMPTY_PARTICULARS };
  for (const k of Object.keys(out) as ParticularKey[]) out[k] = l[k] === undefined ? "" : String(l[k]);
  return out;
}

export type ParticularsErrors = Partial<Record<ParticularKey, string>>;

export const isWholeNumber = (s: string) => /^\d+$/.test(s.trim());

/** `mustKeep`: particulars already recorded that may be corrected but not removed. */
export function particularsErrors(p: ParticularsForm, mustKeep: readonly ParticularKey[] = []): ParticularsErrors {
  const e: ParticularsErrors = {};
  for (const k of mustKeep) if (!p[k].trim()) e[k] = "Already recorded: it can be corrected but not removed.";
  if (p.address.trim().length < 5) e.address = "Enter the address.";
  if (p.email.trim() && !EMAIL_RE.test(p.email.trim())) e.email = "Enter a valid email address.";
  for (const k of NUMBER_KEYS) {
    if (p[k].trim() && !isWholeNumber(p[k])) e[k] = "Enter a whole number.";
  }
  return e;
}

/** Arguments for the submit and update mutations. Blank fields become undefined (cleared). */
export function particularsArgs(p: ParticularsForm) {
  const text = (s: string) => s.trim() || undefined;
  const num = (s: string) => (s.trim() ? Number(s.trim()) : undefined);
  return {
    address: p.address.trim(),
    contactPerson: text(p.contactPerson),
    contactRole: text(p.contactRole),
    phone: text(p.phone),
    email: text(p.email),
    chain: text(p.chain),
    originalScreens: num(p.originalScreens),
    originalScreenDetails: text(p.originalScreenDetails),
    originalSeats: num(p.originalSeats),
    remarks: text(p.remarks),
  };
}

export function Optional() {
  return <span className="font-semibold text-muted-foreground">(optional)</span>;
}

export function ParticularsFields({
  value,
  onChange,
  category,
  errors,
  showErrors,
  lockDeclaration = false,
  hasChanges = false,
}: {
  value: ParticularsForm;
  onChange: (v: ParticularsForm) => void;
  /** Screen fields show only for categories that have screens. Null shows none yet. */
  category: Category | null;
  errors: ParticularsErrors;
  showErrors: boolean;
  /** The screen declaration is read-only (already recorded, and the user is not an administrator). */
  lockDeclaration?: boolean;
  /** A change of screens has been recorded, so the declaration is labelled as the initial state. */
  hasChanges?: boolean;
}) {
  const set = (k: ParticularKey) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange({ ...value, [k]: e.target.value });
  const invalid = (k: ParticularKey) => (showErrors && !!errors[k]) || undefined;
  const err = (k: ParticularKey) =>
    showErrors && errors[k] ? (
      <p className="text-[13px] font-semibold text-band-due30-fg" role="alert">
        {errors[k]}
      </p>
    ) : null;
  const screens = category !== null && hasScreens(category);
  const initial = hasChanges ? "Initial " : "";

  const numberInput = (k: (typeof NUMBER_KEYS)[number]) => (
    <Input
      id={k}
      type="text"
      inputMode="numeric"
      value={value[k]}
      onChange={set(k)}
      aria-invalid={invalid(k)}
      disabled={lockDeclaration}
    />
  );

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="address">{PARTICULAR_LABEL.address}</Label>
        <Textarea
          id="address"
          value={value.address}
          onChange={set("address")}
          rows={3}
          aria-invalid={invalid("address")}
          autoComplete="street-address"
        />
        {err("address")}
      </div>

      <fieldset className="space-y-3">
        <legend className="micro mb-3">Contact details</legend>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="contactPerson">
              {PARTICULAR_LABEL.contactPerson} <Optional />
            </Label>
            <Input
              id="contactPerson"
              value={value.contactPerson}
              onChange={set("contactPerson")}
              placeholder="Full name"
              autoComplete="name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="contactRole">
              Role <Optional />
            </Label>
            <Input
              id="contactRole"
              value={value.contactRole}
              onChange={set("contactRole")}
              placeholder="e.g. Proprietor, Manager"
              autoComplete="organization-title"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">
              {PARTICULAR_LABEL.phone} <Optional />
            </Label>
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              value={value.phone}
              onChange={set("phone")}
              placeholder="+234"
              autoComplete="tel"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">
              {PARTICULAR_LABEL.email} <Optional />
            </Label>
            <Input
              id="email"
              type="email"
              inputMode="email"
              value={value.email}
              onChange={set("email")}
              aria-invalid={invalid("email")}
              autoComplete="email"
            />
            {err("email")}
          </div>
        </div>
      </fieldset>

      {category === null && (
        <p className="rounded-xl bg-surface-2 p-4 text-[13px] text-muted-foreground">
          Choose a category above. Every category except Distributor then also asks for the chain, screens and seats.
        </p>
      )}

      {screens && (
        <fieldset className="space-y-5">
          <legend className="micro mb-3">Screens and seats</legend>
          <div className="space-y-2">
            <Label htmlFor="chain">
              {PARTICULAR_LABEL.chain} <Optional />
            </Label>
            <Input id="chain" value={value.chain} onChange={set("chain")} />
          </div>

          <div className="space-y-3 rounded-xl bg-surface-2 p-4">
            {(hasChanges || lockDeclaration) && (
              <p className="flex items-center gap-1.5 text-[14px] font-bold">
                {hasChanges ? "Initial screens (as declared)" : "Screens (as declared)"}
                {lockDeclaration && <Lock className="size-3.5 text-muted-foreground" aria-label="Locked" />}
              </p>
            )}
            {lockDeclaration && (
              <p className="text-[13px] text-muted-foreground">
                Already recorded. Only an administrator can correct the declaration.
              </p>
            )}
            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="originalScreens">
                  {initial ? "Initial number of screens" : "Number of screens"} <Optional />
                </Label>
                {numberInput("originalScreens")}
                {err("originalScreens")}
              </div>
              <div className="space-y-2">
                <Label htmlFor="originalSeats">
                  {initial ? "Initial total seats" : "Total seats"} <Optional />
                </Label>
                {numberInput("originalSeats")}
                {err("originalSeats")}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="originalScreenDetails">
                {initial ? "Initial screen details" : "Screen details"} <Optional />
              </Label>
              <Textarea
                id="originalScreenDetails"
                value={value.originalScreenDetails}
                onChange={set("originalScreenDetails")}
                rows={3}
                disabled={lockDeclaration}
                aria-invalid={invalid("originalScreenDetails")}
                placeholder="e.g. Screen 1 – 200 seats, 3D; Screen 2 – 180 seats, 2D"
              />
              {err("originalScreenDetails")}
            </div>
            {hasChanges && (
              <p className="text-[13px] text-muted-foreground">
                Correct mistakes in the declaration here. To record an upgrade or downgrade, use Record screen change.
              </p>
            )}
          </div>
        </fieldset>
      )}

      <div className="space-y-2">
        <Label htmlFor="remarks">
          {PARTICULAR_LABEL.remarks} <Optional />
        </Label>
        <Textarea id="remarks" value={value.remarks} onChange={set("remarks")} rows={3} />
      </div>
    </>
  );
}
