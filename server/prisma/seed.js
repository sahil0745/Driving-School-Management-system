import path from 'node:path';
// Reference data always; an owner account from OWNER_*; fictional demo data when DEMO_PASSWORD is set.
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
const { db } = await import('../src/lib/db.js');
const { ensureReferenceData } = await import('./reference.js');
const { addDays, addMonths, asDate, fromLocal, monthStart, today, toLocal, DAY, MIN } = await import('../src/lib/time.js');

function demoPdf() {
  const stream = 'BT /F1 20 Tf 60 760 Td (DriveFlow demo document - fictional) Tj ET';
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let out = '%PDF-1.4\n';
  const offsets = objects.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return out;
}

let state = 20261226;
const rnd = () => { state = (state * 1664525 + 1013904223) % 4294967296; return state / 4294967296; };
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (xs) => xs[int(0, xs.length - 1)];
const T = today();
const NOW = new Date();
const at = (dayOffset, minute) => fromLocal(addDays(T, dayOffset), minute);
const mail = (name) => `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@driveflow.example`;
let phoneN = 0;
const fakePhone = () => `+91 90000 ${String(10000 + phoneN++).slice(-5)}`;

const WOMEN = ['Ananya', 'Priya', 'Sneha', 'Meera', 'Kavya', 'Isha', 'Riya', 'Pooja', 'Neha', 'Aditi', 'Tanvi', 'Shruti', 'Divya', 'Nisha', 'Swati'];
const MEN = ['Rahul', 'Rohan', 'Aditya', 'Karan', 'Siddharth', 'Nikhil', 'Varun', 'Aman', 'Omkar', 'Tejas', 'Yash', 'Harsh', 'Sameer', 'Akash', 'Pranav'];
const LAST = ['Kulkarni', 'Deshmukh', 'Joshi', 'Patil', 'Shinde', 'Gokhale', 'Bhosale', 'Jadhav', 'Pawar', 'Naik', 'Sathe', 'Kale', 'More', 'Apte', 'Chavan'];
const AREAS = ['Hinjewadi', 'Kothrud', 'Baner', 'Aundh', 'Wakad', 'Viman Nagar', 'Hadapsar', 'Karve Nagar', 'Pashan', 'Magarpatta'];
const used = new Set();
const person = (female = rnd() < 0.5) => { for (;;) { const n = `${pick(female ? WOMEN : MEN)} ${pick(LAST)}`; if (!used.has(n)) { used.add(n); return { name: n, gender: female ? 'FEMALE' : 'MALE' }; } } };

await ensureReferenceData(db);

const { OWNER_EMAIL, OWNER_PASSWORD, DEMO_PASSWORD } = process.env;
if (OWNER_EMAIL && OWNER_PASSWORD && !(await db.user.findUnique({ where: { email: OWNER_EMAIL.toLowerCase() } }))) {
  await db.user.create({ data: { name: 'School Owner', email: OWNER_EMAIL.toLowerCase(), roleName: 'OWNER', passwordHash: await bcrypt.hash(OWNER_PASSWORD, 11) } });
  console.log('Owner account created');
}
if (!DEMO_PASSWORD) { console.log('Reference data ready (no DEMO_PASSWORD, so no demo records)'); await db.$disconnect(); process.exit(0); }
// A harmless placeholder behind every fictional document record.
const uploads = process.env.UPLOAD_DIR || 'uploads';
await mkdir(uploads, { recursive: true });
await writeFile(path.join(uploads, 'demo-document.pdf'), demoPdf());
if (await db.learner.count()) { console.log('Demo data already present'); await db.$disconnect(); process.exit(0); }

const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
const makeUser = (name, roleName, createdAt = at(-200, 600), email = mail(name)) => ({ id: randomUUID(), name, email, phone: fakePhone(), roleName, passwordHash, createdAt });
const rows = Object.fromEntries(['user', 'learner', 'enrollment', 'charge', 'payment', 'booking', 'bookingHistory', 'lessonRecord', 'lessonSkill', 'learnerLicence', 'rTOAppointment', 'enrollmentDocument', 'expense', 'fuelRecord'].map((k) => [k, []]));

