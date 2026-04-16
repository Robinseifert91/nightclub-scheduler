/**
 * Setzt alle aktiven Mitarbeiter für die nächsten 3 Monate auf AVAILABLE.
 * Nur für Testzwecke.
 *
 * Ausführen: npx ts-node prisma/seed-availability.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Alle Mitarbeiter außer Inaktiv
  const users = await prisma.user.findMany({
    where: { status: { not: 'Inaktiv' } },
    select: { id: true, firstName: true, lastName: true },
  });

  console.log(`Gefundene Mitarbeiter: ${users.length}`);

  // Datumsbereich: heute bis in 3 Monate (immer UTC-Mitternacht)
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const end = new Date(today);
  end.setUTCMonth(end.getUTCMonth() + 3);

  // Alle Tage sammeln (nur Mo–Sa, kein Sonntag) – UTC-Wochentag
  const dates: Date[] = [];
  const cursor = new Date(today);
  while (cursor <= end) {
    const dow = cursor.getUTCDay(); // 0=So, 6=Sa
    if (dow !== 0) {               // Sonntag ausschließen
      dates.push(new Date(cursor));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  console.log(`Tage (Mo–Sa): ${dates.length}  ×  ${users.length} MA = ${dates.length * users.length} Einträge`);

  // Bulk-Upsert in Batches (je 500)
  const batchSize = 500;
  let total = 0;

  for (const user of users) {
    const records = dates.map(date => ({
      userId: user.id,
      date,
      status: 'AVAILABLE' as const,
      preferredBar: null,
      shiftPreference: null,
      notes: null,
    }));

    // In Batches aufteilen
    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);
      await prisma.availability.createMany({
        data: batch,
        skipDuplicates: true, // Vorhandene Einträge nicht überschreiben
      });
      total += batch.length;
    }

    console.log(`  ✓ ${user.firstName} ${user.lastName}`);
  }

  console.log(`\nFertig! ${total} Einträge erstellt/übersprungen.`);
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
