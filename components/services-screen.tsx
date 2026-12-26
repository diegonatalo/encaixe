"use client";

import { ServicesSection } from "@/components/services-section";
import { TeamSection } from "@/components/team-section";

/** Aba "Serviços" da agenda por serviço: o que se faz e quem atende. */
export const ServicesScreen = () => (
  <main className="flex flex-col gap-8">
    <ServicesSection />
    <TeamSection />
  </main>
);