const courses = Object.fromEntries((await db.course.findMany({ include: { skills: true } })).map((c) => [c.code, c]));

// People
const owner = makeUser('Rajesh Sharma', 'OWNER', undefined, 'owner@driveflow.example');
const staff = makeUser('Sunita Rao', 'STAFF', undefined, 'staff@driveflow.example');
const staff2 = makeUser('Amit Salunkhe', 'STAFF');
rows.user.push(owner, staff, staff2);
const INSTRUCTORS = [['Vikram Patil', 'MALE', 'CAR'], ['Lata Shinde', 'FEMALE', 'CAR'], ['Suresh Jadhav', 'MALE', 'CAR'], ['Rekha Pawar', 'FEMALE', 'CAR'], ['Manoj Kale', 'MALE', 'CAR'], ['Deepak More', 'MALE', 'CAR'], ['Asha Gokhale', 'FEMALE', 'CAR'], ['Imran Shaikh', 'MALE', 'CAR'], ['Sachin Naik', 'MALE', 'SCOOTER'], ['Vaishali Bhosale', 'FEMALE', 'SCOOTER']];
const instructors = INSTRUCTORS.map(([name, gender, type], i) => {
  used.add(name);
  const user = makeUser(name, 'INSTRUCTOR', undefined, i === 0 ? 'instructor@driveflow.example' : undefined);
  rows.user.push(user);
  const morning = i % 2 === 0;
  return { id: randomUUID(), userId: user.id, name, gender, type, dayOff: (i + 1) % 7, start: morning ? 360 : 720, end: morning ? 840 : 1200, licenceNumber: `MH12 2015 00${1000 + i}`, ratePerLessonPaise: type === 'CAR' ? 18000 : 12000 };
});

// Fleet
const CARS = ['Maruti Swift', 'Maruti WagonR', 'Hyundai i10', 'Tata Tiago', 'Maruti Alto K10', 'Hyundai Aura'];
const SCOOTERS = ['Honda Activa', 'TVS Jupiter', 'Suzuki Access'];
const vehicles = Array.from({ length: 18 }, (_, i) => {
  const car = i < 12;
  const mate = car ? instructors[i] : instructors[8 + (i - 12)];
  return {
    id: randomUUID(), registrationNumber: `MH 12 ${car ? 'DF' : 'FG'} ${1101 + i * 37}`, type: car ? 'CAR' : 'SCOOTER', model: car ? CARS[i % 6] : SCOOTERS[i % 3], isDualControl: car, odometerKm: int(8000, 62000),
    status: i === 11 ? 'MAINTENANCE' : 'ACTIVE', assignedInstructorId: (car ? i < 8 : i < 14) ? mate.id : null,
    nextServiceDate: asDate(addDays(T, i === 2 ? 6 : int(20, 120))), insuranceExpiry: asDate(addDays(T, i === 4 ? 12 : int(45, 330))), pollutionExpiry: asDate(addDays(T, i === 7 ? 9 : int(40, 170))), fitnessExpiry: car ? asDate(addDays(T, int(200, 900))) : null,
  };
});

