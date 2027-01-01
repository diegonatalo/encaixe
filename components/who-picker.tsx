import { useId, type RefObject } from "react";
import { Field } from "@/components/field";
import { CARD, INPUT_CLASS } from "@/components/form-styles";
import { Option } from "@/components/option";
import { useBusiness, useKeptState } from "@/hooks/use-studio";
import { LIMITS } from "@/lib/limits";
import { validateGuestName } from "@/lib/schedule";
import type { Student } from "@/types/pilates";

/** Quem vem: alguém com ficha ativa ou um avulso, só pelo nome. */
export const useWho = (students: Student[]) => {
  const active = students.filter((s) => s.active);
  const [guest, setGuest] = useKeptState("appointment", "guest", active.length === 0);
  const [studentId, setStudentId] = useKeptState("appointment", "studentId", active[0]?.id ?? "");
  const [guestName, setGuestName] = useKeptState("appointment", "guestName", "");
  return {
    active,
    guest,
    setGuest,
    studentId,
    setStudentId,
    guestName,
    setGuestName,
    /** O problema do nome do avulso, ou `null`. */
    problem: guest ? validateGuestName(guestName) : null,
    person: { studentId: guest ? null : studentId, guestName: guest ? guestName.trim() : null },
  };
};

type Props = {
  who: ReturnType<typeof useWho>;
  /** Erro do nome do avulso. */
  error: string | null;
  guestRef: RefObject<HTMLInputElement | null>;
};

export const WhoPicker = ({ who, error, guestRef }: Props) => {
  const id = useId();
  const { client, oneOff } = useBusiness();
  return (
    <fieldset className={`${CARD} flex flex-col gap-3 p-4 sm:p-5`}>
      <legend className="px-1 font-display text-lg font-semibold">Quem vem</legend>
      {who.active.length > 0 ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Option
            name={`${id}-who`}
            checked={!who.guest}
            onChange={() => who.setGuest(false)}
            label={`${client.One} com ficha`}
          />
          <Option name={`${id}-who`} checked={who.guest} onChange={() => who.setGuest(true)} label={oneOff.label} />
        </div>
      ) : null}
      {who.guest ? (
        <Field label={oneOff.nameLabel} required error={error}>
          <input
            ref={guestRef}
            className={INPUT_CLASS}
            value={who.guestName}
            maxLength={LIMITS.shortText}
            onChange={(e) => who.setGuestName(e.target.value)}
            autoComplete="off"
          />
        </Field>
      ) : (
        <Field label={client.One}>
          <select className={INPUT_CLASS} value={who.studentId} onChange={(e) => who.setStudentId(e.target.value)}>
            {who.active.map((student) => (
              <option key={student.id} value={student.id}>
                {student.name}
              </option>
            ))}
          </select>
        </Field>
      )}
    </fieldset>
  );
};
