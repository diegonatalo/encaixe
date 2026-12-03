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
  // what the batch itself creates exists after it
  for (const student of upsert.students) studentIds.delete(student.id);
  for (const slot of upsert.slots) slotIds.delete(slot.id);
  return { studentIds: [...studentIds], slotIds: [...slotIds] };
};