// Learners
const teaches = (type) => instructors.filter((i) => i.type === type);
const learners = [];
function addLearner({ name, gender, course, daysAgo, done, instructor, paid = 'full', email, womanOnly = false, extra = 0 }) {
  const c = courses[course];
  const created = daysAgo ? at(-daysAgo, int(600, 1080)) : new Date(NOW - int(10, 90) * MIN);
  const user = makeUser(name, 'LEARNER', created, email);
  const l = { id: randomUUID(), userId: user.id, gender, dateOfBirth: asDate(`${int(1985, 2007)}-0${int(1, 9)}-1${int(0, 9)}`), pickupLocation: pick(AREAS), address: `${int(1, 80)}, ${pick(['Lake View', 'Shanti Nagar', 'Green Park', 'Sai Residency'])}, Pune`, preferredTime: instructor.start === 360 ? 'Morning' : 'Afternoon or evening', prefersWomanInstructor: womanOnly, holdsDrivingLicence: course === 'REFRESHER', contactConsent: true, createdAt: created };
  const lessons = c.pricingModel === 'PER_LESSON' ? 6 : c.lessonCount;
  const price = c.pricingModel === 'PER_LESSON' ? c.pricePaise * lessons : c.pricePaise;
  const e = { id: randomUUID(), learnerId: l.id, courseId: c.id, pricePaise: price, lessonsIncluded: lessons, extraLessons: extra, lessonMinutes: c.lessonMinutes, startedAt: created, createdAt: created };
  rows.user.push(user); rows.learner.push(l); rows.enrollment.push(e);
  rows.charge.push({ enrollmentId: e.id, category: c.pricingModel === 'PER_LESSON' ? 'REFRESHER' : 'COURSE_FEE', description: c.name, quantity: c.pricingModel === 'PER_LESSON' ? lessons : 1, unitPaise: c.pricePaise, amountPaise: price, createdAt: created });
  if (extra) rows.charge.push({ enrollmentId: e.id, category: 'ADDITIONAL_LESSON', description: `${extra} additional lessons`, quantity: extra, unitPaise: 45000, amountPaise: 45000 * extra, createdAt: created });
  if (course === 'CAR_LICENCE') rows.charge.push({ enrollmentId: e.id, category: 'GOVERNMENT_FEE', description: 'RTO licence and test fee (government)', unitPaise: 100000, amountPaise: 100000, createdAt: created });
  const total = price + extra * 45000 + (course === 'CAR_LICENCE' ? 100000 : 0);
  const first = paid === 'none' ? 0 : paid === 'full' ? total : Math.round(total / 200) * 100;
  if (first) rows.payment.push({ enrollmentId: e.id, amountPaise: first, method: pick(['UPI', 'UPI', 'CASH', 'CARD']), reference: `DEMO-${rows.payment.length + 1001}`, paidAt: created, receivedById: staff.id, createdAt: created });
  const rec = { ...l, name, course: c, enrollment: e, instructor, quota: done, booked: 0, created };
  learners.push(rec);
  return rec;
}

const star = addLearner({ name: 'Ananya Kulkarni', gender: 'FEMALE', course: 'CAR_LICENCE', daysAgo: 45, done: 12, instructor: instructors[0], paid: 'part', email: 'learner@driveflow.example' });
used.add('Ananya Kulkarni');
for (const instructor of instructors) {
  for (let k = 0; k < 6; k++) {
    const p = person(instructor.gender === 'FEMALE' && k < 3 ? true : undefined);
    const course = instructor.type === 'SCOOTER' ? 'TWO_WHEELER' : k === 5 ? 'REFRESHER' : pick(['CAR_LEARNER', 'CAR_LICENCE', 'CAR_LEARNER']);
    const max = { TWO_WHEELER: 8, REFRESHER: 4 }[course] ?? 17;
    addLearner({ ...p, course, daysAgo: k === 0 ? int(0, 1) : int(10, 40), done: k === 0 ? 0 : int(2, max), instructor, paid: pick(['full', 'full', 'part', 'none']), womanOnly: instructor.gender === 'FEMALE' && p.gender === 'FEMALE' && k < 2 });
  }
}

