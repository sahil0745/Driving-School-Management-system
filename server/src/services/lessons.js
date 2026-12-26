/** Lesson balance, always derived from the booking ledger so it can never drift. */
export function lessonBalance(enrollment) {
  const b = enrollment.bookings;
  const total = enrollment.lessonsIncluded + enrollment.extraLessons;
  const completed = enrollment.carriedLessons + b.filter((x) => x.status === 'COMPLETED').length;
  const used = enrollment.carriedLessons + b.filter((x) => x.countsAsUsed).length;
  const scheduled = b.filter((x) => x.status === 'SCHEDULED' || x.status === 'IN_PROGRESS').length;
  const missed = b.filter((x) => x.status === 'NO_SHOW' || x.status === 'LATE_CANCELLED').length;
  const attended = b.filter((x) => x.status === 'COMPLETED').length;
  return {
    total, completed, used, scheduled, missed,
    remaining: total - used, bookable: Math.max(0, total - used - scheduled),
    percent: total ? Math.min(100, Math.round((completed / total) * 100)) : 0,
    attendancePercent: attended + missed ? Math.round((attended / (attended + missed)) * 100) : null,
  };
}
export const balanceInclude = { bookings: { select: { status: true, countsAsUsed: true } } };
