import { db } from '../lib/db.js';
import { addDays, asDate, dayRange, daysUntil, dateStr, fromLocal, monthStart, addMonths, today, toLocal, HOUR } from '../lib/time.js';

const n = (v) => Number(v ?? 0);
const net = `CASE WHEN "kind" = 'REFUND' THEN -"amountPaise" ELSE "amountPaise" END`;

export async function revenueBetween(from, to) {
  const [r] = await db.$queryRawUnsafe(`SELECT COALESCE(SUM(${net}), 0)::bigint AS total FROM "Payment" WHERE "paidAt" >= $1 AND "paidAt" < $2`, from, to);
  return n(r.total);
}

/** Enrolments with money still owed, largest first. */
export async function outstandingAccounts(limit = 1000) {
  const rows = await db.$queryRaw`
    SELECT e.id AS "enrollmentId", l.id AS "learnerId", u.name, u.phone, c.name AS course,
           (ch.total - COALESCE(p.total, 0))::bigint AS "outstandingPaise"
    FROM "Enrollment" e
    JOIN "Learner" l ON l.id = e."learnerId" JOIN "User" u ON u.id = l."userId" JOIN "Course" c ON c.id = e."courseId"
    JOIN (SELECT "enrollmentId", SUM("amountPaise") AS total FROM "Charge" GROUP BY 1) ch ON ch."enrollmentId" = e.id
    LEFT JOIN (SELECT "enrollmentId", SUM(CASE WHEN "kind" = 'REFUND' THEN -"amountPaise" ELSE "amountPaise" END) AS total FROM "Payment" GROUP BY 1) p ON p."enrollmentId" = e.id
    WHERE ch.total - COALESCE(p.total, 0) > 0
    ORDER BY 6 DESC LIMIT ${limit}`;
  return rows.map((r) => ({ ...r, outstandingPaise: n(r.outstandingPaise) }));
}

export async function operationalMetrics() {
  const day = dayRange(today());
  const month = { gte: fromLocal(monthStart()) };
  const now = new Date();
  const [learners, newEnquiries, enquiries, converted, activeEnrolments, todays, upcoming, instructors, onLeave, vehicles, tests, licences, attempts, followUps, trials, enquiryByStatus, bySource] = await Promise.all([
    db.learner.count({ where: { user: { isActive: true } } }),
    db.enquiry.count({ where: { status: 'NEW' } }),
    db.enquiry.count(),
    db.enquiry.count({ where: { status: 'CONVERTED' } }),
    db.enrollment.count({ where: { status: 'ACTIVE' } }),
    db.booking.groupBy({ by: ['status'], where: { startAt: day }, _count: true }),
    db.booking.count({ where: { status: 'SCHEDULED', startAt: { gt: now } } }),
    db.instructor.count({ where: { user: { isActive: true } } }),
    db.instructorLeave.findMany({ where: { status: 'APPROVED', startAt: { lte: now }, endAt: { gt: now } }, distinct: ['instructorId'], select: { instructorId: true } }),
    db.vehicle.groupBy({ by: ['status'], _count: true }),
    db.rTOAppointment.findMany({ where: { status: { in: ['REQUESTED', 'CONFIRMED'] }, appointmentAt: { gte: day.gte } }, orderBy: { appointmentAt: 'asc' }, take: 8, include: { licence: { include: { learner: { include: { user: { select: { name: true } } } } } } } }),
    db.learnerLicence.findMany({ where: { status: { not: 'PASSED' }, expiryDate: { gte: asDate(addDays(today(), -30)), lte: asDate(addDays(today(), 30)) } }, orderBy: { expiryDate: 'asc' }, take: 10, include: { learner: { include: { user: { select: { name: true } } } } } }),
    db.rTOAppointment.groupBy({ by: ['result'], where: { attemptNumber: 1, result: { in: ['PASSED', 'FAILED'] } }, _count: true }),
    db.enquiry.findMany({ where: { followUpDate: { lte: asDate(today()) }, status: { notIn: ['CONVERTED', 'LOST'] } }, orderBy: { followUpDate: 'asc' }, take: 10, select: { id: true, name: true, phone: true, status: true, followUpDate: true } }),
    db.enquiry.count({ where: { status: 'TRIAL_SCHEDULED' } }),
    db.enquiry.groupBy({ by: ['status'], _count: true }),
    db.enquiry.groupBy({ by: ['source', 'status'], _count: true }),
  ]);
  const vehicleCount = Object.fromEntries(vehicles.map((v) => [v.status, v._count]));
  const passed = attempts.find((a) => a.result === 'PASSED')?._count ?? 0;
  const tried = attempts.reduce((t, a) => t + a._count, 0);
  const sources = Object.values(bySource.reduce((acc, r) => {
    const s = (acc[r.source] ??= { source: r.source, total: 0, converted: 0 });
    s.total += r._count;
    if (r.status === 'CONVERTED') s.converted += r._count;
    return acc;
  }, {}));
  return {
    learners, newEnquiries, activeEnrolments, trials,
    conversion: { total: enquiries, converted, percent: enquiries ? Math.round((converted / enquiries) * 100) : 0 },
    enquiryByStatus: Object.fromEntries(enquiryByStatus.map((r) => [r.status, r._count])), sources,
    today: Object.fromEntries(todays.map((r) => [r.status, r._count])), todayTotal: todays.reduce((t, r) => t + r._count, 0), upcoming,
    instructors: { total: instructors, available: instructors - onLeave.length },
    vehicles: { active: vehicleCount.ACTIVE ?? 0, maintenance: vehicleCount.MAINTENANCE ?? 0, breakdown: vehicleCount.BREAKDOWN ?? 0 },
    firstAttempt: { tried, passed, percent: tried ? Math.round((passed / tried) * 100) : null },
    upcomingTests: tests.map((t) => ({ id: t.id, learnerId: t.licence.learnerId, name: t.licence.learner.user.name, appointmentAt: t.appointmentAt, status: t.status })),
    expiringLicences: licences.map((l) => ({ learnerId: l.learnerId, name: l.learner.user.name, expiryDate: dateStr(l.expiryDate), days: daysUntil(dateStr(l.expiryDate)) })),
    followUps: followUps.map((f) => ({ ...f, followUpDate: dateStr(f.followUpDate) })),
    month,
  };
}

