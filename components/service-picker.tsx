import { useId } from "react";
import { CARD } from "@/components/form-styles";
import { Option } from "@/components/option";
import { formatService } from "@/lib/services";
import type { Service } from "@/types/pilates";

type Props = { services: Service[]; value: string; onChange: (serviceId: string) => void };

export const ServicePicker = ({ services, value, onChange }: Props) => {
  const id = useId();
  return (
    <fieldset className={`${CARD} flex flex-col gap-3 p-4 sm:p-5`}>
      <legend className="px-1 font-display text-lg font-semibold">Serviço</legend>
      {services.map((s) => (
        <Option
          key={s.id}
          name={`${id}-service`}
          checked={s.id === value}
          onChange={() => onChange(s.id)}
          label={s.name}
          detail={formatService(s)}
        />
      ))}
    </fieldset>
  );
};
