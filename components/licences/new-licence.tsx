"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { toast } from "sonner";
import { Loader2, Send } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import {
  EMPTY_PARTICULARS,
  ParticularsFields,
  particularsArgs,
  particularsErrors,
  type ParticularsForm,
} from "./particulars-fields";
import {
  EMPTY_REGISTRATION,
  RegistrationFields,
  registrationErrors,
  type RegistrationForm,
} from "./registration-fields";
import { ResponsiveOverlay } from "@/components/ldd/responsive-overlay";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { SERIAL_DIGITS, licencePrefix, serialError } from "@/convex/lib/domain";

type Form = { registration: RegistrationForm; serial: string; particulars: ParticularsForm };
const EMPTY: Form = { registration: EMPTY_REGISTRATION, serial: "", particulars: EMPTY_PARTICULARS };

export function NewLicence({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const submit = useMutation(api.licences.submit);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);

  const rErrors = registrationErrors(form.registration);
  const pErrors = particularsErrors(form.particulars);
  // The number is optional: it can be filled in later if it is not known yet.
  const sError = form.serial.trim() ? serialError(form.serial) : null;
  const valid = Object.keys(rErrors).length === 0 && Object.keys(pErrors).length === 0 && !sError;
  const { category: cat, licenceType: type } = form.registration;
  const prefix = cat ? licencePrefix(cat, type ?? undefined, new Date().getFullYear()) : "NFVCB/…/";

  async function onSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    setTouched(true);
    const { holder, category, licenceType, state } = form.registration;
    if (!valid || !category) return;
    setBusy(true);
    try {
      await submit({
        holder,
        category,
        licenceType: licenceType ?? undefined,
        state,
        serial: form.serial.trim() || undefined,
        ...particularsArgs(form.particulars),
      });
      toast.success("Submitted for approval", { description: holder.trim() });
      setForm(EMPTY);
      setTouched(false);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof ConvexError && typeof err.data === "string" ? err.data : "Could not submit. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={(o) => !busy && onOpenChange(o)}
      eyebrow="New application"
      title="Record a licence"
      description="The licence is held as pending until an administrator approves it."
      footer={
        <>
          <Button variant="outline" className="hidden md:inline-flex" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button className="flex-1 md:flex-none" onClick={() => onSubmit()} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />}
            Submit for approval
          </Button>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <RegistrationFields
          value={form.registration}
          onChange={(registration) => setForm({ ...form, registration })}
          errors={rErrors}
          showErrors={touched}
        />
        <div className="space-y-2">
          <Label htmlFor="serial">
            Licence number <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <InputGroup className="h-11 bg-surface md:h-9">
            <InputGroupAddon className="pl-3 tabular-nums">{prefix}</InputGroupAddon>
            <InputGroupInput
              id="serial"
              value={form.serial}
              onChange={(e) =>
                setForm({ ...form, serial: e.target.value.replace(/\D/g, "").slice(0, SERIAL_DIGITS) })
              }
              placeholder="000000"
              inputMode="numeric"
              maxLength={SERIAL_DIGITS}
              autoComplete="off"
              className="h-full pl-0.5 tabular-nums"
              aria-invalid={(touched && !!sError) || undefined}
              aria-describedby="serial-hint"
            />
          </InputGroup>
          {touched && sError ? (
            <p className="text-[13px] font-semibold text-band-due30-fg" role="alert">
              {sError}
            </p>
          ) : (
            <p id="serial-hint" className="text-[13px] text-muted-foreground">
              Enter the {SERIAL_DIGITS}-digit serial printed on the licence. The rest follows from the category,
              type and year. Leave it blank if the number is not known yet.
            </p>
          )}
        </div>
        <ParticularsFields
          value={form.particulars}
          onChange={(particulars) => setForm({ ...form, particulars })}
          category={form.registration.category}
          errors={pErrors}
          showErrors={touched}
        />
        <button type="submit" hidden />
      </form>
    </ResponsiveOverlay>
  );
}
