import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

async function seedDeveloper() {
  console.log('🌱 Seeding Developer Profile...');

  const existing = await prisma.developer.findFirst({
    where: { deletedAt: null },
  });

  const developerData = {
    name: 'Md Salman Hossain',
    title: 'Full Stack Developer & Systems Architect',
    tagline: 'Next.js 16 Architect • NestJS Specialist • Enterprise Full Stack Engineer',
    bio: `EduNova was conceptualized, designed, and architected by Md Salman Hossain to modernize the Bangladesh polytechnic academic ecosystem. 

Recognizing that polytechnic institutes navigate complex operations—including dual-shift scheduling (1st & 2nd Shifts), 8 progressive semesters, multi-department practical marks, and strict BTEB/DTE accreditation—Salman built EduNova from scratch as an enterprise-grade digital campus platform.

By uniting students, faculty members, heads of departments, and institutional leadership under a resilient, high-speed architecture, EduNova eliminates administrative friction and empowers 2,800+ students with automated grade calculation, attendance analytics, and dynamic campus exploration.`,
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=800&auto=format&fit=crop',
    skills: [
      'Next.js 16 (App Router)',
      'TypeScript',
      'NestJS',
      'PostgreSQL',
      'Prisma ORM',
      'Tailwind CSS',
      'Zustand',
      'Docker & Cloud Architecture',
      'Enterprise RBAC & Security',
      'REST & Microservices',
    ],
    githubUrl: 'https://github.com/salman-hossain',
    linkedinUrl: 'https://linkedin.com/in/salman-hossain',
    portfolioUrl: 'https://salmanhossain.dev',
    email: 'contact@salmanhossain.dev',
    phone: '+880 1711-100001',
    location: 'Dhaka / Kishoreganj, Bangladesh',
    isAvailableForHire: true,
    isPublished: true,
  };

  if (existing) {
    console.log(`Updating existing developer profile (${existing.id})...`);
    await prisma.developer.update({
      where: { id: existing.id },
      data: developerData,
    });
    console.log('✅ Developer profile updated successfully.');
  } else {
    console.log('Creating initial developer profile...');
    const created = await prisma.developer.create({
      data: developerData,
    });
    console.log(`✅ Developer profile created with ID: ${created.id}`);
  }

  await prisma.$disconnect();
}

seedDeveloper().catch((e) => {
  console.error('❌ Error seeding developer:', e);
  process.exit(1);
});
