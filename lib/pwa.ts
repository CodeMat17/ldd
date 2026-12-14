"use client";

import { useSyncExternalStore } from "react";

/**
 * Install state for the LDD app (PWA).
 *
 * - Running as the installed app → `installed`, nothing to offer.
 * - Chrome / Edge / Samsung Internet (Android, Windows, macOS, ChromeOS) fire
 *   `beforeinstallprompt` only while the app is NOT installed → `prompt`.
 * - iPhone / iPad and Safari on macOS have no install API → `ios` / `mac-safari`
 *   (we show the manual steps). They cannot tell a browser tab whether the app
 *   was already added, so dismissing the banner there is permanent.
 * - Anything else (e.g. Firefox desktop) cannot install → `unsupported`.
 *
 * Listeners attach when this module first loads in the browser, so the
 * one-time `beforeinstallprompt` event is caught even before the shell renders.
 */

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type InstallMode = "installed" | "prompt" | "ios" | "mac-safari" | "unsupported";

let deferred: BeforeInstallPromptEvent | null = null;
let justInstalled = false;
let snapshot: InstallMode = "unsupported";
const listeners = new Set<() => void>();
// Declared here, before the start-up code below runs and reads them.
const INSTALLED_KEY = "ldd.installed";
const SIZED_KEY = "ldd.window.sized";

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function platform(): "ios" | "mac-safari" | "other" {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch support gives it away.
  const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (iOS) return "ios";
  const safari = /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua);
  if (/Macintosh/.test(ua) && safari) return "mac-safari";
  return "other";
}

function compute(): InstallMode {
  if (justInstalled || isStandalone()) return "installed";
  if (deferred) return "prompt";
  const p = platform();
  return p === "other" ? "unsupported" : p;
}

function emit() {
  const next = compute();
  if (next === snapshot) return;
  snapshot = next;
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  snapshot = compute();
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // we show our own banner instead of the browser's mini-infobar
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    justInstalled = true;
    markInstalled();
    emit();
  });
  window.matchMedia("(display-mode: standalone)").addEventListener("change", emit);
  if (isStandalone()) markInstalled();
  fillScreenOnFirstLaunch();

  if ("serviceWorker" in navigator) {
    const register = () => navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }
}

/**
 * Set when the app is installed or opened as the installed app. Chrome / Edge share
 * localStorage between the installed app and ordinary tabs, so a tab can see it and skip
 * the install banner. (On iPhone, iPad and Mac Safari the installed app has its own
 * storage, so tabs there never see it.) The account menu still offers install if the
 * browser does, so someone who uninstalled can reinstall.
 */
function markInstalled() {
  try {
    localStorage.setItem(INSTALLED_KEY, "1");
  } catch {
    // Storage blocked (private mode etc.): the banner just keeps showing.
  }
}

/** True when this browser has seen the app installed (see INSTALLED_KEY). Client only. */
export function installedOnThisBrowser() {
  try {
    return localStorage.getItem(INSTALLED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Laptops/desktops: the first time the installed app opens, stretch its window over the
 * whole screen (minus taskbar / Dock). Done once only: after that the browser reopens the
 * window at whatever size the user last left it. Phones and tablets are always full screen.
 */
function fillScreenOnFirstLaunch() {
  try {
    if (!isStandalone() || platform() === "ios") return;
    if (!window.matchMedia("(pointer: fine)").matches) return; // touch devices: already full screen
    if (localStorage.getItem(SIZED_KEY)) return;
    const s = screen as Screen & { availLeft?: number; availTop?: number };
    window.moveTo(s.availLeft ?? 0, s.availTop ?? 0);
    window.resizeTo(s.availWidth, s.availHeight);
    // Remember only once the window really filled the screen; if the browser ignored the
    // request, try again on the next launch. Once remembered, the user's own size is kept.
    setTimeout(() => {
      if (window.outerWidth >= s.availWidth - 16 && window.outerHeight >= s.availHeight - 16) {
        localStorage.setItem(SIZED_KEY, "1");
      }
    }, 500);
  } catch {
    // Some browsers ignore or block resizing; the window keeps its default size.
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Opens the browser's install dialog (Chrome/Edge). Returns true if the user installed. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  await e.prompt();
  const { outcome } = await e.userChoice;
  // A prompt can be used only once; the browser fires a fresh event if it can offer again.
  deferred = null;
  emit();
  return outcome === "accepted";
}

/** Current install mode; "installed" on the server so nothing flashes before hydration. */
export function useInstallMode(): InstallMode {
  return useSyncExternalStore(subscribe, () => snapshot, () => "installed");
}

/** True when there is something to offer: an install button or manual steps. */
export function canOffer(mode: InstallMode) {
  return mode === "prompt" || mode === "ios" || mode === "mac-safari";
}