// Lessons. Each instructor teaches in their own car, one hour apart, so nothing can clash.
const NOTES = [['Smooth start and good observation through the junction.', 'Steering, calm judgement', 'Late mirror checks before turning', 'Mirror, signal, manoeuvre routine'], ['Practised gear changes on a quiet road, then light traffic.', 'Clutch control is steadier', 'Rushes from second to third gear', 'Gear shifting on gentle slopes'], ['Worked on parallel and reverse parking.', 'Good use of reference points', 'Reverse steering corrections', 'Reverse parking without prompts'], ['Drove in moderate traffic with lane changes.', 'Keeps a safe gap', 'Hesitates when merging', 'Lane discipline at roundabouts'], ['Hill starts and slow-speed control.', 'Handbrake timing', 'Stalls when rushed', 'Hill starts with traffic behind']];
function lesson(l, start, status, vehicle) {
  const id = randomUUID();
  const minutes = l.enrollment.lessonMinutes;
  const pickup = l.course.homePickup;
  const createdAt = new Date(Math.max(l.created.getTime(), Math.min(start.getTime(), NOW.getTime()) - 2 * DAY));
  rows.booking.push({ id, enrollmentId: l.enrollment.id, learnerId: l.id, instructorId: l.instructor.id, vehicleId: vehicle.id, startAt: start, endAt: new Date(start.getTime() + minutes * MIN), blockStartAt: new Date(start.getTime() - (pickup ? 15 * MIN : 0)), status, countsAsUsed: ['COMPLETED', 'NO_SHOW', 'LATE_CANCELLED'].includes(status), pickupLocation: pickup ? l.pickupLocation : null, createdById: staff.id, createdAt, ...(status === 'LATE_CANCELLED' && { cancelledAt: new Date(start - 60 * MIN), cancelReason: 'Felt unwell', cancelledById: l.userId }) });
  rows.bookingHistory.push({ bookingId: id, change: 'CREATED', actorName: staff.name, createdAt });
  return id;
}
for (const i of instructors) {
  const mine = learners.filter((l) => l.instructor === i);
  const vehicle = vehicles.find((v) => v.assignedInstructorId === i.id);
  for (let d = -40; d <= 7; d++) {
    if (toLocal(at(d, 0)).weekday === i.dayOff) continue;
    const queue = [...mine].sort((a, b) => (b.quota - b.booked) - (a.quota - a.booked) || (a.id < b.id ? -1 : 1));
    for (let start = i.start + 15; start + 60 <= i.end; start += 75) {
      const when = at(d, start);
      const past = when.getTime() + 60 * MIN < NOW.getTime();
      if (rnd() < (past ? 0.12 : 0.5)) continue;
      const idx = queue.findIndex((l) => when > l.created && (past ? l.booked < l.quota : l.booked < l.enrollment.lessonsIncluded + l.enrollment.extraLessons && d >= 0));
      if (idx < 0) continue;
      const [l] = queue.splice(idx, 1);
      if (!past) { lesson(l, when, 'SCHEDULED', vehicle); l.booked++; continue; }
      const missed = l !== star && rnd() < 0.05;
      const bookingId = lesson(l, when, missed ? pick(['NO_SHOW', 'LATE_CANCELLED']) : 'COMPLETED', vehicle);
      l.booked++;
      l.last = when;
      if (missed || (d >= -1 && i === instructors[0] && rnd() < 0.5)) continue; // leaves some feedback pending
      const [summary, strengths, improvements, nextFocus] = pick(NOTES);
      const skill = Math.min(5, 2 + (l.booked / l.enrollment.lessonsIncluded) * 2.6 + rnd() * 0.6);
      const lessonId = randomUUID();
      rows.lessonRecord.push({ id: lessonId, bookingId, summary, rating: Math.max(2, Math.min(5, Math.round(skill))), strengths, improvements, recommendations: 'Practise the routine in short sessions between lessons.', nextFocus, handoverNote: rnd() < 0.2 ? 'Prefers calm, step-by-step prompts.' : null, createdAt: new Date(when.getTime() + 60 * MIN) });
      for (const s of l.course.skills) if (l === star || rnd() < 0.7) rows.lessonSkill.push({ lessonId, skillId: s.skillId, score: Math.max(1, Math.min(5, Math.round(skill + (rnd() - 0.5) * 1.6))) });
    }
  }
}

