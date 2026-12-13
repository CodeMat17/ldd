"use client";

import { ConvexReactClient } from "convex/react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import { api } from "@/convex/_generated/api";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { useIsMobile } from "@/hooks/use-mobile";
// Registers the service worker and catches the one-time install event early.
import "@/lib/pwa";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!convexUrl) {
  throw new Error("NEXT_PUBLIC_CONVEX_URL is not set. Add it to .env.local.");
}
const convex = new ConvexReactClient(convexUrl);

function ResponsiveToaster() {
  const isMobile = useIsMobile();
  return (
    <Toaster
      position={isMobile ? "bottom-center" : "bottom-right"}
      offset={isMobile ? { bottom: 88 } : undefined}
      mobileOffset={{ bottom: 88 }}
    />
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <ConvexAuthProvider
        client={convex}
        api={{
          refreshSession: api.auth.refreshSession,
          signOut: api.auth.signOut,
          isAuthenticated: api.auth.isAuthenticated,
        }}
      >
        <MotionConfig reducedMotion="user">
          <TooltipProvider delay={250}>
            {children}
            <ResponsiveToaster />
          </TooltipProvider>
        </MotionConfig>
      </ConvexAuthProvider>
    </ThemeProvider>
  );
}
