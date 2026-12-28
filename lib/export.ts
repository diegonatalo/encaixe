import { formatStanding } from "@/lib/appointments";
import { formatVisitPayment } from "@/lib/cash";
import { recordFieldsOf, type BusinessConfig } from "@/lib/business";
import { formatDateBr } from "@/lib/dates";
import { formatCurrency, formatMonth } from "@/lib/payments";
import { feeAmount, findPlan } from "@/lib/plans";
import { formatSlot } from "@/lib/slots";
import type { StudioState } from "@/lib/studio-changes";
import { foldText } from "@/lib/text";
import type { Booking, BookingStatus, DateKey, Student } from "@/types/pilates";

/*
 * Direitos do titular (LGPD, art. 18): o dono da conta baixa os dados da conta e do
 * app (portabilidade), e o profissional entrega ao cliente uma cópia da ficha (acesso).
 * Tudo é montado no navegador, com os dados que a tela já tem: nada passa por URL nem log.
 */

/** Versão do formato do arquivo de "Baixar meus dados". */
export const EXPORT_VERSION = 1;

export type AccountExport = {
  app: "agendamento-pilates";
  version: typeof EXPORT_VERSION;
  exportedAt: DateKey;
  account: { name: string; email: string };
} & StudioState;

/** O nome, o e-mail e todas as tabelas do estúdio (as sessões e os limites de uso não vão no arquivo). */
export const accountExport = (
  account: { name: string; email: string },
  state: StudioState,
  exportedAt: DateKey,
): AccountExport => ({
  app: "agendamento-pilates",
  version: EXPORT_VERSION,
  exportedAt,
  account: { name: account.name, email: account.email },
  settings: state.settings,
  plans: state.plans,
  slots: state.slots,
  students: state.students,
  bookings: state.bookings,
  blockedPeriods: state.blockedPeriods,
  payments: state.payments,
  services: state.services,
  professionals: state.professionals,
  appointments: state.appointments,
  standings: state.standings,
  queue: state.queue,
});

/** Nome de arquivo sem acento nem espaço: "ficha-ana-souza-2026-12-10.txt". */
export const exportFileName = (parts: string[], date: DateKey, extension: string): string => {
  const slug = foldText(parts.join(" "))
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug || "ficha"}-${date}.${extension}`;
};

const STATUS_LABELS: Record<BookingStatus, string> = {
  scheduled: "marcada",
  present: "presente",
  absent: "faltou",
  cancelled: "desmarcada",
};

const VISIT_LABELS: Record<BookingStatus, string> = { ...STATUS_LABELS, scheduled: "marcado", cancelled: "desmarcado" };

const KIND_LABELS: Record<Booking["kind"], string> = { regular: "", makeup: " (reposição)", trial: "" };

export type StudentRecordContext = {
  business: BusinessConfig;
  state: Pick<StudioState, "slots" | "plans" | "bookings" | "payments" | "settings"> &
    Partial<Pick<StudioState, "services" | "professionals" | "appointments" | "standings">>;
  exportedAt: DateKey;
  siteName: string;
};

/**
 * A ficha de um cliente em texto simples, para entregar a ele quando pedir (acesso aos
 * próprios dados). Leva só o que é dele: a ficha, os horários, as presenças e os pagamentos.
 * Os campos preenchidos quando a conta usava outro ramo vão também (`recordFieldsOf`).
 */
export const studentRecordText = (student: Student, { business, state, exportedAt, siteName }: StudentRecordContext): string => {
  const lines: string[] = [];
  const section = (title: string) => lines.push("", title.toUpperCase());
  const field = (label: string, value: string) => lines.push(`${label}: ${value.trim() || "—"}`);
  const { record, emergencyContact, goals } = recordFieldsOf(business, student);

  lines.push(`Ficha de ${student.name}`, `Exportada do ${siteName} em ${formatDateBr(exportedAt)}`);

  section("Dados básicos");
  field("Nome", student.name);
  field("Telefone", student.phone);
  field("Data de nascimento", student.birthDate ? formatDateBr(student.birthDate) : "");
  field(`${business.client.One} desde`, formatDateBr(student.startedAt));
  field("Situação", student.active ? "ativo" : "inativo");
  for (const { from, to } of student.pauses)
    field("Período parado", `${formatDateBr(from)} a ${to ? formatDateBr(to) : "hoje"}`);
  if (emergencyContact) field(emergencyContact.label, student.health.emergencyContact);

  section("Horários fixos");
  const slots = state.slots.filter((slot) => student.slotIds.includes(slot.id));
  const standings = (state.standings ?? []).filter((s) => s.studentId === student.id);
  if (slots.length + standings.length === 0) lines.push("Nenhum");
  for (const slot of slots) lines.push(`- ${formatSlot(slot, state.settings.sessionMinutes)}`);
  for (const s of standings)
    lines.push(`- ${formatStanding(s, state.professionals ?? [], state.services ?? [])}, desde ${formatDateBr(s.since)}`);

  if (record) {
    section(record.legend);
    for (const key of ["injuries", "surgeries", "restrictions"] as const) {
      const label = record[key]?.label;
      if (label) field(label, student.health[key]);
    }
    if (record.clearance) field(record.clearance, student.health.medicalClearance ? "sim" : "não");
    field(
      "Consentimento para guardar estes dados",
      student.healthConsentAt ? `registrado em ${formatDateBr(student.healthConsentAt)}` : "não registrado",
    );
  }

  section(business.attention.legend);
  field(business.attention.label, student.attention);
  if (goals) field(goals.label, student.goals);

  section(business.evolution.legend);
  if (student.evolution.length === 0) lines.push("Nenhuma");
  for (const note of student.evolution) lines.push(`- ${formatDateBr(note.date)}: ${note.text}`);

  section("Mensalidade");
  const fee = student.monthlyFee;
  if (!fee) lines.push("Não cobrada");
  else {
    const plan = findPlan(fee.planId, state.plans);
    const amount = feeAmount(fee, state.plans);
    field("Plano", plan?.name ?? "valor combinado");
    if (plan?.club) field("Atendimentos incluídos por mês", String(plan.club.visits));
    field("Valor", amount === null ? "" : formatCurrency(amount));
    field("Dia de vencimento", String(fee.dueDay));
  }
  const payments = state.payments
    .filter((p) => p.studentId === student.id)
    .sort((a, b) => a.month.localeCompare(b.month));
  for (const p of payments)
    lines.push(
      `- ${formatMonth(p.month)}: ${p.paid ? `pago${p.paidAt ? ` em ${formatDateBr(p.paidAt)}` : ""}` : "não pago"} (${formatCurrency(p.amount)})`,
    );

  section("Agenda");
  const bookings = state.bookings
    .filter((b) => b.studentId === student.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  const visits = (state.appointments ?? [])
    .filter((a) => a.studentId === student.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  if (bookings.length + visits.length === 0) lines.push("Nenhuma");
  for (const b of bookings) lines.push(`- ${formatDateBr(b.date)}: ${STATUS_LABELS[b.status]}${KIND_LABELS[b.kind]}`);
  for (const a of visits)
    lines.push(
      `- ${formatDateBr(a.date)} às ${a.start}: ${a.serviceName} (${formatCurrency(a.price)}), ${VISIT_LABELS[a.status]}${a.payment ? `, pago: ${formatVisitPayment(a.payment)}` : ""}`,
    );

  return `${lines.join("\n")}\n`;
};