// Licences and documents
for (const [n, l] of learners.entries()) {
  const fresh = NOW - l.created < 3 * DAY;
  for (const type of ['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO']) {
    if (l !== star && (fresh || (n % 4 === 0 && type !== 'ID_PROOF'))) continue;
    rows.enrollmentDocument.push({ learnerId: l.id, type, status: 'VERIFIED', fileName: `demo-${type.toLowerCase()}.pdf`, mimeType: 'application/pdf', sizeBytes: 0, provider: 'local', storageKey: 'demo-document.pdf', reviewNote: 'Fictional demo record', uploadedById: staff.id, createdAt: l.created });
  }
  if (l.course.code === 'REFRESHER') continue;
  if (fresh) { rows.learnerLicence.push({ learnerId: l.id, status: 'DOCUMENTS_PENDING' }); continue; }
  const issued = l === star ? 40 : n % 9 === 0 ? int(160, 178) : n === 20 ? 190 : int(12, 90);
  const issue = addDays(T, -issued);
  const licence = { id: randomUUID(), learnerId: l.id, number: `MH12 /00${41000 + n}/2026`, issueDate: asDate(issue), expiryDate: asDate(addMonths(issue, 6)), status: 'ISSUED' };
  if (l !== star && l.course.code === 'CAR_LICENCE' && issued > 32 && issued < 100 && n % 3 !== 0) {
    licence.status = 'TEST_BOOKED';
    const confirmed = n % 2 === 0;
    rows.rTOAppointment.push({ licenceId: licence.id, appointmentAt: at(int(2, 20), 630), rtoOffice: 'RTO Pune (MH 12)', status: confirmed ? 'CONFIRMED' : 'REQUESTED', confirmationRef: confirmed ? `DEMO-RTO-${5000 + n}` : null, attemptNumber: 1 });
  }
  rows.learnerLicence.push(licence);
}

// Past learners brought over from paper records, for trends and pass rates.
for (let k = 0; k < 54; k++) {
  const p = person();
  const course = pick(['CAR_LEARNER', 'CAR_LICENCE', 'TWO_WHEELER', 'CAR_LEARNER']);
  const scooter = course === 'TWO_WHEELER';
  const l = addLearner({ ...p, course, daysAgo: int(62, 175), done: 0, instructor: pick(teaches(scooter ? 'SCOOTER' : 'CAR')), paid: k % 11 === 0 ? 'part' : 'full' });
  Object.assign(l.enrollment, { status: 'COMPLETED', carriedLessons: l.enrollment.lessonsIncluded, completedAt: new Date(l.created.getTime() + 50 * DAY) });
  const issue = addDays(toLocal(l.created).date, -5);
  const licence = { id: randomUUID(), learnerId: l.id, number: `MH12 /00${52000 + k}/2026`, issueDate: asDate(issue), expiryDate: asDate(addMonths(issue, 6)), status: 'PASSED' };
  const attempt = (attemptNumber, result, days) => rows.rTOAppointment.push({ licenceId: licence.id, appointmentAt: fromLocal(addDays(issue, days), 660), rtoOffice: 'RTO Pune (MH 12)', status: 'COMPLETED', confirmationRef: `DEMO-RTO-${7000 + k}-${attemptNumber}`, attemptNumber, result, recommendedExtraLessons: result === 'FAILED' ? 3 : 0 });
  if (k % 6 === 0) { attempt(1, 'FAILED', 42); attempt(2, 'PASSED', 56); } else attempt(1, 'PASSED', 45);
  rows.learnerLicence.push(licence);
  const row = rows.learner.find((x) => x.id === l.id);
  row.holdsDrivingLicence = true;
}

