"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ClientVisits } from "@/components/client-visits";
import { DueReturns } from "@/components/due-returns";
import { EmptyState } from "@/components/empty-state";
import { InactiveStudents } from "@/components/inactive-students";
import { Field } from "@/components/field";
import { BUTTON_PRIMARY, CARD, INPUT_CLASS } from "@/components/form-styles";
import { PaymentToolbar } from "@/components/payment-toolbar";
import { StudentForm } from "@/components/student-form";
import { StudentRow } from "@/components/student-row";
import { formatStanding, upcomingTextOf } from "@/lib/appointments";
import { countOf, hasModule } from "@/lib/business";
import { cn } from "@/lib/cn";
import { useHoldReload, useKeptState, useMarkDraft, useStudio } from "@/hooks/use-studio";
import { useStudioToday } from "@/hooks/use-studio-today";
import { creditBalance } from "@/lib/credits";
import { todayKey } from "@/lib/dates";
import { deletionText } from "@/lib/deletion";
import { exportFileName, studentRecordText } from "@/lib/export";
import { newId } from "@/lib/ids";
import { ACCOUNT_LIMITS, accountLimitText } from "@/lib/limits";
import { findPayment, isBilledIn, monthOf, paymentStatus, summarizeMonth } from "@/lib/payments";
import { newRecordText, recordChangeText } from "@/lib/open-months";
import { SITE_NAME } from "@/lib/site";
import { inactiveStudents } from "@/lib/retention";
import { dueReturns, dueReturnText } from "@/lib/returns";
import { createEmptyStudent } from "@/lib/students";
import { foldText } from "@/lib/text";
import type { Student } from "@/types/pilates";

