import { DEFAULT_SETTINGS } from "@/lib/constants";
import { isValidDateKey, todayKey } from "@/lib/dates";
import { hasCents, LIMITS } from "@/lib/limits";
import { exitOf, latestExit } from "@/lib/pauses";
import { AMOUNT_DECIMALS, AMOUNT_TOO_HIGH, findPlan } from "@/lib/plans";
import type { DateKey, Plan, Student } from "@/types/pilates";

export const createEmptyStudent = (id: string, today: DateKey): Student => ({
  id,
  name: "",
  phone: "",
  birthDate: null,
  startedAt: today,
  active: true,
  pauses: [],
  slotIds: [],
  health: {
    injuries: "",
    surgeries: "",
    restrictions: "",
    medicalClearance: false,
    emergencyContact: "",
  },
  healthConsentAt: null,
  attention: "",
  goals: "",
  evolution: [],
  monthlyFee: null,
});

const formatCount = (n: number) => n.toLocaleString("pt-BR");

/** Erro de uma nota de evolução nova, ou `null` se ela cabe na ficha. */
export const validateNote = (text: string, notes: number): string | null => {
  if (text.length > LIMITS.noteText)
    return `A nota passou de ${formatCount(LIMITS.noteText)} caracteres. Encurte antes de adicionar.`;
  if (notes >= LIMITS.evolutionNotes)
    return `A ficha chegou ao limite de ${formatCount(LIMITS.evolutionNotes)} notas de evolução. Remova as mais antigas antes de adicionar outra.`;
  return null;
};

/** Os campos de saúde que só são gravados com o consentimento do cliente. */
export const HEALTH_CONSENT_FIELDS = ["injuries", "surgeries", "restrictions", "medicalClearance"] as const;

/** A ficha tem algum dado de saúde preenchido. */
export const hasHealthData = (student: Pick<Student, "health">): boolean =>
  HEALTH_CONSENT_FIELDS.some((key) => Boolean(student.health[key]));

/**
 * Revoga o consentimento: tira a data e apaga os dados de saúde (o contato de
 * emergência fica, porque não é dado de saúde).
 */
export const withoutHealthData = (student: Student): Student => ({
  ...student,
  health: { ...student.health, injuries: "", surgeries: "", restrictions: "", medicalClearance: false },
  healthConsentAt: null,
});

/**
 * Sem o consentimento, um dado de saúde só fica como estava salvo ou é apagado:
 * nada novo é gravado. Fichas de antes do consentimento continuam como estão.
 */
const healthWithoutConsent = (student: Student, saved?: Student): boolean =>
  !student.healthConsentAt &&
  HEALTH_CONSENT_FIELDS.some((key) => student.health[key] && student.health[key] !== saved?.health[key]);

const LONG_TEXTS = [
  (s: Student) => s.health.injuries,
  (s: Student) => s.health.surgeries,
  (s: Student) => s.health.restrictions,
  (s: Student) => s.attention,
  (s: Student) => s.goals,
];

/**
 * Confere a ficha sem olhar os planos salvos: é o que o servidor também exige
 * de cada ficha que chega.
 *
 * `saved` é a ficha como estava salva. Fichas antigas podem ter campos acima
 * dos limites de hoje: eles continuam aceitos enquanto não crescem (editar e
 * encurtar pode), e uma regra que a ficha salva já não cumpria só é cobrada
 * quando o campo muda.
 */
