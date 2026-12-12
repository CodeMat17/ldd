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
import { Label } from "@/components/ui/label";
import { SERIAL_DIGITS, licenceCodePrefix } from "@/convex/lib/domain";
import { LicenceNoField, licenceNoPartsError, type LicenceNoParts } from "./licence-no-field";

type Form = { registration: RegistrationForm; number: LicenceNoParts; particulars: ParticularsForm };
const emptyForm = (): Form => ({
  registration: EMPTY_REGISTRATION,
  number: { year: String(new Date().getFullYear()), serial: "" },
  particulars: EMPTY_PARTICULARS,
});

export function NewLicence({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const submit = useMutation(api.licences.submit);
  const [form, setForm] = useState<Form>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);

  const rErrors = registrationErrors(form.registration);
  const pErrors = particularsErrors(form.particulars);
  // The number is optional: it can be filled in later if it is not known yet.
  const sError = licenceNoPartsError(form.number);
  const valid = Object.keys(rErrors).length === 0 && Object.keys(pErrors).length === 0 && !sError;
  const { category: cat, licenceType: type } = form.registration;
  const codePrefix = cat ? licenceCodePrefix(cat, type ?? undefined) : "NFVCB/…/";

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
        serial: form.number.serial.trim() || undefined,
        year: Number(form.number.year),
        ...particularsArgs(form.particulars),
      });
      toast.success("Submitted for approval", { description: holder.trim() });
      setForm(emptyForm());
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
          <LicenceNoField
            id="serial"
            codePrefix={codePrefix}
            value={form.number}
            onChange={(number) => setForm({ ...form, number })}
            invalid={touched && !!sError}
            describedBy="serial-hint"
          />
          {touched && sError ? (
            <p className="text-[13px] font-semibold text-band-due30-fg" role="alert">
              {sError}
            </p>
          ) : (
            <p id="serial-hint" className="text-[13px] text-muted-foreground">
              NFVCB and the code follow from the category and type. The year is this year: change it for a
              back-dated licence. Enter the {SERIAL_DIGITS}-digit serial, or leave it blank if it is not known yet.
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
