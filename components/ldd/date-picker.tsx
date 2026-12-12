"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const START = new Date(1990, 0, 1);
const END = new Date(new Date().getFullYear() + 5, 11, 31);

/** Shared date picker: month and year are separate dropdowns, 1990 → now + 5. */
export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "Choose a date",
  label = "Choose a date",
  min,
  max,
}: {
  id?: string;
  value: Date | undefined;
  onChange: (d: Date | undefined) => void;
  placeholder?: string;
  label?: string;
  /** Earliest day that can be chosen. */
  min?: Date;
  /** Latest day that can be chosen. */
  max?: Date;
}) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const disabled = [...(min ? [{ before: min }] : []), ...(max ? [{ after: max }] : [])];

  const calendar = (
    <Calendar
      mode="single"
      captionLayout="dropdown"
      startMonth={min && min > START ? min : START}
      endMonth={max && max < END ? max : END}
      disabled={disabled.length ? disabled : undefined}
      defaultMonth={value}
      selected={value}
      onSelect={(d) => {
        onChange(d);
        setOpen(false);
      }}
      className="mx-auto [--cell-size:--spacing(10)] md:[--cell-size:--spacing(8)]"
    />
  );

  const triggerClass = cn(
    "flex h-11 w-full items-center gap-2 rounded-lg border border-input bg-surface px-3 text-left text-base md:h-9 md:text-sm",
    !value && "text-muted-foreground",
  );
  const triggerInner = (
    <>
      <CalendarDays className="size-4 text-muted-foreground" />
      <span className="tabular-nums">{value ? formatDate(value) : placeholder}</span>
    </>
  );

  if (isMobile) {
    return (
      <>
        <button id={id} type="button" className={triggerClass} onClick={() => setOpen(true)}>
          {triggerInner}
        </button>
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent>
            <DrawerHeader className="text-left!">
              <DrawerTitle className="text-[18px] font-bold">{label}</DrawerTitle>
            </DrawerHeader>
            <div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">{calendar}</div>
          </DrawerContent>
        </Drawer>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger id={id} render={<button type="button" className={triggerClass} />}>
        {triggerInner}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-1">
        {calendar}
      </PopoverContent>
    </Popover>
  );
}
