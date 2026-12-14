"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EASE } from "@/lib/bands";
import { canOffer, installedOnThisBrowser, promptInstall, useInstallMode, type InstallMode } from "@/lib/pwa";
import { ResponsiveOverlay } from "./responsive-overlay";

/**
 * Dismissal key. On iPhone, iPad and Mac Safari a tab can never tell that the app is
 * installed, so dismissing there is permanent (localStorage). Elsewhere it lasts for the
 * browser session (sessionStorage), since the banner hides by itself once installed.
 */
const DISMISS_KEY = "ldd.install.dismissed";
const dismissForGood = (mode: InstallMode) => mode === "ios" || mode === "mac-safari";

/**
 * Install action shared by the banner and the account menu: opens the browser's
 * own install dialog where there is one, otherwise the manual steps.
 * Render `steps` once wherever the hook is used.
 */
export function useInstallApp() {
  const mode = useInstallMode();
  const [stepsOpen, setStepsOpen] = useState(false);

  const install = useCallback(async () => {
    if (mode === "prompt") {
      if (await promptInstall()) toast.success("LDD Database installed", { description: "Open it from your home screen or apps." });
    } else {
      setStepsOpen(true);
    }
  }, [mode]);

  const steps = <InstallSteps mode={mode} open={stepsOpen} onOpenChange={setStepsOpen} />;
  return { mode, available: canOffer(mode), install, steps };
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-[13px] font-extrabold text-primary">
        {n}
      </span>
      <span className="pt-0.5 text-[15px] leading-relaxed">{children}</span>
    </li>
  );
}

function InstallSteps({
  mode,
  open,
  onOpenChange,
}: {
  mode: InstallMode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mac = mode === "mac-safari";
  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Install app"
      title={mac ? "Add LDD Database to your Dock" : "Add LDD Database to your Home Screen"}
      description="It opens full screen, like any other app."
    >
      <ol className="space-y-4">
        {mac ? (
          <>
            <Step n={1}>
              In Safari&apos;s menu bar, choose <b>File</b> → <b>Add to Dock…</b>
            </Step>
            <Step n={2}>
              Click <b>Add</b>. LDD Database appears in your Dock and Launchpad.
            </Step>
          </>
        ) : (
          <>
            <Step n={1}>
              Tap the <b>Share</b> button <Share className="mx-0.5 inline size-4 align-[-2px] text-primary" aria-label="Share icon" /> in
              the browser toolbar.
            </Step>
            <Step n={2}>
              Scroll down and tap <b>Add to Home Screen</b>{" "}
              <SquarePlus className="mx-0.5 inline size-4 align-[-2px] text-primary" aria-hidden />.
            </Step>
            <Step n={3}>
              Tap <b>Add</b>. Open LDD Database from its icon from now on.
            </Step>
          </>
        )}
      </ol>
    </ResponsiveOverlay>
  );
}

/** Banner shown after sign-in when the app is not installed on this device. */
export function InstallBanner() {
  const { available, mode, install, steps } = useInstallApp();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    let hidden = installedOnThisBrowser();
    try {
      hidden ||= sessionStorage.getItem(DISMISS_KEY) === "1" || localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      // Storage blocked: show the banner.
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is client-only
    setDismissed(hidden);
  }, []);

  const dismiss = () => {
    try {
      (dismissForGood(mode) ? localStorage : sessionStorage).setItem(DISMISS_KEY, "1");
    } catch {
      // Storage blocked: hidden until the page reloads.
    }
    setDismissed(true);
  };

  const show = available && !dismissed;
  return (
    <>
      <AnimatePresence initial={false}>
        {show && (
          <motion.div
            key="install-banner"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="overflow-hidden"
          >
            <div
              role="region"
              aria-label="Install the app"
              className="mb-5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-3 rounded-xl border bg-surface p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:items-center md:mb-6 md:gap-x-4 md:p-4"
            >
              <Image
                src="/icons/icon-192.png"
                alt=""
                width={44}
                height={44}
                className="size-10 rounded-lg border bg-white sm:size-11"
              />
              <div className="min-w-0 self-center">
                <p className="text-[14px] font-extrabold md:text-[15px]">Install LDD Database</p>
                <p className="text-[13px] leading-snug text-muted-foreground md:text-[14px]">
                  {mode === "prompt"
                    ? "Open it straight from your home screen or desktop, full screen."
                    : mode === "mac-safari"
                      ? "Add it to your Dock and open it like any other app."
                      : "Add it to your Home Screen and open it like any other app."}
                </p>
              </div>
              {/* Phones: full-width button on its own row under the text; sm+: inline before the close button. */}
              <Button onClick={install} className="order-last col-span-full w-full sm:order-none sm:col-span-1 sm:w-auto">
                <Download /> {mode === "prompt" ? "Install" : "How to install"}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={dismiss}
                aria-label="Dismiss"
                className="-mr-1 -mt-1 sm:m-0"
              >
                <X />
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {steps}
    </>
  );
}
