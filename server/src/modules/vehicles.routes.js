import { Router } from 'express';
import { z } from 'zod';
import { db, lockRow, transaction } from '../lib/db.js';
import { AppError, conflict, notFound, unprocessable } from '../lib/errors.js';
import { created, dateOnly, id, instant, ok, optText, paise, text, validate } from '../lib/http.js';
import { asDate, dateStr, daysUntil, formatInstant } from '../lib/time.js';
import { audit } from '../lib/audit.js';
import { can, has } from '../middleware/auth.js';
import { affectedBookings, reassignBooking, replacementOptions } from '../services/scheduling.js';
import { slimBooking } from '../services/progress.js';
import { emitEvent, notify, officeRecipient, officeUserIds } from '../services/events.js';

export const vehiclesRouter = Router();
const manage = can('vehicles.manage');
const day = dateOnly.nullish().transform((v) => (v === undefined ? undefined : v ? asDate(v) : null));
const body = z.object({
  registrationNumber: z.string().trim().toUpperCase().regex(/^[A-Z]{2}[ -]?\d{1,2}[ -]?[A-Z]{1,3}[ -]?\d{4}$/, 'Enter a registration like MH 12 AB 1234').transform((v) => v.replace(/[ -]/g, '').replace(/^([A-Z]{2})(\d{1,2})([A-Z]{1,3})(\d{4})$/, '$1 $2 $3 $4')),
  type: z.enum(['CAR', 'SCOOTER']), model: text(60), isDualControl: z.boolean().default(false), odometerKm: z.number().int().min(0).max(2_000_000).default(0),
  nextServiceDate: day, insuranceExpiry: day, pollutionExpiry: day, fitnessExpiry: day, assignedInstructorId: id.nullish(),
});

const deadlines = (v) => ['insuranceExpiry', 'pollutionExpiry', 'fitnessExpiry', 'nextServiceDate']
  .filter((k) => v[k]).map((k) => ({ kind: k, date: dateStr(v[k]), days: daysUntil(dateStr(v[k])) })).filter((d) => d.days <= 30).sort((a, b) => a.days - b.days);

vehiclesRouter.get('/', can('vehicles.view', 'vehicles.report'), async (_req, res) => {
  const rows = await db.vehicle.findMany({ orderBy: [{ type: 'asc' }, { registrationNumber: 'asc' }], include: { assignedInstructor: { select: { id: true, user: { select: { name: true } } } }, maintenance: { where: { status: { in: ['OPEN', 'SCHEDULED'] } }, orderBy: { startAt: 'asc' } }, _count: { select: { bookings: { where: { status: 'SCHEDULED', startAt: { gt: new Date() } } } } } } });
  ok(res, rows.map((v) => ({ ...v, deadlines: deadlines(v) })));
});
vehiclesRouter.post('/', manage, validate({ body }), async (req, res) => {
  created(res, await transaction(async (tx) => { const v = await tx.vehicle.create({ data: req.valid.body }); await audit(tx, req, 'vehicle.created', 'Vehicle', v.id); return v; }));
});
vehiclesRouter.get('/:id', can('vehicles.view'), async (req, res) => {
  const money = has(req.user, 'finance.view');
  const v = await db.vehicle.findUnique({ where: { id: req.params.id }, include: { assignedInstructor: { select: { id: true, user: { select: { name: true } } } }, documents: { orderBy: { expiryDate: 'desc' } }, maintenance: { orderBy: { startAt: 'desc' }, take: 50 }, fuel: { orderBy: { filledAt: 'desc' }, take: 50 }, fines: { orderBy: { occurredAt: 'desc' }, include: { instructor: { select: { user: { select: { name: true } } } } } } } });
  if (!v) throw notFound('Vehicle');
  const cost = money ? await db.expense.groupBy({ by: ['category'], where: { vehicleId: v.id }, _sum: { amountPaise: true } }) : null;
  ok(res, { ...v, deadlines: deadlines(v), costs: cost?.map((c) => ({ category: c.category, paise: c._sum.amountPaise })) });
});
vehiclesRouter.patch('/:id', manage, validate({ body: body.omit({ registrationNumber: true, type: true }).partial() }), async (req, res) => {
  ok(res, await transaction(async (tx) => { await audit(tx, req, 'vehicle.updated', 'Vehicle', req.params.id, req.valid.body); return tx.vehicle.update({ where: { id: req.params.id }, data: req.valid.body }); }));
});