export const StudentsScreen = () => {
  const {
    ready,
    slots,
    students,
    bookings,
    payments,
    saveStudent,
    removeStudent,
    payMonth,
    undoMonth,
    endStanding,
    plans,
    settings,
    business,
    services,
    professionals,
    appointments,
    standings,
  } = useStudio();
  /** Os horários fixos de alguém na agenda por serviço, já em texto; `undefined` na grade. */
  const weeklyOf = (studentId: string) =>
    settings.agenda === "service"
      ? standings
          .filter((s) => s.studentId === studentId)
          .map((s) => ({ id: s.id, text: formatStanding(s, professionals, services) }))
      : undefined;
  const today = useStudioToday(settings.timeZone);
  const [creating, setCreating] = useKeptState<Student | null>("record", "creating", null);
  const [selectedId, setSelectedId] = useKeptState<string | null>("record", "selectedId", null);
  const [query, setQuery] = useState("");
  const [pickedMonth, setPickedMonth] = useState<string | null>(null);
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  /** O aviso de inativos fica na tela depois de apagar a última ficha dele, para o foco não se perder. */
  const [cleaningUp, setCleaningUp] = useState(false);
  const inactive = today ? inactiveStudents(students, [...bookings, ...appointments], payments, today) : [];

  const due =
    today && hasModule(business, "return") ? dueReturns({ students, appointments, standings, services }, today) : [];
  const month = pickedMonth ?? (today ? monthOf(today) : null);
  const current =
    creating ?? students.find((student) => student.id === selectedId) ?? null;
  useHoldReload("record", current !== null);
  const markDraft = useMarkDraft("record");

  /** Aviso do que acabou de acontecer (ficha salva ou excluída), lido pelo leitor de tela. */
  const [notice, setNotice] = useState("");
  const listRef = useRef<HTMLUListElement>(null);

  // O servidor não sabe o ramo e põe "Fichas" na aba; aqui ela ganha o nome da aba do app
  // ("Alunos", "Pacientes", "Clientes").
  useEffect(() => {
    document.title = `${business.client.Many} | ${SITE_NAME}`;
  }, [business.client.Many]);
  const newButtonRef = useRef<HTMLButtonElement>(null);

  /**
   * Volta para a lista. A ficha some junto com o botão focado: o foco volta para o aluno
   * na lista (ou para "Novo aluno", se ele saiu da lista ou era uma ficha nova).
   */
  const close = (message = "") => {
    const studentId = creating ? null : selectedId;
    flushSync(() => {
      setCreating(null);
      setSelectedId(null);
      setNotice(message);
    });
    const row = studentId
      ? listRef.current?.querySelector<HTMLElement>(`[data-student="${studentId}"]`)
      : null;
    (row ?? newButtonRef.current)?.focus();
  };

  // A conta cheia não abre uma ficha nova que o servidor recusaria.
  const [full, setFull] = useState(false);
  const startCreating = () => {
    if (students.length >= ACCOUNT_LIMITS.students) {
      setFull(true);
      return;
    }
    setCreating(createEmptyStudent(newId(), todayKey(settings.timeZone)));
  };

  const statusOf = (student: Student) =>
    month && today
      ? paymentStatus(student, month, payments, today)
      : "not-billed";

  const visible = students.filter((student) => {
    if (!foldText(student.name).includes(foldText(query.trim())))
      return false;
    if (!onlyUnpaid) return true;
    const status = statusOf(student);
    return status === "pending" || status === "overdue";
  });

  const filtering = query.trim() !== "" || onlyUnpaid;
  // a busca e o filtro dizem quantos acharam; um aviso de ação (salvou, excluiu) vem antes
  const announcement =
    notice ||
    (ready && filtering && students.length > 0
      ? visible.length === 0
        ? onlyUnpaid && !query.trim()
          ? "Nenhuma mensalidade pendente neste mês."
          : `Nenhum ${business.client.one} encontrado.`
        : `${countOf(visible.length, business.client)} na lista.`
      : "");
  // a região existe nas duas telas (lista e ficha), para o aviso ser lido ao voltar
  const status = (
    <p role="status" className="sr-only">
      {announcement}
    </p>
  );

  if (current) {
    const late = due.find((d) => d.student.id === current.id);
    return (
      <main>
        {status}
        <StudentForm
          key={current.id}
          initial={current}
          isNew={creating !== null}
          slots={slots}
          plans={plans}
          settings={settings}
          students={students}
          weekly={weeklyOf(current.id)}
          onEndWeekly={(standingId) => {
            endStanding(standingId);
            setNotice(`Horário fixo de ${current.name} encerrado.`);
          }}
          marked={today ? upcomingTextOf(current.id, { bookings, appointments }, today) : []}
          changeText={(draft) =>
            !today
              ? null
              : creating
                ? newRecordText(draft, plans, today)
                : recordChangeText(current, draft, plans, payments, today)
          }
          deletionText={deletionText(current.id, { payments, bookings, appointments }, business)}
          onDraft={markDraft}
          notice={late ? { title: "Hora de voltar", text: dueReturnText(late) } : null}
          history={settings.agenda === "service" && !creating ? <ClientVisits student={current} /> : null}
          credits={creditBalance(current.id, bookings)}
          onSave={(student) => {
            const problem = saveStudent(student);
            if (!problem) close(`Ficha de ${student.name} salva.`);
            return problem;
          }}
          onCancel={() => close()}
          onDelete={(studentId) => {
            removeStudent(studentId);
            close(`Ficha de ${current.name} excluída.`);
          }}
          exportRecord={(student) => {
            const exportedAt = todayKey(settings.timeZone);
            return {
              name: exportFileName(["ficha", student.name], exportedAt, "txt"),
              content: studentRecordText(student, {
                business,
                state: { slots, plans, bookings, payments, settings, services, professionals, appointments, standings },
                exportedAt,
                siteName: SITE_NAME,
              }),
              type: "text/plain;charset=utf-8",
            };
          }}
        />
      </main>
    );
  }

  return (
    <main className="flex flex-col gap-6">
      {status}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">{business.client.Many}</h1>
          <p className="text-muted">Fichas, horários fixos e mensalidades.</p>
        </div>
        <button ref={newButtonRef} type="button" className={BUTTON_PRIMARY} onClick={startCreating}>
          Novo {business.client.one}
        </button>
      </header>
      {full && students.length >= ACCOUNT_LIMITS.students ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger-soft-fg">
          {accountLimitText(ACCOUNT_LIMITS.students, business.client.many)}
        </p>
      ) : null}
      {hasModule(business, "healthRecord") ? (
        <p className="rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn-soft-fg">
          As fichas têm dados de saúde, que a LGPD trata como sensíveis. Use uma senha forte, saia da conta em
          aparelhos de outras pessoas e peça o{" "}
          <Link href="/termos/consentimento" className="font-medium underline underline-offset-2">
            termo de consentimento
          </Link>{" "}
          de cada {business.client.one}.
        </p>
      ) : null}

      {inactive.length > 0 || cleaningUp ? (
        <InactiveStudents
          inactive={inactive}
          business={business}
          deletionText={(studentId) => deletionText(studentId, { payments, bookings, appointments }, business)}
          onOpen={setSelectedId}
          onDelete={(studentId) => {
            const name = students.find((student) => student.id === studentId)?.name ?? "";
            setCleaningUp(true);
            removeStudent(studentId);
            setNotice(`Ficha de ${name} excluída.`);
          }}
        />
      ) : null}

      {due.length > 0 ? <DueReturns due={due} business={business} onOpen={setSelectedId} /> : null}

      {month && today ? (
        <PaymentToolbar
          month={month}
          summary={summarizeMonth(students, plans, month, payments, today)}
          onlyUnpaid={onlyUnpaid}
          onMonthChange={setPickedMonth}
          onOnlyUnpaidChange={(value) => {
            setOnlyUnpaid(value);
            setNotice("");
          }}
        />
      ) : null}

      {students.length > 0 ? (
        <Field label="Buscar por nome">
          <input
            type="search"
            className={INPUT_CLASS}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setNotice("");
            }}
          />
        </Field>
      ) : null}

      {!ready ? null : students.length === 0 ? (
        <EmptyState title={`Nenhum ${business.client.one} cadastrado ainda.`}>
          Toque em “Novo {business.client.one}” para criar a primeira ficha.
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState
          title={
            onlyUnpaid && !query.trim()
              ? "Nenhuma mensalidade pendente neste mês."
              : `Nenhum ${business.client.one} encontrado.`
          }
        />
      ) : (
        <ul ref={listRef} className={cn(CARD, "flex flex-col divide-y divide-line p-1.5")}>
          {visible.map((student) => {
            const status = statusOf(student);
            return (
              <StudentRow
                key={student.id}
                student={student}
                slots={slots}
                plans={plans}
                weekly={weeklyOf(student.id)?.map((w) => w.text)}
                due={due.some((d) => d.student.id === student.id)}
                credits={hasModule(business, "makeup") ? creditBalance(student.id, bookings) : 0}
                status={status}
                month={month}
                today={today}
                payment={month ? findPayment(payments, student.id, month) : null}
                onOpen={() => setSelectedId(student.id)}
                payments={
                  month && isBilledIn(student, month)
                    ? {
                        pay: (receipt) => {
                          const problem = payMonth(student.id, month, receipt);
                          if (!problem) setNotice(`Mensalidade de ${student.name} marcada como paga.`);
                          return problem;
                        },
                        undo: () => {
                          undoMonth(student.id, month);
                          setNotice(`Pagamento de ${student.name} desfeito.`);
                        },
                      }
                    : null
                }
              />
            );
          })}
        </ul>
      )}
    </main>
  );
};