/** Share of rostered shift time spent on lessons over the last 7 days. */
export async function instructorUtilisation() {
  const from = fromLocal(addDays(today(), -7));
  const to = fromLocal(today());
  const rows = await db.instructor.findMany({
    where: { user: { isActive: true } },
    include: { user: { select: { name: true } }, shifts: true, bookings: { where: { status: 'COMPLETED', startAt: { gte: from, lt: to } }, select: { startAt: true, endAt: true } } },
  });
  return rows.map((i) => {
    const rostered = i.shifts.reduce((t, s) => t + s.endMinute - s.startMinute, 0);
    const taught = i.bookings.reduce((t, b) => t + (b.endAt - b.startAt) / 60000, 0);
    return { id: i.id, name: i.user.name, lessons: i.bookings.length, percent: rostered ? Math.round((taught / rostered) * 100) : 0 };
  }).sort((a, b) => b.percent - a.percent);
}

export async function financeSummary() {
  const t = today();
  const end = dayRange(t).lt;
  const weekday = (toLocal(fromLocal(t)).weekday + 6) % 7; // weeks start on Monday
  const firstMonth = addMonths(monthStart(), -5);
  const [daily, weekly, monthly, outstanding, monthsIn, monthsOut, byCourse, byCategory, expenses, payouts, vehicleCosts] = await Promise.all([
    revenueBetween(dayRange(t).gte, end),
    revenueBetween(fromLocal(addDays(t, -weekday)), end),
    revenueBetween(fromLocal(monthStart()), end),
    outstandingAccounts(),
    db.$queryRawUnsafe(`SELECT to_char("paidAt" AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month, SUM(${net})::bigint AS total FROM "Payment" WHERE "paidAt" >= $1 GROUP BY 1`, fromLocal(firstMonth)),
    db.$queryRawUnsafe(`SELECT to_char("spentAt" AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month, SUM("amountPaise")::bigint AS total FROM "Expense" WHERE "spentAt" >= $1 GROUP BY 1`, fromLocal(firstMonth)),
    db.$queryRawUnsafe(`SELECT c.name AS course, SUM(CASE WHEN p."kind" = 'REFUND' THEN -p."amountPaise" ELSE p."amountPaise" END)::bigint AS total FROM "Payment" p JOIN "Enrollment" e ON e.id = p."enrollmentId" JOIN "Course" c ON c.id = e."courseId" GROUP BY 1 ORDER BY 2 DESC`),
    db.charge.groupBy({ by: ['category'], _sum: { amountPaise: true }, where: { createdAt: { gte: fromLocal(monthStart()) } } }),
    db.expense.groupBy({ by: ['category'], _sum: { amountPaise: true }, where: { spentAt: { gte: fromLocal(monthStart()), lt: end } } }),
    db.instructorPayout.groupBy({ by: ['status'], _sum: { amountPaise: true } }),
    db.$queryRaw`SELECT v.id, v."registrationNumber", v.model, v.type::text, COALESCE(SUM(x."amountPaise"), 0)::bigint AS total,
      COALESCE(SUM(x."amountPaise") FILTER (WHERE x.category = 'FUEL'), 0)::bigint AS fuel, COALESCE(SUM(x."amountPaise") FILTER (WHERE x.category = 'MAINTENANCE'), 0)::bigint AS maintenance
      FROM "Vehicle" v LEFT JOIN "Expense" x ON x."vehicleId" = v.id GROUP BY v.id ORDER BY 5 DESC`,
  ]);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(firstMonth, i).slice(0, 7));
  const pick = (rows, m) => n(rows.find((r) => r.month === m)?.total);
  const category = Object.fromEntries(byCategory.map((r) => [r.category, r._sum.amountPaise]));
  const expense = Object.fromEntries(expenses.map((r) => [r.category, r._sum.amountPaise]));
  const monthExpenses = Object.values(expense).reduce((a, b) => a + b, 0);
  const payout = Object.fromEntries(payouts.map((p) => [p.status, p._sum.amountPaise]));
  return {
    dailyPaise: daily, weeklyPaise: weekly, monthlyPaise: monthly, expensesPaise: monthExpenses, netPaise: monthly - monthExpenses,
    outstandingPaise: outstanding.reduce((a, r) => a + r.outstandingPaise, 0), outstandingCount: outstanding.length, topOutstanding: outstanding.slice(0, 8),
    trend: months.map((m) => ({ month: m, revenuePaise: pick(monthsIn, m), expensesPaise: pick(monthsOut, m) })),
    byCourse: byCourse.map((r) => ({ course: r.course, paise: n(r.total) })), chargesByCategory: category, expensesByCategory: expense,
    extraLessonPaise: category.ADDITIONAL_LESSON ?? 0, maintenancePaise: expense.MAINTENANCE ?? 0,
    payouts: { pendingPaise: payout.PENDING ?? 0, paidPaise: payout.PAID ?? 0 },
    vehicleCosts: vehicleCosts.map((v) => ({ ...v, total: n(v.total), fuel: n(v.fuel), maintenance: n(v.maintenance) })),
  };
}

