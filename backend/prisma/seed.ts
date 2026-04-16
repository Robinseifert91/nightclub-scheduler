import { PrismaClient, UserRole, EmploymentType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // 089 Bar Positionen (für Rückwärtskompatibilität)
  const positionData = [
    {
      name: 'DJ Bar', color: '#6366f1', minPerShift: 1, maxPerShift: 2,
      requiredStaffNormal: 1, requiredStaffHoliday: 2, excludeOnHoliday: false,
    },
    {
      name: 'Bar 4', color: '#3b82f6', minPerShift: 1, maxPerShift: 4,
      requiredStaffNormal: 2, requiredStaffHoliday: 2, excludeOnHoliday: true,
    },
    {
      name: 'Schnapsbar', color: '#8b5cf6', minPerShift: 1, maxPerShift: 3,
      requiredStaffNormal: 1, requiredStaffHoliday: 2, excludeOnHoliday: false,
    },
    {
      name: 'Garten 1', color: '#10b981', minPerShift: 1, maxPerShift: 3,
      requiredStaffNormal: 1, requiredStaffHoliday: 2, excludeOnHoliday: false,
    },
    {
      name: 'Service', color: '#f59e0b', minPerShift: 1, maxPerShift: 4,
      requiredStaffNormal: 2, requiredStaffHoliday: 2, excludeOnHoliday: true,
    },
  ];

  const positions = await Promise.all(
    positionData.map((d) =>
      prisma.position.upsert({
        where: { name: d.name },
        update: {
          color: d.color,
          minPerShift: d.minPerShift,
          maxPerShift: d.maxPerShift,
          requiredStaffNormal: d.requiredStaffNormal,
          requiredStaffHoliday: d.requiredStaffHoliday,
          excludeOnHoliday: d.excludeOnHoliday,
        },
        create: d,
      })
    )
  );

  console.log(`Created/updated ${positions.length} positions`);

  // Admin
  const adminPassword = await bcrypt.hash('admin123', 12);
  await prisma.user.upsert({
    where: { email: 'admin@club.de' },
    update: {},
    create: {
      email: 'admin@club.de',
      password: adminPassword,
      name: 'Chef Admin',
      firstName: 'Chef',
      lastName: 'Admin',
      phone: '+49 89 1234567',
      role: UserRole.ADMIN,
      status: 'Aktiv',
    },
  });

  const empPassword = await bcrypt.hash('pass123', 12);

  // FEST-Mitarbeiter
  const festEmployees = [
    { firstName: 'Gregor',   lastName: '',    email: 'gregor@club.de'   },
    { firstName: 'Kai',      lastName: '',    email: 'kai@club.de'      },
    { firstName: 'Volkan',   lastName: '',    email: 'volkan@club.de'   },
    { firstName: 'Moritz',   lastName: 'F.',  email: 'moritz.f@club.de' },
    { firstName: 'Adrian',   lastName: 'K.',  email: 'adrian.k@club.de' },
    { firstName: 'Sertic',   lastName: '',    email: 'sertic@club.de'   },
    { firstName: 'Kilian',   lastName: '',    email: 'kilian@club.de'   },
    { firstName: 'Rocco',    lastName: '',    email: 'rocco@club.de'    },
  ];

  // MINIJOB-Mitarbeiter
  const minijobEmployees = [
    { firstName: 'Alice',       lastName: '',    email: 'alice@club.de'       },
    { firstName: 'Astrid',      lastName: '',    email: 'astrid@club.de'      },
    { firstName: 'Bene',        lastName: '',    email: 'bene@club.de'        },
    { firstName: 'Cathi',       lastName: '',    email: 'cathi@club.de'       },
    { firstName: 'Christian',   lastName: '',    email: 'christian@club.de'   },
    { firstName: 'Daffy',       lastName: '',    email: 'daffy@club.de'       },
    { firstName: 'Dominik',     lastName: 'S.',  email: 'dominik.s@club.de'   },
    { firstName: 'Eva',         lastName: '',    email: 'eva@club.de'         },
    { firstName: 'Foued',       lastName: '',    email: 'foued@club.de'       },
    { firstName: 'Hany',        lastName: '',    email: 'hany@club.de'        },
    { firstName: 'Hauzi',       lastName: '',    email: 'hauzi@club.de'       },
    { firstName: 'Jochen',      lastName: '',    email: 'jochen@club.de'      },
    { firstName: 'Julia',       lastName: 'P.',  email: 'julia.p@club.de'     },
    { firstName: 'Katja',       lastName: '',    email: 'katja@club.de'       },
    { firstName: 'Kevin',       lastName: '',    email: 'kevin@club.de'       },
    { firstName: 'Laura',       lastName: '',    email: 'laura@club.de'       },
    { firstName: 'Lea',         lastName: '',    email: 'lea@club.de'         },
    { firstName: 'Lena',        lastName: '',    email: 'lena@club.de'        },
    { firstName: 'Mäx',         lastName: '',    email: 'maex@club.de'        },
    { firstName: 'Maximilian',  lastName: 'B.',  email: 'maximilian.b@club.de'},
    { firstName: 'Miriam',      lastName: '',    email: 'miriam@club.de'      },
    { firstName: 'Moritz',      lastName: 'K.',  email: 'moritz.k@club.de'   },
    { firstName: 'Narges',      lastName: '',    email: 'narges@club.de'      },
    { firstName: 'Pia',         lastName: '',    email: 'pia@club.de'         },
    { firstName: 'Philipp',     lastName: 'S.',  email: 'philipp.s@club.de'   },
    { firstName: 'Robin',       lastName: 'S.',  email: 'robin.s@club.de'     },
    { firstName: 'Shaban',      lastName: '',    email: 'shaban@club.de'      },
    { firstName: 'Tamara',      lastName: '',    email: 'tamara@club.de'      },
    { firstName: 'Tevik',       lastName: '',    email: 'tevik@club.de'       },
    { firstName: 'Tom',         lastName: '',    email: 'tom@club.de'         },
    { firstName: 'Toby',        lastName: '',    email: 'toby@club.de'        },
    { firstName: 'Umut',        lastName: '',    email: 'umut@club.de'        },
    { firstName: 'Vivien',      lastName: '',    email: 'vivien@club.de'      },
    { firstName: 'Amar',        lastName: '',    email: 'amar@club.de'        },
    { firstName: 'Adrian',      lastName: 'H.',  email: 'adrian.h@club.de'    },
    { firstName: 'Dani',        lastName: '',    email: 'dani@club.de'        },
    { firstName: 'Leona',       lastName: '',    email: 'leona@club.de'       },
  ];

  let empCount = 0;

  for (const emp of festEmployees) {
    const fullName = [emp.firstName, emp.lastName].filter(Boolean).join(' ');
    const user = await prisma.user.upsert({
      where: { email: emp.email },
      update: {
        firstName: emp.firstName,
        lastName: emp.lastName,
        name: fullName,
        employmentType: EmploymentType.FEST,
        status: 'Aktiv',
      },
      create: {
        email: emp.email,
        password: empPassword,
        firstName: emp.firstName,
        lastName: emp.lastName,
        name: fullName,
        role: UserRole.EMPLOYEE,
        employmentType: EmploymentType.FEST,
        minShiftsPerWeek: 3,
        maxShiftsPerWeek: 5,
        status: 'Aktiv',
      },
    });
    await prisma.fairnessStats.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id, updatedAt: new Date() },
    });
    empCount++;
  }

  for (const emp of minijobEmployees) {
    const fullName = [emp.firstName, emp.lastName].filter(Boolean).join(' ');
    const user = await prisma.user.upsert({
      where: { email: emp.email },
      update: {
        firstName: emp.firstName,
        lastName: emp.lastName,
        name: fullName,
        employmentType: EmploymentType.MINIJOB,
        status: 'Aktiv',
      },
      create: {
        email: emp.email,
        password: empPassword,
        firstName: emp.firstName,
        lastName: emp.lastName,
        name: fullName,
        role: UserRole.EMPLOYEE,
        employmentType: EmploymentType.MINIJOB,
        maxShiftsPerWeek: 2,
        status: 'Aktiv',
      },
    });
    await prisma.fairnessStats.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id, updatedAt: new Date() },
    });
    empCount++;
  }

  console.log(`Created/updated ${empCount} employees (8 FEST + ${minijobEmployees.length} MINIJOB)`);

  // Bayern-Feiertage 2025 & 2026
  const holidays = [
    // 2025
    { date: new Date('2025-01-01'), name: 'Neujahr', state: 'Bayern' },
    { date: new Date('2025-01-06'), name: 'Heilige Drei Könige', state: 'Bayern' },
    { date: new Date('2025-04-18'), name: 'Karfreitag', state: 'Bayern' },
    { date: new Date('2025-04-21'), name: 'Ostermontag', state: 'Bayern' },
    { date: new Date('2025-05-01'), name: 'Tag der Arbeit', state: 'Bayern' },
    { date: new Date('2025-05-29'), name: 'Christi Himmelfahrt', state: 'Bayern' },
    { date: new Date('2025-06-09'), name: 'Pfingstmontag', state: 'Bayern' },
    { date: new Date('2025-06-19'), name: 'Fronleichnam', state: 'Bayern' },
    { date: new Date('2025-08-15'), name: 'Mariä Himmelfahrt', state: 'Bayern' },
    { date: new Date('2025-10-03'), name: 'Tag der Deutschen Einheit', state: 'Bayern' },
    { date: new Date('2025-11-01'), name: 'Allerheiligen', state: 'Bayern' },
    { date: new Date('2025-12-25'), name: '1. Weihnachtstag', state: 'Bayern' },
    { date: new Date('2025-12-26'), name: '2. Weihnachtstag', state: 'Bayern' },
    // 2026
    { date: new Date('2026-01-01'), name: 'Neujahr', state: 'Bayern' },
    { date: new Date('2026-01-06'), name: 'Heilige Drei Könige', state: 'Bayern' },
    { date: new Date('2026-04-03'), name: 'Karfreitag', state: 'Bayern' },
    { date: new Date('2026-04-06'), name: 'Ostermontag', state: 'Bayern' },
    { date: new Date('2026-05-01'), name: 'Tag der Arbeit', state: 'Bayern' },
    { date: new Date('2026-05-14'), name: 'Christi Himmelfahrt', state: 'Bayern' },
    { date: new Date('2026-05-25'), name: 'Pfingstmontag', state: 'Bayern' },
    { date: new Date('2026-06-04'), name: 'Fronleichnam', state: 'Bayern' },
    { date: new Date('2026-08-15'), name: 'Mariä Himmelfahrt', state: 'Bayern' },
    { date: new Date('2026-10-03'), name: 'Tag der Deutschen Einheit', state: 'Bayern' },
    { date: new Date('2026-11-01'), name: 'Allerheiligen', state: 'Bayern' },
    { date: new Date('2026-12-25'), name: '1. Weihnachtstag', state: 'Bayern' },
    { date: new Date('2026-12-26'), name: '2. Weihnachtstag', state: 'Bayern' },
  ];

  for (const h of holidays) {
    await prisma.holiday.upsert({
      where: { date_state: { date: h.date, state: h.state! } },
      update: {},
      create: h,
    });
  }

  console.log(`Seeded ${holidays.length} Bayern Feiertage`);
  console.log('\n=== SEED COMPLETE ===');
  console.log('Admin Login:    admin@club.de  /  admin123');
  console.log('Employee Login: cathi@club.de  /  pass123');
  console.log('(alle Mitarbeiter nutzen pass123)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
