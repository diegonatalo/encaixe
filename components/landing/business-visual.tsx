import { Photo } from "@/components/landing/photo";
import type { BusinessConfig } from "@/lib/business";
import { cn } from "@/lib/cn";
import type { PhotoKey } from "@/lib/landing-photos";
import type { BusinessType } from "@/types/pilates";

/** Cada ramo com a sua cor, igual nos dois temas: são cartões, como fichas coloridas. */
export const TONES: Record<BusinessType, string> = {
  pilates: "bg-sage text-forest",
  personal: "bg-forest text-cream",
  tutor: "bg-butter text-forest",
  psychology: "bg-mist text-forest",
  barber: "bg-espresso text-cream",
  manicure: "bg-blush text-forest",
  salon: "bg-plum text-cream",
};

/** Até três campos de verdade da ficha daquele ramo, vindos de `lib/business.ts`. */
const recordPreview = (business: BusinessConfig) =>
  [business.record?.injuries?.label, business.attention.label, business.goals?.label, business.evolution.legend]
    .filter((label): label is string => Boolean(label))
    .slice(0, 3);

/** Um pedaço da ficha: por cima da foto a partir de `md`, ou sozinho no cartão sem foto. */
const RecordCard = ({ business, alone }: { business: BusinessConfig; alone: boolean }) => (
  <div
    aria-hidden="true"
    className={cn(
      "w-60 max-w-[calc(100%-2rem)] rounded-2xl bg-white p-4 text-forest shadow-xl",
      alone ? "place-self-center" : "absolute bottom-4 left-4 hidden md:block",
    )}
  >
    <p className="text-sm font-semibold">Novo {business.client.one}</p>
    <ul className="mt-2 divide-y divide-forest/10">
      {recordPreview(business).map((label) => (
        <li key={label} className="truncate py-1.5 text-xs text-forest/75">
          {label}
        </li>
      ))}
    </ul>
  </div>
);

type Props = { business: BusinessConfig; photos: PhotoKey[]; eager?: boolean; className?: string };

/** As fotos do ramo com um pedaço da ficha; sem foto, só a ficha sobre a cor do ramo. */
export const BusinessVisual = ({ business, photos, eager = false, className }: Props) => (
  <div
    className={cn(
      "relative grid gap-1",
      photos.length > 1 ? "grid-cols-2" : "grid-cols-1",
      photos.length ? "h-64 sm:h-80" : "bg-current/10 py-10",
      className,
    )}
  >
    {photos.map((name) => (
      <div key={name} className="relative overflow-hidden">
        <Photo name={name} eager={eager} sizes="(min-width: 1152px) 620px, (min-width: 768px) 55vw, 100vw" />
      </div>
    ))}
    <RecordCard business={business} alone={photos.length === 0} />
  </div>
);