/** Takes a vehicle off the road, or returns it. Future lessons are reported, never dropped. */
vehiclesRouter.post('/:id/status', manage, validate({ body: z.object({ status: z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']) }) }), async (req, res) => {
  const { status } = req.valid.body;
  ok(res, await transaction(async (tx) => {
    if (!(await lockRow(tx, 'Vehicle', req.params.id))) throw notFound('Vehicle');
    const affected = await affectedBookings(tx, req.params.id);
    if (status === 'INACTIVE' && affected.length) throw conflict(`${affected.length} upcoming lessons still use this vehicle. Reassign them first.`, 'HAS_LESSONS');
    if (status === 'ACTIVE') await tx.vehicleMaintenance.updateMany({ where: { vehicleId: req.params.id, status: 'OPEN' }, data: { status: 'DONE', endAt: new Date() } });
    await audit(tx, req, 'vehicle.status_changed', 'Vehicle', req.params.id, { status });
    const vehicle = await tx.vehicle.update({ where: { id: req.params.id }, data: { status } });
    return { vehicle, affected: status === 'ACTIVE' ? 0 : affected.length };
  }));
});

/** Breakdown: blocks the vehicle at once and queues the staff alert in the same transaction. */
vehiclesRouter.post('/:id/breakdown', can('vehicles.report'), validate({ body: z.object({ description: text(500) }) }), async (req, res) => {
  await transaction(async (tx) => {
    if (!(await lockRow(tx, 'Vehicle', req.params.id))) throw notFound('Vehicle');
    const v = await tx.vehicle.findUnique({ where: { id: req.params.id } });
    if (v.status === 'BREAKDOWN') throw conflict('This vehicle is already marked as broken down', 'ALREADY_REPORTED');
    if (v.status === 'INACTIVE') throw unprocessable('This vehicle is not in service', 'VEHICLE_INACTIVE');
    await tx.vehicle.update({ where: { id: v.id }, data: { status: 'BREAKDOWN' } });
    const record = await tx.vehicleMaintenance.create({ data: { vehicleId: v.id, kind: 'BREAKDOWN', description: req.valid.body.description, startAt: new Date(), reportedById: req.user.id } });
    const affected = await affectedBookings(tx, v.id);
    await emitEvent(tx, {
      type: 'vehicle.breakdown', key: `vehicle.breakdown:${record.id}`, recipient: await officeRecipient(tx),
      data: { vehicle_id: v.id, vehicle: `${v.model} (${v.registrationNumber})`, reported_by: req.user.name, description: req.valid.body.description, affected_count: affected.length, affected_lessons: affected.slice(0, 10).map((b) => `${formatInstant(b.startAt)}: ${b.learner.user.name} with ${b.instructor.user.name}`).join(' | ') || 'None' },
      inApp: { userIds: await officeUserIds(tx), title: `${v.registrationNumber} has broken down`, body: `${affected.length} upcoming lesson${affected.length === 1 ? ' needs' : 's need'} a replacement vehicle.` },
    });
    await audit(tx, req, 'vehicle.breakdown', 'Vehicle', v.id, { affected: affected.length });
  });
  created(res, { reported: true, affected: await db.booking.count({ where: { vehicleId: req.params.id, status: 'SCHEDULED', endAt: { gt: new Date() } } }) });
});

/** Non-blocking problem noticed by an instructor. */
vehiclesRouter.post('/:id/issues', can('vehicles.report'), validate({ body: z.object({ description: text(500) }) }), async (req, res) => {
  created(res, await transaction(async (tx) => {
    const v = await tx.vehicle.findUnique({ where: { id: req.params.id } });
    if (!v) throw notFound('Vehicle');
    await notify(tx, await officeUserIds(tx), `Issue reported on ${v.registrationNumber}`, `${req.user.name}: ${req.valid.body.description}`);
    return tx.vehicleMaintenance.create({ data: { vehicleId: v.id, kind: 'ISSUE_REPORT', description: req.valid.body.description, startAt: new Date(), reportedById: req.user.id } });
  }));
});

vehiclesRouter.get('/:id/affected', can('bookings.manage'), async (req, res) => ok(res, (await replacementOptions(req.params.id)).map(({ booking, options }) => ({ ...slimBooking(booking), learner: booking.learner.user.name, options }))));

/** Staff-confirmed bulk reassignment. Each lesson is validated and committed on its own. */
vehiclesRouter.post('/:id/reassign-affected', can('bookings.manage'), async (req, res) => {
  const results = [];
  for (const b of await affectedBookings(db, req.params.id)) {
    try {
      const updated = await reassignBooking(req.user, b.id, { reason: 'Vehicle unavailable' });
      results.push({ bookingId: b.id, learner: b.learner.user.name, startAt: b.startAt, ok: true, vehicle: updated.vehicle.registrationNumber });
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      results.push({ bookingId: b.id, learner: b.learner.user.name, startAt: b.startAt, ok: false, reason: e.message });
    }
  }
  ok(res, results);
});

// ───────────── Records. Costs post to the expense ledger once, via sourceKey. ─────────────
vehiclesRouter.post('/:id/maintenance', manage, validate({ body: z.object({ kind: z.enum(['SERVICE', 'REPAIR']), description: text(500), startAt: instant, endAt: instant }).refine((m) => m.startAt < m.endAt, 'The work must end after it starts') }), async (req, res) => {
  created(res, await transaction(async (tx) => {
    if (!(await lockRow(tx, 'Vehicle', req.params.id))) throw notFound('Vehicle');
    const m = await tx.vehicleMaintenance.create({ data: { ...req.valid.body, vehicleId: req.params.id, status: 'SCHEDULED', reportedById: req.user.id } });
    const affected = await tx.booking.count({ where: { vehicleId: req.params.id, status: 'SCHEDULED', blockStartAt: { lt: m.endAt }, endAt: { gt: m.startAt } } });
    return { ...m, affected };
  }));
});
vehiclesRouter.post('/:id/maintenance/:maintenanceId/complete', manage, validate({ body: z.object({ costPaise: paise, nextServiceDate: day }) }), async (req, res) => {
  ok(res, await transaction(async (tx) => {
    if (!(await lockRow(tx, 'Vehicle', req.params.id))) throw notFound('Vehicle');
    const m = await tx.vehicleMaintenance.findFirst({ where: { id: req.params.maintenanceId, vehicleId: req.params.id } });
    if (!m) throw notFound('Maintenance record');
    if (m.status === 'DONE') throw conflict('This work is already closed', 'ALREADY_DONE');
    const { costPaise, nextServiceDate } = req.valid.body;
    const now = new Date();
    const done = await tx.vehicleMaintenance.update({ where: { id: m.id }, data: { status: 'DONE', costPaise, endAt: m.startAt < now ? now : m.endAt } });
    if (costPaise) await tx.expense.create({ data: { category: 'MAINTENANCE', description: m.description, amountPaise: costPaise, spentAt: now, vehicleId: m.vehicleId, sourceKey: `maintenance:${m.id}`, createdById: req.user.id } });
    const blocking = await tx.vehicleMaintenance.count({ where: { vehicleId: m.vehicleId, status: 'OPEN', kind: { not: 'ISSUE_REPORT' } } });
    const vehicle = await tx.vehicle.findUnique({ where: { id: m.vehicleId } });
    await tx.vehicle.update({ where: { id: m.vehicleId }, data: { nextServiceDate, ...(!blocking && m.kind !== 'ISSUE_REPORT' && ['BREAKDOWN', 'MAINTENANCE'].includes(vehicle.status) && { status: 'ACTIVE' }) } });
    return done;
  }));
});
vehiclesRouter.post('/:id/fuel', can('vehicles.manage', 'payments.record'), validate({ body: z.object({ filledAt: instant, millilitres: z.number().int().min(1).max(200_000), amountPaise: paise.min(1), odometerKm: z.number().int().min(0).nullish() }) }), async (req, res) => {
  created(res, await transaction(async (tx) => {
    const f = await tx.fuelRecord.create({ data: { ...req.valid.body, vehicleId: req.params.id } });
    await tx.expense.create({ data: { category: 'FUEL', description: `Fuel, ${(f.millilitres / 1000).toFixed(1)} L`, amountPaise: f.amountPaise, spentAt: f.filledAt, vehicleId: f.vehicleId, sourceKey: `fuel:${f.id}`, createdById: req.user.id } });
    if (f.odometerKm) await tx.vehicle.updateMany({ where: { id: f.vehicleId, odometerKm: { lt: f.odometerKm } }, data: { odometerKm: f.odometerKm } });
    return f;
  }));
});
/** Links a fine to an instructor only when a lesson record shows who was driving. */
vehiclesRouter.post('/:id/fines', manage, validate({ body: z.object({ challanNumber: text(60), offence: text(200), occurredAt: instant, amountPaise: paise.min(1), evidenceNote: optText(300) }) }), async (req, res) => {
  created(res, await transaction(async (tx) => {
    const at = req.valid.body.occurredAt;
    const booking = await tx.booking.findFirst({ where: { vehicleId: req.params.id, status: { in: ['COMPLETED', 'IN_PROGRESS'] }, blockStartAt: { lte: at }, endAt: { gt: at } } });
    const fine = await tx.trafficFine.create({ data: { ...req.valid.body, vehicleId: req.params.id, bookingId: booking?.id, instructorId: booking?.instructorId }, include: { instructor: { select: { user: { select: { name: true } } } } } });
    await audit(tx, req, 'fine.recorded', 'Vehicle', req.params.id, { challan: fine.challanNumber });
    return fine;
  }));
});
vehiclesRouter.post('/:id/fines/:fineId/pay', manage, async (req, res) => {
  ok(res, await transaction(async (tx) => {
    const { count } = await tx.trafficFine.updateMany({ where: { id: req.params.fineId, vehicleId: req.params.id, isPaid: false }, data: { isPaid: true } });
    if (!count) throw conflict('This fine is already paid', 'ALREADY_PAID');
    const f = await tx.trafficFine.findUnique({ where: { id: req.params.fineId } });
    await tx.expense.create({ data: { category: 'FINE', description: `Challan ${f.challanNumber}`, amountPaise: f.amountPaise, spentAt: new Date(), vehicleId: f.vehicleId, sourceKey: `fine:${f.id}`, createdById: req.user.id } });
    return f;
  }));
});
const DOC_FIELD = { INSURANCE: 'insuranceExpiry', POLLUTION: 'pollutionExpiry', FITNESS: 'fitnessExpiry' };
vehiclesRouter.post('/:id/documents', manage, validate({ body: z.object({ type: z.enum(['INSURANCE', 'POLLUTION', 'FITNESS', 'REGISTRATION']), number: text(80), provider: optText(100), issueDate: dateOnly.nullish(), expiryDate: dateOnly }) }), async (req, res) => {
  const b = req.valid.body;
  created(res, await transaction(async (tx) => {
    const doc = await tx.vehicleDocument.create({ data: { ...b, vehicleId: req.params.id, issueDate: b.issueDate ? asDate(b.issueDate) : null, expiryDate: asDate(b.expiryDate) } });
    if (DOC_FIELD[b.type]) await tx.vehicle.update({ where: { id: req.params.id }, data: { [DOC_FIELD[b.type]]: doc.expiryDate } });
    return doc;
  }));
});
