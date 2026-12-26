export const PERMISSIONS = [
  'enquiries.manage', 'learners.manage', 'courses.manage', 'enrolments.manage', 'documents.manage',
  'bookings.manage', 'instructors.manage', 'instructors.view', 'vehicles.manage', 'vehicles.view', 'vehicles.report',
  'licences.manage', 'payments.record', 'finance.view', 'finance.adjust', 'reports.view',
  'settings.manage', 'users.manage', 'audit.view', 'automation.view', 'automation.manage',
  'lessons.teach', 'ai.use',
];

export const ROLES = {
  OWNER: { label: 'Owner', permissions: PERMISSIONS.filter((p) => p !== 'lessons.teach') },
  STAFF: {
    label: 'Office staff',
    permissions: [
      'enquiries.manage', 'learners.manage', 'enrolments.manage', 'documents.manage', 'bookings.manage',
      'instructors.view', 'vehicles.view', 'vehicles.report', 'licences.manage', 'payments.record',
      'reports.view', 'automation.view', 'ai.use',
    ],
  },
  INSTRUCTOR: { label: 'Instructor', permissions: ['lessons.teach', 'vehicles.report'] },
  LEARNER: { label: 'Learner', permissions: [] },
  PARENT: { label: 'Parent / guardian', permissions: [] },
};
