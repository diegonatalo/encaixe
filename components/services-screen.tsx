"use client";

import { BlockedPeriodsSection } from "@/components/blocked-periods-section";
import { ClubSection } from "@/components/club-section";
import { ServicesSection } from "@/components/services-section";
import { StudioSettingsSection } from "@/components/studio-settings-section";
import { TeamSection } from "@/components/team-section";
import { useStudio } from "@/hooks/use-studio";

/** Aba "Serviços" da agenda por serviço: o que se faz, quem atende, o clube e os dias fechados. */
export const ServicesScreen = () => {
  const { settings, saveSettings } = useStudio();
  return (
    <main className="flex flex-col gap-8">
      <ServicesSection />
      <TeamSection />
      {settings.agenda === "service" ? (
        <>
          <ClubSection />
          <BlockedPeriodsSection />
          <StudioSettingsSection settings={settings} onSave={saveSettings} />
        </>
      ) : null}
    </main>
  );
};
