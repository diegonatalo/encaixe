import { paymentKey, type StudioChanges } from "@/lib/studio-changes";

/**
 * The students and slots a batch starts pointing to: a new booking or payment,
 * a booking moved to another student or slot, a slot added to a record. Another
 * device may have deleted them after this screen loaded, and the tables have no
 * foreign keys between them (past bookings outlive a deleted slot), so the server
 * checks that they still exist. References the batch only keeps (as they were in
 * `before`) are not checked: an old record stays editable.
 */
export const newReferences = ({ upsert, before }: StudioChanges) => {
  const studentIds = new Set<string>();
  const slotIds = new Set<string>();
  const professionalIds = new Set<string>();
  const serviceIds = new Set<string>();
  const standingIds = new Set<string>();
  const bookingsBefore = new Map(before.bookings.map((b) => [b.id, b]));
  for (const booking of upsert.bookings) {
    const was = bookingsBefore.get(booking.id);
    if (booking.studentId && booking.studentId !== was?.studentId) studentIds.add(booking.studentId);
    if (booking.slotId !== was?.slotId) slotIds.add(booking.slotId);
  }
  const paymentsBefore = new Set(before.payments.map(paymentKey));
  for (const payment of upsert.payments)
    if (!paymentsBefore.has(paymentKey(payment))) studentIds.add(payment.studentId);
  const studentsBefore = new Map(before.students.map((s) => [s.id, s]));
  for (const student of upsert.students) {
    const had = new Set(studentsBefore.get(student.id)?.slotIds ?? []);
    for (const id of student.slotIds) if (!had.has(id)) slotIds.add(id);
  }
  const appointmentsBefore = new Map(before.appointments.map((a) => [a.id, a]));
  for (const a of upsert.appointments) {
    const was = appointmentsBefore.get(a.id);
    if (a.studentId && a.studentId !== was?.studentId) studentIds.add(a.studentId);
    if (a.professionalId !== was?.professionalId) professionalIds.add(a.professionalId);
    if (a.standingId && a.standingId !== was?.standingId) standingIds.add(a.standingId);
  }
  const standingsBefore = new Map(before.standings.map((s) => [s.id, s]));
  for (const s of upsert.standings) {
    const was = standingsBefore.get(s.id);
    if (s.studentId !== was?.studentId) studentIds.add(s.studentId);
    if (s.professionalId !== was?.professionalId) professionalIds.add(s.professionalId);
    if (s.serviceId !== was?.serviceId) serviceIds.add(s.serviceId);
  }
  const queueBefore = new Map(before.queue.map((q) => [q.id, q]));
  for (const q of upsert.queue) {
    const was = queueBefore.get(q.id);
    if (q.studentId && q.studentId !== was?.studentId) studentIds.add(q.studentId);
    if (q.professionalId && q.professionalId !== was?.professionalId) professionalIds.add(q.professionalId);
    if (q.serviceId !== was?.serviceId) serviceIds.add(q.serviceId);
  }
  const plansBefore = new Map(before.plans.map((p) => [p.id, p]));
  for (const { id, club } of upsert.plans)
    if (club && club.serviceId !== plansBefore.get(id)?.club?.serviceId) serviceIds.add(club.serviceId);
  // what the batch itself creates exists after it
  for (const student of upsert.students) studentIds.delete(student.id);
  for (const slot of upsert.slots) slotIds.delete(slot.id);
  for (const professional of upsert.professionals) professionalIds.delete(professional.id);
  for (const service of upsert.services) serviceIds.delete(service.id);
  for (const standing of upsert.standings) standingIds.delete(standing.id);
  return {
    studentIds: [...studentIds],
    slotIds: [...slotIds],
    professionalIds: [...professionalIds],
    serviceIds: [...serviceIds],
    standingIds: [...standingIds],
  };
};
