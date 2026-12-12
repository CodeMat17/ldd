"use client";

import { useIsMobile } from "@/hooks/use-mobile";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * Bottom Drawer on mobile, right-hand Sheet from md up.
 * `footer` is sticky at the bottom (primary actions stay thumb-reachable).
 */
export function ResponsiveOverlay({
  open,
  onOpenChange,
  eyebrow,
  title,
  description,
  children,
  footer,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  const isMobile = useIsMobile();

  const head = (
    <>
      {eyebrow && <p className="micro">{eyebrow}</p>}
    </>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={(o) => onOpenChange(o)} showSwipeHandle>
        <DrawerContent className="max-h-[92dvh]">
          <DrawerHeader className="relative border-b pr-14 pb-4 text-left!">
            <DrawerClose
              render={<Button variant="ghost" size="icon-sm" className="absolute top-3 right-3" />}
            >
              <XIcon />
              <span className="sr-only">Close</span>
            </DrawerClose>
            {head}
            <DrawerTitle className="text-[18px] font-bold">{title}</DrawerTitle>
            {description && <DrawerDescription className="text-left">{description}</DrawerDescription>}
          </DrawerHeader>
          <div className={cn("min-h-0 flex-1 overflow-y-auto px-4 py-4", className)}>{children}</div>
          {footer && (
            <div className="sticky bottom-0 flex flex-wrap gap-2 border-t bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {footer}
            </div>
          )}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Sheet open={open} onOpenChange={(o) => onOpenChange(o)}>
      {/* The base sheet sizes itself with data-[side=right] variants, which outrank plain ones: override with the same variants. */}
      <SheetContent side="right" className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[480px]">
        <SheetHeader className="border-b px-6 py-5 pr-14">
          {head}
          <SheetTitle className="text-[20px] font-bold">{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className={cn("min-h-0 flex-1 overflow-y-auto px-6 py-5", className)}>{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t px-6 py-4">{footer}</div>}
      </SheetContent>
    </Sheet>
  );
}
