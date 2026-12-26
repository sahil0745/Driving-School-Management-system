/** Plain-text versions of the learner messages. Office alerts stay on email. */
const lesson = (d) => `${d.lesson_time}\nInstructor: ${d.instructor}\nVehicle: ${d.vehicle}\nMeeting point: ${d.pickup}`;
const BODY = {
  'lesson.reminder': (d) => `A reminder of your ${d.course} lesson.\n\n${lesson(d)}\n\nIf you cannot come, please cancel in DriveFlow as early as you can.`,
  'lesson.updated': (d) => `${d.title}.\n\n${lesson(d)}`,
  'licence.expiring': (d) => `Your Learner Licence expires on ${d.expiry_date} (${d.days_left} days left). Please contact the office to plan your driving test.`,
  'payment.due': (d) => `A balance of ${d.amount} is due for your ${d.course} course. You can pay at the school office.`,
};
export const whatsappText = (type, name, data, school) => (BODY[type] ? `Hello ${name.split(' ')[0]},\n\n${BODY[type](data)}\n\n${school}` : null);
