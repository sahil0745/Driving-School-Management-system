import { BadgeCheck, BriefcaseBusiness, Building2, CalendarCheck, CalendarDays, Car, CarFront, ChartLine, ClipboardCheck, Eye, Flag, GraduationCap, Headset, HeartHandshake, IdCard, Inbox, Lightbulb, ListChecks, MessageSquareText, Repeat2, Route } from 'lucide-react';

// What each sign-in page shows. This only decides how a page looks: the server decides who someone is.
export const ROLES = {
  learner: {
    code: 'LEARNER', name: 'Learner', icon: GraduationCap, photo: 'learner', focus: '50% 28%', wide: true,
    pitch: 'Book lessons, practise and track your progress.',
    heading: 'Your road to confidence starts here.', text: 'Book lessons, build your skills and prepare for the driving test.',
    alt: 'A smiling learner leaning on a white training car',
    steps: [['Enrolment', ClipboardCheck], ['Lessons', CarFront], ['Practice', Repeat2], ['Driving test', Flag], ['Licence', IdCard]], shape: 'road',
    submit: 'Sign in as Learner', join: true,
  },
  instructor: {
    code: 'INSTRUCTOR', name: 'Instructor', icon: Car, photo: 'instructor', focus: '50% 27%', wide: true,
    pitch: 'Manage your schedule, learners and feedback.',
    heading: "Ready for today's lessons?", text: 'Guide your learners, manage your schedule and record progress.',
    alt: 'An instructor talking a smiling learner through a drive',
    steps: [["Today's schedule", CalendarDays], ['Conduct lesson', CarFront], ['Share feedback', MessageSquareText]], shape: 'arc',
    submit: 'Sign in as Instructor', help: 'New instructor? The school owner adds your account and gives you a one-time link.',
  },
  owner: {
    code: 'OWNER', name: 'Owner', icon: BriefcaseBusiness, photo: 'owner', focus: '70% 46%',
    pitch: 'Manage performance, finances and school operations.',
    heading: 'Welcome back, Owner.', text: 'Everything you need to manage your driving school.',
    alt: 'A dark modern office with a window over a row of white training cars',
    steps: [['School operations', Building2], ['Performance', ChartLine], ['Business insights', Lightbulb]], shape: 'dial',
    submit: 'Sign in to Owner Dashboard', help: 'Owner accounts are created by the school. There is no public sign-up.',
  },
  staff: {
    code: 'STAFF', name: 'Office Staff', icon: Headset, photo: 'staff', focus: '50% 8%',
    pitch: 'Handle enquiries, enrolments and bookings.',
    heading: 'Keep every day running smoothly.', text: 'Manage enquiries, bookings and learners from one organized workspace.',
    alt: 'A member of the office team on a call at the reception desk',
    steps: [['Enquiry', Inbox], ['Enrolment', ClipboardCheck], ['Booking', CalendarCheck], ['Management', ListChecks]], shape: 'line',
    submit: 'Sign in as Office Staff', help: 'New to the team? The school owner adds your account in Settings.',
  },
  parent: {
    code: 'PARENT', name: 'Parent', title: 'Parent / Guardian', icon: HeartHandshake, photo: 'parent', focus: '74% 26%',
    pitch: 'Follow learning progress and achievements.',
    heading: 'Every milestone matters.', text: 'Stay connected to their learning journey and celebrate progress.',
    alt: 'A parent and an adult learner smiling beside a white training car',
    steps: [['View lessons', Eye], ['Review feedback', MessageSquareText], ['Follow progress', Route]], shape: 'wave',
    submit: 'Sign in as Parent', help: 'The school office links you to your learner and gives you a one-time link.',
  },
};
export const roleByCode = (code) => Object.entries(ROLES).find(([, r]) => r.code === code)?.[0];
export const ONBOARDING = [['Registration', BadgeCheck], ['Enrolment', ClipboardCheck], ['Documents', IdCard], ['Lesson booking', CalendarCheck], ['Learning progress', Route]];