// Running costs
const cost = (category, description, rupees, when, vehicleId, sourceKey) => { if (when <= NOW) rows.expense.push({ category, description, amountPaise: rupees * 100, spentAt: when, vehicleId, sourceKey, createdById: owner.id }); };
for (let m = 0; m < 6; m++) {
  const first = addMonths(monthStart(), -m);
  cost('RENT', 'Office and yard rent', 28000, fromLocal(first, 660));
  cost('MARKETING', 'Local flyers and listings', int(3, 7) * 1000, fromLocal(addDays(first, 6), 660));
  cost('OTHER', 'Phone, internet and stationery', int(3, 5) * 1000, fromLocal(addDays(first, 9), 660));
  if (m) cost('SALARY', 'Instructor payouts (paper records)', int(48, 72) * 1000, fromLocal(addDays(first, 27), 1080));
  for (const v of vehicles) {
    const id = randomUUID();
    const when = fromLocal(addDays(first, int(1, 24)), 540);
    if (when > NOW) continue;
    const amount = v.type === 'CAR' ? int(16, 30) * 100 : int(4, 7) * 100;
    rows.fuelRecord.push({ id, vehicleId: v.id, filledAt: when, millilitres: Math.round((amount / 104) * 1000), amountPaise: amount * 100, odometerKm: Math.max(0, v.odometerKm - m * 600) });
    cost('FUEL', `Fuel, ${(amount / 104).toFixed(1)} L`, amount, when, v.id, `fuel:${id}`);
    if (rnd() < 0.14) cost('MAINTENANCE', pick(['Brake pads replaced', 'Routine service', 'Clutch adjustment', 'New tyre']), int(12, 60) * 100, fromLocal(addDays(first, int(2, 24)), 700), v.id);
  }
}