/** Facts for the owner's daily report. The AI may explain these but never supplies them. */
export async function dailyFacts() {
  const day = dayRange(today());
  const [enquiries, enrolments, lessons, collected, outstanding, vehicles, tests, expiring] = await Promise.all([
    db.enquiry.count({ where: { createdAt: day } }),
    db.enrollment.count({ where: { createdAt: day } }),
    db.booking.groupBy({ by: ['status'], where: { startAt: day }, _count: true }),
    revenueBetween(day.gte, day.lt),
    outstandingAccounts(),
    db.vehicle.findMany({ where: { status: { in: ['BREAKDOWN', 'MAINTENANCE'] } }, select: { registrationNumber: true, status: true } }),
    db.rTOAppointment.count({ where: { status: { in: ['REQUESTED', 'CONFIRMED'] }, appointmentAt: { gte: new Date(), lt: new Date(Date.now() + 7 * 24 * HOUR) } } }),
    db.learnerLicence.count({ where: { status: { not: 'PASSED' }, expiryDate: { gte: asDate(today()), lte: asDate(addDays(today(), 30)) } } }),
  ]);
  const by = Object.fromEntries(lessons.map((l) => [l.status, l._count]));
  return {
    date: today(), newEnquiries: enquiries, enrolments, completedLessons: by.COMPLETED ?? 0, cancelledLessons: (by.CANCELLED ?? 0) + (by.LATE_CANCELLED ?? 0), noShows: by.NO_SHOW ?? 0,
    collectedPaise: collected, outstandingPaise: outstanding.reduce((a, r) => a + r.outstandingPaise, 0), outstandingAccounts: outstanding.length,
    vehiclesOffRoad: vehicles.map((v) => v.registrationNumber), rtoTestsNext7Days: tests, licencesExpiring30Days: expiring,
  };
}
