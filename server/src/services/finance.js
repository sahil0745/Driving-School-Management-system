import { conflict, notFound, unprocessable } from '../lib/errors.js';
import { lockRow, transaction } from '../lib/db.js';
import { getSettings } from '../lib/settings.js';
import { today } from '../lib/time.js';
import { audit } from '../lib/audit.js';

const sum = (rows, f) => rows.reduce((t, r) => t + f(r), 0);

/** Balance for an enrolment loaded with charges and payments. All values are integer paise. */
export function accountBalance({ charges, payments }) {
  const schoolPaise = sum(charges.filter((c) => c.category !== 'GOVERNMENT_FEE'), (c) => c.amountPaise);
  const governmentPaise = sum(charges.filter((c) => c.category === 'GOVERNMENT_FEE'), (c) => c.amountPaise);
  const paidPaise = sum(payments, (p) => (p.kind === 'REFUND' ? -p.amountPaise : p.amountPaise));
  const totalPaise = schoolPaise + governmentPaise;
  return { schoolPaise, governmentPaise, totalPaise, paidPaise, outstandingPaise: totalPaise - paidPaise };
}

/** Tax contained in a tax-inclusive amount, rounded half up, using integers only. */
export function includedTax(grossPaise, rateBps) {
  const denominator = 10_000 + rateBps;
  return Math.floor((2 * grossPaise * rateBps + denominator) / (2 * denominator));
}

async function lockedAccount(tx, enrollmentId) {
  if (!(await lockRow(tx, 'Enrollment', enrollmentId))) throw notFound('Enrolment');
  return tx.enrollment.findUnique({ where: { id: enrollmentId }, include: { charges: true, payments: true, learner: { include: { user: true } } } });
}

export const recordPayment = (req, enrollmentId, input) =>
  transaction(async (tx) => {
    const account = await lockedAccount(tx, enrollmentId);
    const methods = (await getSettings(tx))['finance.payment_methods'];
    if (!methods.includes(input.method)) throw unprocessable('That payment method is not enabled', 'METHOD_NOT_ALLOWED');
    const { outstandingPaise } = accountBalance(account);
    if (input.amountPaise > outstandingPaise) throw unprocessable('This is more than the outstanding balance', 'OVERPAYMENT', { outstandingPaise });
    const payment = await tx.payment.create({ data: { enrollmentId, ...input, kind: 'PAYMENT', receivedById: req.user.id } });
    await audit(tx, req, 'payment.recorded', 'Enrollment', enrollmentId, { amountPaise: input.amountPaise, method: input.method });
    return { payment, balance: accountBalance({ ...account, payments: [...account.payments, payment] }) };
  });

export const recordRefund = (req, enrollmentId, input) =>
  transaction(async (tx) => {
    const account = await lockedAccount(tx, enrollmentId);
    if (input.amountPaise > accountBalance(account).paidPaise) throw unprocessable('A refund cannot exceed what was paid', 'REFUND_TOO_LARGE');
    const payment = await tx.payment.create({ data: { enrollmentId, ...input, kind: 'REFUND', receivedById: req.user.id } });
    await audit(tx, req, 'payment.refunded', 'Enrollment', enrollmentId, { amountPaise: input.amountPaise, reason: input.note });
    return { payment, balance: accountBalance({ ...account, payments: [...account.payments, payment] }) };
  });

/** Invoices every charge that is not on an invoice yet. */
export const issueInvoice = (req, enrollmentId) =>
  transaction(async (tx) => {
    const account = await lockedAccount(tx, enrollmentId);
    const open = account.charges.filter((c) => !c.invoiceId);
    if (!open.length) throw conflict('Every charge is already invoiced', 'NOTHING_TO_INVOICE');
    const { schoolPaise, governmentPaise } = accountBalance({ charges: open, payments: [] });
    const settings = await getSettings(tx);
    const taxRateBps = settings['finance.tax_rate_bps'];
    const [{ n }] = await tx.$queryRaw`SELECT nextval('invoice_number_seq')::int AS n`;
    const invoice = await tx.invoice.create({
      data: {
        number: `FG-${today().slice(0, 4)}-${n}`, enrollmentId, billToName: account.learner.user.name, gstin: settings['finance.gstin'] || null,
        taxRateBps, schoolPaise, governmentPaise, taxPaise: includedTax(schoolPaise, taxRateBps), totalPaise: schoolPaise + governmentPaise,
      },
    });
    await tx.charge.updateMany({ where: { id: { in: open.map((c) => c.id) } }, data: { invoiceId: invoice.id } });
    await audit(tx, req, 'invoice.issued', 'Invoice', invoice.id, { number: invoice.number, totalPaise: invoice.totalPaise });
    return tx.invoice.findUnique({ where: { id: invoice.id }, include: { charges: true } });
  });
