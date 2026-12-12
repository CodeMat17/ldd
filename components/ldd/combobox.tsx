"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

export type ComboGroup = { heading: string; options: readonly string[] };

/** Searchable select: Popover + Command on desktop, Drawer + Command on mobile. */
export function Combobox({
  id,
  value,
  onChange,
  groups,
  placeholder,
  searchPlaceholder,
  emptyText,
  label,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  groups: ComboGroup[];
  placeholder: string;
  searchPlaceholder: string;
  emptyText: string;
  label: string;
  invalid?: boolean;
}) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  const list = (
    <Command>
      <CommandInput placeholder={searchPlaceholder} />
      <CommandList className={cn(isMobile && "max-h-[55dvh]")}>
        <CommandEmpty>{emptyText}</CommandEmpty>
        {groups.map((g) => (
          <CommandGroup key={g.heading} heading={g.heading}>
            {g.options.map((opt) => (
              <CommandItem
                key={opt}
                value={opt}
                onSelect={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className="min-h-11 md:min-h-8"
              >
                {opt}
                <Check className={cn("ml-auto size-4", value === opt ? "opacity-100" : "opacity-0")} />
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  );

  const triggerClass = cn(
    "flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-input bg-surface px-3 text-left text-base md:h-9 md:text-sm",
    !value && "text-muted-foreground",
  );
  const inner = (
    <>
      <span className="truncate">{value || placeholder}</span>
      <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
    </>
  );

  if (isMobile) {
    return (
      <>
        <button id={id} type="button" aria-invalid={invalid || undefined} className={triggerClass} onClick={() => setOpen(true)}>
          {inner}
        </button>
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent>
            <DrawerHeader className="text-left!">
              <DrawerTitle className="text-[18px] font-bold">{label}</DrawerTitle>
            </DrawerHeader>
            <div className="px-2 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">{list}</div>
          </DrawerContent>
        </Drawer>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        aria-invalid={invalid || undefined}
        render={<button type="button" className={triggerClass} />}
      >
        {inner}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-64 p-0">
        {list}
      </PopoverContent>
    </Popover>
  );
}