export const validateStudentFields = (student: Student, saved?: Student): string | null => {
  /** Cabe no limite, ou não cresceu desde a versão salva. */
  const fits = (size: (s: Student) => number, limit: number) =>
    size(student) <= limit || (saved !== undefined && size(student) <= size(saved));
  const kept = (pick: (s: Student) => unknown) =>
    saved !== undefined && JSON.stringify(pick(student)) === JSON.stringify(pick(saved));

  if (!kept((s) => s.name) && !student.name.trim()) return "Informe o nome.";
  if (healthWithoutConsent(student, saved))
    return "Marque que o cliente autorizou guardar os dados de saúde antes de preenchê-los.";
  if (!fits((s) => s.name.length, LIMITS.shortText))
    return `O nome passou de ${formatCount(LIMITS.shortText)} caracteres.`;
  if (!fits((s) => s.phone.length, LIMITS.phone))
    return `O telefone passou de ${formatCount(LIMITS.phone)} caracteres.`;
  if (!kept((s) => s.birthDate) && student.birthDate !== null && !isValidDateKey(student.birthDate))
    return "Informe uma data de nascimento válida.";
  if (!kept((s) => s.startedAt) && !isValidDateKey(student.startedAt))
    return "Informe uma data de início válida.";
  if (!fits((s) => s.health.emergencyContact.length, LIMITS.shortText))
    return `O contato de emergência passou de ${formatCount(LIMITS.shortText)} caracteres.`;
  if (LONG_TEXTS.some((text) => !fits((s) => text(s).length, LIMITS.longText)))
    return `Um dos textos da ficha passou de ${formatCount(LIMITS.longText)} caracteres. Encurte antes de salvar.`;
  if (!fits((s) => s.evolution.length, LIMITS.evolutionNotes))
    return `A ficha passou do limite de ${formatCount(LIMITS.evolutionNotes)} notas de evolução. Remova as mais antigas antes de salvar.`;
  const savedNotes = new Map(saved?.evolution.map((note) => [note.id, note.text.length]));
  const noteFits = (note: Student["evolution"][number]) =>
    note.text.length <= LIMITS.noteText || note.text.length <= (savedNotes.get(note.id) ?? 0);
  if (!student.evolution.every(noteFits))
    return `Uma nota de evolução passou de ${formatCount(LIMITS.noteText)} caracteres. Encurte antes de salvar.`;
  if (!fits((s) => s.slotIds.length, LIMITS.slotsPerStudent))
    return `A ficha passou do limite de ${LIMITS.slotsPerStudent} horários fixos.`;
  const fee = student.monthlyFee;
  if (fee && !kept((s) => s.monthlyFee)) {
    if (fee.planId === null && fee.customAmount === null)
      return "Escolha um plano ou informe o valor da mensalidade.";
    if (
      fee.customAmount !== null &&
      (!Number.isFinite(fee.customAmount) || fee.customAmount < 0)
    )
      return "Informe um valor de mensalidade válido.";
    if (fee.customAmount !== null && fee.customAmount > LIMITS.amount) return AMOUNT_TOO_HIGH;
    if (fee.customAmount !== null && !hasCents(fee.customAmount)) return AMOUNT_DECIMALS;
    if (!Number.isInteger(fee.dueDay) || fee.dueDay < 1 || fee.dueDay > 31)
      return "O dia de vencimento deve estar entre 1 e 31.";
  }
  return null;
};

/**
 * A data de saída de quem fica inativo. Só a tela exige: uma aba aberta antes do campo
 * existir ainda inativa sem ela, e a ficha fica como as inativadas antes dele.
 */
const validateExit = (student: Student, today: DateKey, saved?: Student): string | null => {
  if (student.active) return null;
  const exit = exitOf(student);
  if (saved && !saved.active && exit === exitOf(saved) && student.startedAt === saved.startedAt) return null;
  if (exit === null) return saved && !saved.active && exitOf(saved) === null ? null : "Informe a data de saída.";
  if (!isValidDateKey(exit)) return "Informe uma data de saída válida.";
  if (exit < student.startedAt) return "A data de saída não pode ser antes da data de início.";
  return exit > latestExit(student, today) ? "A data de saída não pode ser depois de hoje." : null;
};

/**
 * Devolve a mensagem de erro, ou `null` se a ficha pode ser salva. `saved` é a
 * ficha como estava ao abrir (veja `validateStudentFields`).
 */
export const validateStudent = (
  student: Student,
  plans: Plan[],
  saved?: Student,
  today: DateKey = todayKey(),
): string | null => {
  const fee = student.monthlyFee;
  if (student.name.trim() && fee?.planId != null && !findPlan(fee.planId, plans))
    return "O plano escolhido não existe mais. Escolha outro.";
  return validateStudentFields(student, saved) ?? validateExit(student, today, saved);
};

/** Alunos ativos matriculados no horário. */
export const studentsInSlot = <S extends Pick<Student, "active" | "slotIds">>(
  slotId: string,
  students: S[],
): S[] => students.filter((s) => s.active && s.slotIds.includes(slotId));

export const slotHasVacancy = (
  slotId: string,
  students: Student[],
  capacity: number = DEFAULT_SETTINGS.capacity,
): boolean => studentsInSlot(slotId, students).length < capacity;

/** Iniciais para o avatar: primeira e última palavra do nome. */
export const initialsOf = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
};

export const sortStudents =(students: Student[]): Student[] =>
  [...students].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

/** Remove um horário da ficha de todos os alunos (ao excluir o horário). */
export const removeSlotFromStudents = (
  students: Student[],
  slotId: string,
): Student[] =>
  students.map((s) =>
    s.slotIds.includes(slotId)
      ? { ...s, slotIds: s.slotIds.filter((id) => id !== slotId) }
      : s,
  );

/** Link do WhatsApp (`wa.me`) para um telefone brasileiro, ou `null` se inválido. */
export const whatsappLink = (phone: string): string | null => {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) return null;
  const full =
    digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${full}`;
};
