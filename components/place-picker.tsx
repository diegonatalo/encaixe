import { useId, useState, type RefObject } from "react";
import { Field } from "@/components/field";
import { CARD, INPUT_CLASS } from "@/components/form-styles";
import { Option } from "@/components/option";
import { openingsFor, type Duration, type Opening } from "@/lib/appointments";
import { formatMinutes } from "@/lib/settings";
import { minutesToTime } from "@/lib/slots";
import type { Appointment, DateKey, Professional } from "@/types/pilates";

const MAX_OPENINGS = 8;
const OTHER = "other";

type Search = {
  /** Quanto dura o que vai ser marcado, e a pausa dele. */
  duration: Duration;
  date: DateKey;
  items: Appointment[];
  professionals: Professional[];
  /** Minutos de agora quando o dia é hoje: não oferece hora que já passou. */
  now: number | null;
  /** O lugar que já vem escolhido. */
  from: { professionalId: string; start: number } | null;
};

/**
 * O lugar que já vem escolhido pode ficar no meio de um espaço livre (quem é o segundo da
 * fila, a hora atual de quem vai mudar). `null` se não cabe nele ou se já é o começo.
 */
const middleOpening = ({ professionalId, start }: { professionalId: string; start: number }, found: Opening[]) => {
  const around = found.find(
    (o) => o.professional.id === professionalId && o.start < start && start <= o.start + o.rest,
  );
  return around ? { professional: around.professional, start, rest: around.start + around.rest - start } : null;
};

/** O lugar escolhido para um atendimento: um espaço livre do dia ou outro horário. */
export const usePlace = ({ duration, date, items, professionals, now, from }: Search) => {
  const [place, setPlace] = useState<string | null>(from ? `${from.start}/${from.professionalId}` : null);
  const [otherPro, setOtherPro] = useState(from?.professionalId ?? professionals[0]?.id ?? "");
  const [otherStart, setOtherStart] = useState(from ? minutesToTime(from.start) : "");
  const found = openingsFor(duration, date, professionals, items, now ?? 0);
  const middle = from ? middleOpening(from, found) : null;
  const openings = (middle ? [...found, middle].sort((a, b) => a.start - b.start) : found).map((o) => ({
    ...o,
    key: `${o.start}/${o.professional.id}`,
  }));
  const chosen = place === OTHER ? null : (openings.find((o) => o.key === place) ?? openings[0] ?? null);

  /** Abre os campos já com o lugar que estava escolhido, para mudar só a hora. */
  const pickOther = () => {
    setPlace(OTHER);
    if (!chosen) return;
    setOtherPro(chosen.professional.id);
    setOtherStart(minutesToTime(chosen.start));
  };

  return {
    minutes: duration.minutes,
    professionals,
    openings,
    chosen,
    // o espaço tocado na agenda aparece mesmo que haja muitos antes dele
    listed: openings.filter((o, index) => index < MAX_OPENINGS || o === chosen),
    pick: setPlace,
    pickOther,
    otherPro,
    setOtherPro,
    otherStart,
    setOtherStart,
    professionalId: chosen?.professional.id ?? otherPro,
    start: chosen ? minutesToTime(chosen.start) : otherStart,
  };
};

type Props = {
  place: ReturnType<typeof usePlace>;
  /** Erro do campo "Hora". */
  error: string | null;
  startRef: RefObject<HTMLInputElement | null>;
};

export const PlacePicker = ({ place, error, startRef }: Props) => {
  const id = useId();
  const { minutes, openings, chosen, listed } = place;
  return (
    <fieldset className={`${CARD} flex flex-col gap-3 p-4 sm:p-5`}>
      <legend className="px-1 font-display text-lg font-semibold">Onde cabe</legend>
      {openings.length === 0 ? (
        <p className="text-sm text-muted">
          Nenhum espaço livre de {formatMinutes(minutes)} neste dia. Dá para marcar fora do expediente informando a
          hora.
        </p>
      ) : null}
      {listed.map((o) => (
        <Option
          key={o.key}
          name={`${id}-place`}
          checked={o === chosen}
          onChange={() => place.pick(o.key)}
          label={`${minutesToTime(o.start)} com ${o.professional.name}`}
          detail={o.rest ? `sobram ${formatMinutes(o.rest)}` : "encaixe exato"}
        />
      ))}
      <Option name={`${id}-place`} checked={!chosen} onChange={place.pickOther} label="Outro horário" />
      {!chosen ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Profissional">
            <select className={INPUT_CLASS} value={place.otherPro} onChange={(e) => place.setOtherPro(e.target.value)}>
              {place.professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Hora" required error={error}>
            <input
              ref={startRef}
              type="time"
              className={INPUT_CLASS}
              value={place.otherStart}
              onChange={(e) => place.setOtherStart(e.target.value)}
            />
          </Field>
        </div>
      ) : null}
    </fieldset>
  );
};
