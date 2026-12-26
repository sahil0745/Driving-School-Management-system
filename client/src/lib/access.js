// Which pages each account may open. The server checks every request again.
const is = (role) => ({ user }) => user.role === role;
const may = (...p) => ({ can }) => can(...p);
const either = (...tests) => (ctx) => tests.some((t) => t(ctx));

const ACCESS = {
  '': () => true, account: () => true,
  enquiries: may('enquiries.manage'), learners: may('learners.manage'), 'learners/:id': either(may('learners.manage'), is('INSTRUCTOR')),
  calendar: either(may('bookings.manage'), is('INSTRUCTOR')), courses: may('enrolments.manage'), enrolments: may('enrolments.manage'),
  instructors: may('instructors.view', 'instructors.manage'), fleet: may('vehicles.view', 'vehicles.report'), 'fleet/:id': may('vehicles.view'),
  licences: may('licences.manage'), finance: may('payments.record'), 'invoices/:id': either(may('payments.record'), is('LEARNER')),
  reports: may('reports.view'), automation: may('automation.view'), settings: may('settings.manage'),
  'my-learners': is('INSTRUCTOR'), leave: is('INSTRUCTOR'),
  'my-lessons': is('LEARNER'), 'my-progress': is('LEARNER'), 'mock-tests': is('LEARNER'), 'my-licence': is('LEARNER'), 'my-payments': is('LEARNER'),
};

/** Can this account open this address? Used to choose where to land after signing in. */
export function canOpen(path, ctx) {
  const [first = '', second] = path.split('?')[0].split('/').filter(Boolean);
  const test = (second && ACCESS[`${first}/:id`]) || ACCESS[first];
  return Boolean(test?.(ctx));
}
