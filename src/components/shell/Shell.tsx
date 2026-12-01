"use client";

import { MotionConfig } from "framer-motion";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Celebrations } from "@/components/ui/celebrate";
import { ThemeApplier } from "@/components/ui/ThemeApplier";
import { Toaster } from "@/components/ui/toast";
import { CloudSyncEngine } from "@/hooks/useCloudSync";
import { useIsDesktop } from "@/lib/desktop";
import { DesktopProvider } from "@/components/desktop/DesktopProvider";
import { AmbientParticles } from "./AmbientParticles";
import { LightingProvider } from "./LightingProvider";
import { DepthProvider } from "./DepthProvider";
import { Wallpaper } from "./Wallpaper";
import { Shortcuts } from "./Shortcuts";
import { BootSequence } from "./BootSequence";
import { Dock } from "./Dock";
import { MobileTabs } from "./MobileTabs";
import { NavOriginTracker } from "./NavOriginTracker";
import { ServiceWorker } from "./ServiceWorker";
import { TaskCleanup } from "./TaskCleanup";
import { TopBar } from "./TopBar";
import { ViewportFix } from "./ViewportFix";

// Nothing on the first screen depends on these: they load right after
// hydration, each in its own chunk, so the first paint and the hydration
// pass carry less JavaScript. The palette still answers ⌘K a moment after
// load; alarms, sounds and the welcome note never needed to be instant.
const CommandPalette = dynamic(() => import("./CommandPalette").then((m) => m.CommandPalette), { ssr: false });
const WelcomeAlert = dynamic(() => import("./WelcomeAlert").then((m) => m.WelcomeAlert), { ssr: false });
const SoundEngine = dynamic(() => import("./SoundEngine").then((m) => m.SoundEngine), { ssr: false });
const AlarmEngine = dynamic(() => import("@/components/alarm/AlarmEngine").then((m) => m.AlarmEngine), { ssr: false });
const PetRewardNote = dynamic(() => import("@/components/pet/PetRewardNote").then((m) => m.PetRewardNote), { ssr: false });
const ResizeHandles = dynamic(() => import("@/components/desktop/ResizeHandles").then((m) => m.ResizeHandles), { ssr: false });

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const desktop = useIsDesktop();

  // /add/<token> is the public family quick-add page: no nav, no sync engine —
  // visitors get a single form and zero access to anything else
  if (pathname.startsWith("/add")) {
    return (
      <>
        <ThemeApplier />
        <div className="ambient" aria-hidden />
        {children}
      </>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <DesktopProvider>
      <ThemeApplier />
      {/* the slowest parallax layer — the wash or picture everything sits on */}
      <Wallpaper />
      <LightingProvider />
      <DepthProvider />
      <AmbientParticles />
      <TopBar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-32 pt-6 sm:px-6 md:pb-[calc(6.5rem+max(1rem,env(safe-area-inset-bottom)))]">
        {children}
      </main>
      <Dock />
      <MobileTabs />
      <CommandPalette />
      <Shortcuts />
      <Toaster />
      <Celebrations />
      <CloudSyncEngine />
      <TaskCleanup />
      <ViewportFix />
      <WelcomeAlert />
      <BootSequence />
      <SoundEngine />
      <NavOriginTracker />
      <AlarmEngine />
      <PetRewardNote />
      <ServiceWorker />
      {desktop && <ResizeHandles />}
    </DesktopProvider>
    </MotionConfig>
  );
}
