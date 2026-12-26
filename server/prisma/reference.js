import { ROLES } from '../src/lib/permissions.js';

const SKILLS = ['Steering control', 'Clutch control', 'Gear shifting', 'Braking', 'Acceleration', 'Mirror usage', 'Parking', 'Reverse driving', 'Traffic awareness', 'Road discipline', 'Hill starts', 'Lane discipline', 'Balance', 'Low-speed control'];
const CAR = SKILLS.slice(0, 12);
const SCOOTER = ['Balance', 'Low-speed control', 'Acceleration', 'Braking', 'Mirror usage', 'Traffic awareness', 'Road discipline', 'Lane discipline', 'Parking'];
const carModules = [['PRACTICAL', 'Practical lessons', 20], ['THEORY', 'Road signs and rules', 2], ['THEORY', 'Vehicle basics and safety', 1], ['SIMULATOR', 'Simulator sessions', 4]];
const COURSES = [
  { code: 'TWO_WHEELER', name: 'Two-Wheeler', description: 'Scooter riding from first balance to city traffic, with a road-signs theory class.', vehicleType: 'SCOOTER', pricePaise: 350000, lessonCount: 10, lessonMinutes: 30, skills: SCOOTER, modules: [['PRACTICAL', 'Practical lessons', 10], ['THEORY', 'Road signs and rules', 1]] },
  { code: 'CAR_LEARNER', name: 'Car Learner', description: 'Twenty lessons in a dual-control car with home pickup, theory classes and simulator practice.', vehicleType: 'CAR', pricePaise: 750000, lessonCount: 20, lessonMinutes: 45, homePickup: true, skills: CAR, modules: carModules },
  { code: 'CAR_LICENCE', name: 'Car + Licence', description: 'Everything in Car Learner, plus licence paperwork, RTO test booking help and a school car on test day.', vehicleType: 'CAR', pricePaise: 1050000, lessonCount: 20, lessonMinutes: 45, homePickup: true, includesLicenceService: true, skills: CAR, modules: [...carModules, ['SERVICE', 'Licence application help', 1], ['SERVICE', 'RTO test booking help', 1], ['SERVICE', 'School car on test day', 1]] },
  { code: 'REFRESHER', name: 'Refresher', description: 'One-hour lessons for licence holders who want their confidence back.', vehicleType: 'CAR', pricingModel: 'PER_LESSON', pricePaise: 70000, lessonCount: 0, lessonMinutes: 60, requiresLicence: true, skills: CAR, modules: [['PRACTICAL', 'Practical lessons', 0]] },
];
const TESTS = [
  { title: 'Road signs', description: 'Mandatory, cautionary and informatory signs.', q: [
    ['What does a red circle with a white horizontal bar mean?', ['No entry', 'Stop', 'One way', 'No parking'], 0, 'It means vehicles may not enter from that side.'],
    ['Signs inside a red-bordered triangle usually…', ['Give orders', 'Warn of a hazard ahead', 'Show directions', 'Mark parking'], 1, 'Triangles are cautionary signs.'],
    ['An octagonal red sign means…', ['Give way', 'Slow down', 'Stop completely', 'No horn'], 2, 'Come to a complete stop, then go when it is safe.'],
    ['A blue circular sign generally…', ['Gives a compulsory instruction', 'Warns of danger', 'Shows a hospital', 'Ends a limit'], 0, 'Blue circles are mandatory instructions.'],
    ['What must you do at an inverted triangle sign?', ['Stop always', 'Give way to other traffic', 'Speed up', 'Sound the horn'], 1, 'It is the give-way sign.'],
    ['A sign showing a horn crossed out means…', ['Horn repair ahead', 'Use horn', 'Horn prohibited', 'Loud vehicles only'], 2, 'Common near hospitals and schools.'],
    ['Blue rectangular signs normally give…', ['Information', 'Orders', 'Warnings', 'Penalties'], 0, 'They are informatory signs.'],
    ['A red circle around the number 50 shows…', ['Minimum speed', 'Maximum speed limit', 'Distance', 'Route number'], 1, 'Do not go faster than the number shown.'],
  ] },
  { title: 'Rules of the road', description: 'Right of way, overtaking and everyday road sense.', q: [
    ['On Indian roads you should normally drive on the…', ['Left', 'Right', 'Centre', 'Any side'], 0, 'Keep left and let faster traffic pass on the right.'],
    ['You should overtake another vehicle from its…', ['Left', 'Right', 'Either side', 'Footpath side'], 1, 'Overtake on the right when the road ahead is clear.'],
    ['An ambulance with its siren on is behind you. You should…', ['Race ahead', 'Ignore it', 'Move aside and let it pass', 'Stop in the middle'], 2, 'Give free passage to emergency vehicles.'],
    ['A steady amber light means…', ['Go faster', 'Prepare to stop', 'Turn left', 'Reverse'], 1, 'Stop unless you are too close to stop safely.'],
    ['Pedestrians are waiting at a zebra crossing. You should…', ['Sound the horn', 'Drive around them', 'Stop and let them cross', 'Flash the lights'], 2, 'Pedestrians have priority on a zebra crossing.'],
    ['Using a hand-held phone while driving is…', ['Allowed at low speed', 'Not allowed', 'Allowed on highways', 'Allowed for calls only'], 1, 'It is unsafe and an offence.'],
    ['Before changing lanes you should…', ['Check mirrors, signal, then move', 'Move, then signal', 'Only sound the horn', 'Brake hard'], 0, 'Mirror, signal, manoeuvre.'],
    ['Seat belts must be worn by…', ['Only the driver', 'Only on highways', 'The driver and passengers', 'Nobody in the city'], 2, 'Belts protect everyone in the car.'],
  ] },
];

/** Idempotent. Existing courses and prices are never overwritten. */
export async function ensureReferenceData(db) {
  for (const [name, r] of Object.entries(ROLES)) await db.role.upsert({ where: { name }, create: { name, ...r }, update: r });
  await db.skill.createMany({ data: SKILLS.map((name) => ({ name })), skipDuplicates: true });
  const skills = new Map((await db.skill.findMany()).map((s) => [s.name, s.id]));
  for (const { skills: names, modules, ...c } of COURSES) {
    if (await db.course.findUnique({ where: { code: c.code } })) continue;
    await db.course.create({
      data: { ...c, modules: { create: modules.map(([kind, title, sessions], position) => ({ kind, title, sessions, position })) }, skills: { create: names.map((n, position) => ({ skillId: skills.get(n), position })) } },
    });
  }
  for (const { q, ...t } of TESTS) {
    if (await db.mockTest.findUnique({ where: { title: t.title } })) continue;
    await db.mockTest.create({ data: { ...t, questions: { create: q.map(([prompt, options, correctIndex, explanation], position) => ({ prompt, options, correctIndex, explanation, position })) } } });
  }
}
