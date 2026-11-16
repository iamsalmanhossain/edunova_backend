import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'crypto';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

async function seedCampus() {
  console.log('🌱 Seeding Campus Facilities, Photo Gallery, and Campus Life...');

  const kipi = await prisma.institute.findFirst({
    where: { isActive: true, deletedAt: null },
  });

  if (!kipi) {
    throw new Error('Active institute (KIPI) not found. Run main seed first.');
  }

  // 1. Seed Facilities
  console.log('🏢 Seeding Campus Facilities...');
  const facilitiesData = [
    {
      title: 'Advanced Computing & AI Laboratory',
      slug: 'advanced-computing-ai-lab',
      category: 'LABORATORY',
      description:
        'State-of-the-art computer laboratory featuring 60 high-performance workstations, high-speed fiber-optic network, dedicated GPU test servers for AI and machine learning model training, and licensed simulation suites.',
      imageUrl:
        'https://images.unsplash.com/photo-1562774053-701939374585?q=80&w=1200&auto=format&fit=crop',
      features: [
        '60 High-end Workstations',
        'Gigabit LAN & WiFi 6',
        'Dual-display Developer Desks',
        'Cloud Server Integration',
      ],
      order: 1,
    },
    {
      title: 'Central Engineering Workshop & CNC Lab',
      slug: 'central-engineering-workshop',
      category: 'WORKSHOP',
      description:
        'Comprehensive mechanical and electro-mechanical workshop equipped with heavy-duty precision lathes, CNC milling machines, TIG/MIG welding booths, and metrology measurement tools.',
      imageUrl:
        'https://images.unsplash.com/photo-1581092160607-ee22621dd758?q=80&w=1200&auto=format&fit=crop',
      features: [
        'CNC Milling & Lathes',
        'TIG & MIG Welding Stations',
        'Precision Metrology Tools',
        'Certified Safety Standards',
      ],
      order: 2,
    },
    {
      title: 'Modern Digital Library & Research Commons',
      slug: 'modern-digital-library',
      category: 'LIBRARY',
      description:
        'Over 25,000 physical technical titles, international engineering journals, along with 40 research terminals offering institutional access to IEEE, Springer, and ACM digital libraries.',
      imageUrl:
        'https://images.unsplash.com/photo-1521587760476-6c12a4b040da?q=80&w=1200&auto=format&fit=crop',
      features: [
        '25,000+ Technical Books',
        '40 Research Terminals',
        'Quiet Study Cubicles',
        'E-book & Journal Archives',
      ],
      order: 3,
    },
    {
      title: 'Refrigeration & Air Conditioning (RAC) Thermal Lab',
      slug: 'rac-thermal-lab',
      category: 'WORKSHOP',
      description:
        'Specialized thermal engineering facility featuring industrial chillers, cold storage simulators, inverter compressor test systems, and eco-friendly refrigerant recovery units.',
      imageUrl:
        'https://images.unsplash.com/photo-1581092335397-9583fe92d232?q=80&w=1200&auto=format&fit=crop',
      features: [
        'Industrial Cold Room Simulator',
        'Eco-refrigerant Diagnostics',
        'Psychrometric Chambers',
        'Energy Efficiency Benches',
      ],
      order: 4,
    },
  ];

  for (const f of facilitiesData) {
    const existing = await prisma.campusFacility.findFirst({
      where: { instituteId: kipi.id, slug: f.slug },
    });
    if (existing) {
      await prisma.campusFacility.update({
        where: { id: existing.id },
        data: { ...f, deletedAt: null, isPublished: true },
      });
    } else {
      await prisma.campusFacility.create({
        data: { ...f, instituteId: kipi.id },
      });
    }
  }
  console.log(`✅ Seeded ${facilitiesData.length} Campus Facilities.`);

  // 2. Seed Photo Gallery Albums
  console.log('📸 Seeding Photo Gallery Albums...');
  const galleriesData = [
    {
      title: 'Annual Technical Exhibition & Project Showcase 2026',
      slug: 'tech-exhibition-2026',
      category: 'EVENTS',
      description:
        'A comprehensive showcase of innovative student engineering projects, IoT automated devices, robotics prototypes, and software platforms developed by KIPI departments.',
      coverImage:
        'https://images.unsplash.com/photo-1531482615713-2afd69097998?q=80&w=1200&auto=format&fit=crop',
      images: [
        {
          id: randomUUID(),
          url: 'https://images.unsplash.com/photo-1531482615713-2afd69097998?q=80&w=1200&auto=format&fit=crop',
          caption: 'Students demonstrating AI-powered surveillance robot',
          order: 1,
          uploadedAt: new Date().toISOString(),
        },
        {
          id: randomUUID(),
          url: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?q=80&w=1200&auto=format&fit=crop',
          caption: 'Hardware prototype debugging session at exhibition booth',
          order: 2,
          uploadedAt: new Date().toISOString(),
        },
        {
          id: randomUUID(),
          url: 'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?q=80&w=1200&auto=format&fit=crop',
          caption: 'Autonomous line follower robot live track trial',
          order: 3,
          uploadedAt: new Date().toISOString(),
        },
        {
          id: randomUUID(),
          url: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?q=80&w=1200&auto=format&fit=crop',
          caption: 'Award ceremony for best engineering innovation award',
          order: 4,
          uploadedAt: new Date().toISOString(),
        },
      ],
      eventDate: new Date('2026-03-15'),
      order: 1,
    },
    {
      title: 'Modern Engineering Labs & Academic Infrastructure',
      slug: 'engineering-labs-infrastructure',
      category: 'LABS',
      description:
        'Glimpses inside the high-tech computer laboratories, electronics prototyping benches, and mechanical testing workshops.',
      coverImage:
        'https://images.unsplash.com/photo-1581092335397-9583fe92d232?q=80&w=1200&auto=format&fit=crop',
      images: [
        {
          id: randomUUID(),
          url: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?q=80&w=1200&auto=format&fit=crop',
          caption: 'Main Computer Network & Software Lab',
          order: 1,
          uploadedAt: new Date().toISOString(),
        },
        {
          id: randomUUID(),
          url: 'https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?q=80&w=1200&auto=format&fit=crop',
          caption: 'Electronics Oscilloscope Testing Bench',
          order: 2,
          uploadedAt: new Date().toISOString(),
        },
        {
          id: randomUUID(),
          url: 'https://images.unsplash.com/photo-1532094349884-543bc11b234d?q=80&w=1200&auto=format&fit=crop',
          caption: 'Food Chemistry and Microbiology Station',
          order: 3,
          uploadedAt: new Date().toISOString(),
        },
      ],
      eventDate: new Date('2026-02-10'),
      order: 2,
    },
    {
      title: 'Campus Greenery & Student Life at KIPI',
      slug: 'campus-greenery-student-life',
      category: 'CAMPUS',
      description:
        'Peaceful environment, lush gardens, student leisure spaces, and architectural vistas across the KIPI campus.',
      coverImage:
        'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?q=80&w=1200&auto=format&fit=crop',
      images: [
        {
          id: randomUUID(),
          url: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?q=80&w=1200&auto=format&fit=crop',
          caption: 'Main academic building facade and green courtyard',
          order: 1,
          uploadedAt: new Date().toISOString(),
        },
        {
          id: randomUUID(),
          url: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?q=80&w=1200&auto=format&fit=crop',
          caption: 'Graduation and convocation celebration day',
          order: 2,
          uploadedAt: new Date().toISOString(),
        },
        {
          id: randomUUID(),
          url: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?q=80&w=1200&auto=format&fit=crop',
          caption: 'Peer study circle at central library courtyard',
          order: 3,
          uploadedAt: new Date().toISOString(),
        },
      ],
      eventDate: new Date('2026-01-20'),
      order: 3,
    },
  ];

  for (const g of galleriesData) {
    const existing = await prisma.campusGallery.findFirst({
      where: { instituteId: kipi.id, slug: g.slug },
    });
    if (existing) {
      await prisma.campusGallery.update({
        where: { id: existing.id },
        data: {
          title: g.title,
          category: g.category,
          description: g.description,
          coverImage: g.coverImage,
          images: g.images,
          eventDate: g.eventDate,
          order: g.order,
          deletedAt: null,
          isPublished: true,
        },
      });
    } else {
      await prisma.campusGallery.create({
        data: {
          instituteId: kipi.id,
          title: g.title,
          slug: g.slug,
          category: g.category,
          description: g.description,
          coverImage: g.coverImage,
          images: g.images,
          eventDate: g.eventDate,
          order: g.order,
          isPublished: true,
        },
      });
    }
  }
  console.log(`✅ Seeded ${galleriesData.length} Photo Gallery Albums.`);

  // 3. Seed Campus Life
  console.log('⚽ Seeding Campus Life Clubs & Activities...');
  const campusLifeData = [
    {
      title: 'Polytechnic Robotics & AI Club',
      category: 'CLUB',
      description:
        'Hands-on microcontrollers, IoT development, line-follower robots, competitive exhibitions, and hackathons.',
      imageUrl:
        'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?q=80&w=1000&auto=format&fit=crop',
      activities: [
        'Microcontroller Workshops (Arduino/ESP32)',
        'National Robo-Fight Competition',
        'IoT Smart City Hackathon',
        'Autonomous Drone Research',
      ],
      contactEmail: 'robotics.club@kipi.edu.bd',
      order: 1,
    },
    {
      title: 'Computer Programming Society',
      category: 'CLUB',
      description:
        'Algorithmic contests, web application hackathons, open source development meetups, and competitive coding problem solving.',
      imageUrl:
        'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?q=80&w=1000&auto=format&fit=crop',
      activities: [
        'Intra-Polytechnic ICPC Style Contest',
        'Full-stack Next.js & NestJS Sprints',
        'Open-Source Hacktoberfest Workshops',
        'Weekly LeetCode/Codeforces Sessions',
      ],
      contactEmail: 'programming.society@kipi.edu.bd',
      order: 2,
    },
    {
      title: 'Annual Sports & Cultural Festival',
      category: 'EVENT',
      description:
        'Intra-department cricket, football, debate competitions, cultural performances, and national day observances.',
      imageUrl:
        'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?q=80&w=1000&auto=format&fit=crop',
      activities: [
        'Inter-Department Cricket Tournament',
        'Annual Cultural Gala & Musical Evening',
        'Parliamentary Debate Championship',
        'Badminton Winter League',
      ],
      contactEmail: 'sports.council@kipi.edu.bd',
      order: 3,
    },
  ];

  for (const c of campusLifeData) {
    const existing = await prisma.campusLife.findFirst({
      where: { instituteId: kipi.id, title: c.title },
    });
    if (existing) {
      await prisma.campusLife.update({
        where: { id: existing.id },
        data: { ...c, deletedAt: null, isPublished: true },
      });
    } else {
      await prisma.campusLife.create({
        data: { ...c, instituteId: kipi.id },
      });
    }
  }
  console.log(`✅ Seeded ${campusLifeData.length} Campus Life Items.`);

  console.log('\n🎉 Campus seed finished successfully!');
}

seedCampus()
  .catch((err) => {
    console.error('❌ Campus seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
