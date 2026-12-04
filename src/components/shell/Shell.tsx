"use client";

import { MotionConfig } from "framer-motion";
import { usePathname } from "next/navigation";
import { Celebrations } from "@/components/ui/celebrate";
import { ThemeApplier } from "@/components/ui/ThemeApplier";
import { Toaster } from "@/components/ui/toast";
import { CloudSyncEngine } from "@/hooks/useCloudSync";
import { useIsDesktop } from "@/lib/desktop";
import { DesktopProvider } from "@/components/desktop/DesktopProvider";
import { ResizeHandles } from "@/components/desktop/ResizeHandles";
import { AlarmEngine } from "@/components/alarm/AlarmEngine";
import { PetRewardNote } from "@/components/pet/PetRewardNote";
import { AmbientParticles } from "./AmbientParticles";
import { LightingProvider } from "./LightingProvider";
import { DepthProvider } from "./DepthProvider";
import { Wallpaper } from "./Wallpaper";
import { Shortcuts } from "./Shortcuts";
import { BootSequence } from "./BootSequence";
import { CommandPalette } from "./CommandPalette";
import { AccountChoice } from "./AccountChoice";
import { SoundEngine } from "./SoundEngine";
import { Dock } from "./Dock";
import { MobileTabs } from "./MobileTabs";
import { NavOriginTracker } from "./NavOriginTracker";
import { TaskCleanup } from "./TaskCleanup";
import { TopBar } from "./TopBar";
import { ViewportFix } from "./ViewportFix";
import { WelcomeAlert } from "./WelcomeAlert";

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
      <AccountChoice />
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
      {desktop && <ResizeHandles />}
    </DesktopProvider>
    </MotionConfig>
  );
}
