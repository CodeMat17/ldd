"use client";

import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { SERIAL_DIGITS, licenceYearError, serialError } from "@/convex/lib/domain";

/** The parts of a licence number staff enter. NFVCB and the code are set by the system. */
export type LicenceNoParts = { year: string; serial: string };

/**
 * Error for the entered parts, or null. A blank serial means no number is entered,
 * so the year is not checked either.
 */
export function licenceNoPartsError({ year, serial }: LicenceNoParts): string | null {
  if (!serial.trim()) return null;
  return licenceYearError(year) ?? serialError(serial);
}

/**
 * NFVCB/CODE/ is fixed, from the category and type. The year is filled in and can be
 * changed for a back-dated licence; the six-digit serial is typed by staff.
 */
export function LicenceNoField({
  id,
  codePrefix,
  value,
  onChange,
  disabled,
  invalid,
  describedBy,
}: {
  id: string;
  /** e.g. NFVCB/VWC/, or a placeholder until a category is chosen. */
  codePrefix: string;
  value: LicenceNoParts;
  onChange: (v: LicenceNoParts) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <InputGroup className="h-11 bg-surface md:h-9" data-disabled={disabled || undefined}>
      <InputGroupAddon className="pr-0 pl-3 tabular-nums">{codePrefix}</InputGroupAddon>
      <InputGroupInput
        id={`${id}-year`}
        aria-label="Year"
        value={value.year}
        onChange={(e) => onChange({ ...value, year: e.target.value.replace(/\D/g, "").slice(0, 4) })}
        disabled={disabled}
        placeholder="YYYY"
        inputMode="numeric"
        maxLength={4}
        autoComplete="off"
        title="Change the year for a back-dated licence"
        className="h-full w-[5.5ch] flex-none px-0 text-center font-medium tabular-nums underline decoration-muted-foreground/60 decoration-dotted underline-offset-4"
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
      <span className="text-sm font-medium text-muted-foreground select-none" aria-hidden>
        /
      </span>
      <InputGroupInput
        id={id}
        aria-label="Serial number"
        value={value.serial}
        onChange={(e) => onChange({ ...value, serial: e.target.value.replace(/\D/g, "").slice(0, SERIAL_DIGITS) })}
        disabled={disabled}
        placeholder="000000"
        inputMode="numeric"
        maxLength={SERIAL_DIGITS}
        autoComplete="off"
        className="h-full pl-0.5 tabular-nums"
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
    </InputGroup>
  );
}
