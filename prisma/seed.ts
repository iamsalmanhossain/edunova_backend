import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  const kpi = await prisma.institute.upsert({
    where: { code: 'KIPI' },
    update: {
      division: 'Dhaka',
      district: 'Kishoreganj',
    },
    create: {
      name: 'Kishoreganj Polytechnic Institute',
      code: 'KIPI',
      division: 'Dhaka',
      district: 'Kishoreganj',
      address: 'Kishoreganj, Dhaka Division, Bangladesh',
      isActive: true,
      website:'https://kishoreganj.polytech.gov.bd'
    },
  });

  console.log(`✅ Seeded default institute: ${kpi.name} (${kpi.code}) in ${kpi.district}, ${kpi.division}`);
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