// Write in dependency order
await db.$transaction(async (tx) => {
  await tx.user.createMany({ data: rows.user });
  await tx.instructor.createMany({ data: instructors.map(({ id, userId, gender, type, licenceNumber, ratePerLessonPaise }) => ({ id, userId, gender, licenceNumber, ratePerLessonPaise, teaches: [type], joinedOn: asDate(addDays(T, -500)) })) });
  await tx.instructorShift.createMany({ data: instructors.flatMap((i) => [0, 1, 2, 3, 4, 5, 6].filter((w) => w !== i.dayOff).map((weekday) => ({ instructorId: i.id, weekday, startMinute: i.start, endMinute: i.end }))) });
  await tx.vehicle.createMany({ data: vehicles });
  for (const k of ['learner', 'enrollment', 'charge', 'payment', 'booking', 'bookingHistory', 'lessonRecord', 'lessonSkill', 'learnerLicence', 'rTOAppointment', 'enrollmentDocument', 'fuelRecord', 'expense']) await tx[k].createMany({ data: rows[k] });

  const parentUser = makeUser('Sanjay Kulkarni', 'PARENT', at(-44, 700), 'parent@driveflow.example');
  await tx.user.create({ data: { ...parentUser, parent: { create: { links: { create: { learnerId: star.id, relationship: 'Father' } } } } } });
  await tx.vehicleMaintenance.create({ data: { vehicleId: vehicles[11].id, kind: 'REPAIR', status: 'OPEN', description: 'Gearbox inspection at the workshop', startAt: at(-1, 600) } });
  await tx.vehicleDocument.createMany({ data: vehicles.flatMap((v) => [{ vehicleId: v.id, type: 'INSURANCE', number: `DEMO-INS-${v.registrationNumber.slice(-4)}`, provider: 'Demo Insurance', expiryDate: v.insuranceExpiry }, { vehicleId: v.id, type: 'POLLUTION', number: `DEMO-PUC-${v.registrationNumber.slice(-4)}`, expiryDate: v.pollutionExpiry }]) });
  const fined = rows.booking.find((b) => b.status === 'COMPLETED' && b.instructorId === instructors[2].id);
  await tx.trafficFine.create({ data: { vehicleId: fined.vehicleId, challanNumber: 'DEMO-CHALLAN-001', offence: 'Stopped beyond the stop line', occurredAt: new Date(fined.startAt.getTime() + 10 * MIN), amountPaise: 50000, instructorId: fined.instructorId, bookingId: fined.id, evidenceNote: 'Camera image matches the lesson time' } });
  await tx.instructorLeave.create({ data: { instructorId: instructors[4].id, startAt: at(9, 0), endAt: at(11, 0), reason: 'Family function' } });

  const signs = await tx.mockTest.findUnique({ where: { title: 'Road signs' }, include: { questions: true } });
  await tx.mockTestAttempt.createMany({ data: [[-20, 4], [-6, 7]].map(([d, correct]) => ({ testId: signs.id, learnerId: star.id, answers: {}, correct, total: 8, percent: Math.round((correct / 8) * 100), passed: correct >= 5, createdAt: at(d, 1200) })) });
  const theory = await tx.courseModule.findMany({ where: { courseId: star.course.id, kind: { in: ['THEORY', 'SIMULATOR'] } } });
  await tx.moduleProgress.createMany({ data: theory.map((m) => ({ enrollmentId: star.enrollment.id, moduleId: m.id, completedSessions: Math.min(2, m.sessions) })) });

  // Enquiries: converted ones point at real learners.
  const spread = ['NEW', 'NEW', 'NEW', 'NEW', 'NEW', 'CONTACTED', 'CONTACTED', 'CONTACTED', 'CONTACTED', 'TRIAL_SCHEDULED', 'TRIAL_SCHEDULED', 'TRIAL_SCHEDULED', 'TRIAL_COMPLETED', 'TRIAL_COMPLETED', 'INTERESTED', 'INTERESTED', 'INTERESTED', 'LOST', 'LOST', 'LOST', 'LOST', 'LOST', 'LOST', 'LOST'];
  const sources = ['PHONE', 'WALK_IN', 'WHATSAPP', 'WHATSAPP', 'WEBSITE', 'REFERRAL'];
  for (const [n, status] of spread.entries()) {
    const p = person();
    const createdAt = status === 'NEW' ? new Date(NOW - (n + 1) * 2.3 * 60 * MIN) : at(-int(2, 25), int(600, 1080));
    const course = courses[pick(['CAR_LEARNER', 'CAR_LICENCE', 'TWO_WHEELER', 'REFRESHER'])];
    await tx.enquiry.create({ data: { name: p.name, phone: fakePhone(), email: rnd() < 0.7 ? mail(p.name) : null, courseId: course.id, vehiclePreference: course.vehicleType, hasLearnerLicence: rnd() < 0.5, pickupLocation: pick(AREAS), preferredTime: pick(['Morning', 'Evening', 'Weekend']), source: pick(sources), status, notes: pick(['Asked about weekend lessons.', 'Wants to start next month.', 'Comparing two schools.', 'Needs home pickup.']), contactConsent: rnd() < 0.8, assignedToId: pick([staff.id, staff2.id]), followUpDate: ['LOST', 'NEW'].includes(status) ? null : asDate(addDays(T, int(-2, 4))), trialAt: status === 'TRIAL_SCHEDULED' ? at(int(1, 4), 1020) : status === 'TRIAL_COMPLETED' ? at(-1, 1020) : null, createdAt, followUps: { create: [{ channel: 'STATUS', note: 'Enquiry received', toStatus: 'NEW', actorName: staff.name, createdAt }, ...(status === 'NEW' ? [] : [{ channel: 'CALL', note: 'Spoke briefly and explained the course.', fromStatus: 'NEW', toStatus: 'CONTACTED', actorName: staff.name, createdAt: new Date(createdAt.getTime() + 60 * MIN) }])] } } });
  }
  for (const l of learners.slice(0, 34)) {
    const createdAt = new Date(l.created.getTime() - int(1, 5) * DAY);
    const u = rows.user.find((x) => x.id === l.userId);
    const e = await tx.enquiry.create({ data: { name: l.name, phone: u.phone, email: u.email, courseId: l.course.id, vehiclePreference: l.course.vehicleType, pickupLocation: l.pickupLocation, preferredTime: l.preferredTime, source: pick(sources), status: 'CONVERTED', contactConsent: true, assignedToId: staff.id, convertedAt: l.created, createdAt, followUps: { create: [{ channel: 'STATUS', note: 'Converted to an enrolled learner', fromStatus: 'INTERESTED', toStatus: 'CONVERTED', actorName: staff.name, createdAt: l.created }] } } });
    await tx.learner.update({ where: { id: l.id }, data: { enquiryId: e.id } });
  }
}, { timeout: 60_000 });

console.log(`Demo data ready: ${rows.learner.length} learners, ${rows.booking.length} lessons, ${vehicles.length} vehicles`);
await db.$disconnect();
