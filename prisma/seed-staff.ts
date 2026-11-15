import 'dotenv/config';
import {
  InstitutionStaffRole,
  PrismaClient,
  Shift,
  StaffSource,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

async function seedStaff() {
  console.log('🌱 Starting InstitutionStaff demo seed...');

  const institute = await prisma.institute.findFirst({
    where: { isActive: true },
  });

  if (!institute) {
    console.error('❌ No active institute found. Please run main database seed first.');
    return;
  }

  console.log(`🏫 Target Institute: ${institute.name} (${institute.id})`);

  // Fetch departments
  const departments = await prisma.department.findMany({
    where: { deletedAt: null },
  });
  const cst = departments.find((d) => d.code === 'CST') || departments[0];
  const ent = departments.find((d) => d.code === 'ENT') || departments[1] || cst;
  const food = departments.find((d) => d.code === 'FOOD') || departments[2] || cst;
  const rac = departments.find((d) => d.code === 'RAC') || departments[3] || cst;

  // 1. Sync all existing teachers into InstitutionStaff first
  console.log('🔄 Syncing existing registered teachers into InstitutionStaff...');
  const teachers = await prisma.teacherProfile.findMany({
    where: {
      instituteId: institute.id,
      user: { deletedAt: null },
    },
    include: { user: true },
  });

  for (const tp of teachers) {
    let staffRole: InstitutionStaffRole = InstitutionStaffRole.INSTRUCTOR;
    const dLower = (tp.designation || '').toLowerCase();
    if (dLower.includes('principal') || dLower.includes('অধ্যক্ষ')) {
      staffRole = InstitutionStaffRole.PRINCIPAL;
    } else if (dLower.includes('chief') || dLower.includes('প্রধান')) {
      staffRole = InstitutionStaffRole.CHIEF_INSTRUCTOR;
    } else if (dLower.includes('junior') || dLower.includes('জুনিয়র')) {
      staffRole = InstitutionStaffRole.JUNIOR_INSTRUCTOR;
    }

    await prisma.institutionStaff.upsert({
      where: {
        instituteId_userId: {
          instituteId: tp.instituteId,
          userId: tp.userId,
        },
      },
      update: {
        departmentId: tp.departmentId,
        designation: tp.designation || 'Instructor',
        role: staffRole,
        shift: tp.shift,
        name: tp.user.name,
        email: tp.user.email,
        phone: tp.user.phone,
        avatarUrl: tp.user.avatarUrl,
        deletedAt: null,
      },
      create: {
        instituteId: tp.instituteId,
        userId: tp.userId,
        departmentId: tp.departmentId,
        name: tp.user.name,
        email: tp.user.email,
        phone: tp.user.phone,
        avatarUrl: tp.user.avatarUrl,
        designation: tp.designation || 'Instructor',
        role: staffRole,
        shift: tp.shift,
        source: StaffSource.AUTO_TEACHER,
        isPublished: true,
        displayOrder: staffRole === InstitutionStaffRole.PRINCIPAL ? 1 : 10,
      },
    });
  }
  console.log(`✅ Synced ${teachers.length} registered teachers.`);

  // 2. Demo Non-User & Section Staff Data across all roles & shifts
  const demoStaffList = [
    // 👑 Principal
    {
      name: 'Engr. Md. Abdul Hannan',
      email: 'principal@kipi.edu.bd',
      phone: '01711000001',
      designation: 'Principal',
      role: InstitutionStaffRole.PRINCIPAL,
      shift: null,
      departmentId: null,
      displayOrder: 1,
    },

    // 👨‍🏫 Instructors
    {
      name: 'Engr. Mohammad Rafiqul Islam',
      email: 'ci.cst@kipi.edu.bd',
      phone: '01711000002',
      designation: 'Chief Instructor & Head of Department',
      role: InstitutionStaffRole.CHIEF_INSTRUCTOR,
      shift: Shift.FIRST_SHIFT,
      departmentId: cst?.id || null,
      displayOrder: 2,
    },
    {
      name: 'Shamima Nasrin',
      email: 'instructor.ent@kipi.edu.bd',
      phone: '01711000003',
      designation: 'Instructor (Electronics)',
      role: InstitutionStaffRole.INSTRUCTOR,
      shift: Shift.FIRST_SHIFT,
      departmentId: ent?.id || null,
      displayOrder: 3,
    },
    {
      name: 'Md. Kamrul Hasan',
      email: 'jr.rac@kipi.edu.bd',
      phone: '01711000004',
      designation: 'Junior Instructor (RAC)',
      role: InstitutionStaffRole.JUNIOR_INSTRUCTOR,
      shift: Shift.SECOND_SHIFT,
      departmentId: rac?.id || null,
      displayOrder: 4,
    },

    // 🏢 Administrative Section
    {
      name: 'Md. Anisur Rahman',
      email: 'admin.office@kipi.edu.bd',
      phone: '01711000010',
      designation: 'Head Clerk',
      role: InstitutionStaffRole.ADMINISTRATIVE_SECTION,
      shift: Shift.FIRST_SHIFT,
      departmentId: null,
      displayOrder: 5,
    },
    {
      name: 'Mst. Rokeya Begum',
      email: 'rokeya.admin@kipi.edu.bd',
      phone: '01711000011',
      designation: 'Office Assistant cum Computer Typist',
      role: InstitutionStaffRole.ADMINISTRATIVE_SECTION,
      shift: Shift.SECOND_SHIFT,
      departmentId: null,
      displayOrder: 6,
    },

    // 💰 Accounts Section
    {
      name: 'Kazi Faruk Ahmed',
      email: 'accounts@kipi.edu.bd',
      phone: '01711000020',
      designation: 'Chief Accountant',
      role: InstitutionStaffRole.ACCOUNTS_SECTION,
      shift: Shift.FIRST_SHIFT,
      departmentId: null,
      displayOrder: 7,
    },
    {
      name: 'Md. Saiful Islam',
      email: 'cashier@kipi.edu.bd',
      phone: '01711000021',
      designation: 'Cashier',
      role: InstitutionStaffRole.ACCOUNTS_SECTION,
      shift: Shift.FIRST_SHIFT,
      departmentId: null,
      displayOrder: 8,
    },

    // 💼 Job Placement Cell
    {
      name: 'Engr. Tariqul Islam',
      email: 'placement@kipi.edu.bd',
      phone: '01711000030',
      designation: 'Job Placement & Industrial Liaison Officer',
      role: InstitutionStaffRole.JOB_PLACEMENT_CELL,
      shift: Shift.FIRST_SHIFT,
      departmentId: null,
      displayOrder: 9,
    },

    // ⚜️ Rover Scout Unit
    {
      name: 'Md. Mahbubur Rahman',
      email: 'scout@kipi.edu.bd',
      phone: '01711000040',
      designation: 'Rover Scout Leader & Physical Instructor',
      role: InstitutionStaffRole.ROVER_SCOUT_UNIT,
      shift: Shift.FIRST_SHIFT,
      departmentId: null,
      displayOrder: 10,
    },

    // 📦 Store Section
    {
      name: 'Md. Nasir Uddin',
      email: 'store@kipi.edu.bd',
      phone: '01711000050',
      designation: 'Store Keeper',
      role: InstitutionStaffRole.STORE_SECTION,
      shift: Shift.FIRST_SHIFT,
      departmentId: null,
      displayOrder: 11,
    },

    // 🛡️ Security Section
    {
      name: 'Md. Abul Kashem',
      email: 'security.lead@kipi.edu.bd',
      phone: '01711000060',
      designation: 'Security Inspector & Head Guard',
      role: InstitutionStaffRole.SECURITY_SECTION,
      shift: Shift.FIRST_SHIFT,
      departmentId: null,
      displayOrder: 12,
    },
    {
      name: 'Md. Jahangir Alam',
      email: 'guard.night@kipi.edu.bd',
      phone: '01711000061',
      designation: 'Security Guard (Night Shift)',
      role: InstitutionStaffRole.SECURITY_SECTION,
      shift: Shift.SECOND_SHIFT,
      departmentId: null,
      displayOrder: 13,
    },

    // 📖 Library
    {
      name: 'Begum Nurun Nahar',
      email: 'library@kipi.edu.bd',
      phone: '01711000070',
      designation: 'Librarian',
      role: InstitutionStaffRole.LIBRARY,
      shift: Shift.FIRST_SHIFT,
      departmentId: null,
      displayOrder: 14,
    },
    {
      name: 'Md. Monirul Islam',
      email: 'asst.library@kipi.edu.bd',
      phone: '01711000071',
      designation: 'Assistant Librarian',
      role: InstitutionStaffRole.LIBRARY,
      shift: Shift.SECOND_SHIFT,
      departmentId: null,
      displayOrder: 15,
    },

    // 🧹 Fourth Class Employee Revenue
    {
      name: 'Md. Dulal Miah',
      email: null,
      phone: '01711000080',
      designation: 'MLSS (Office Peon - Academic)',
      role: InstitutionStaffRole.FOURTH_CLASS_EMPLOYEE_REVENUE,
      shift: Shift.FIRST_SHIFT,
      departmentId: null,
      displayOrder: 16,
    },
    {
      name: 'Md. Shofiqul Islam',
      email: null,
      phone: '01711000081',
      designation: 'Lab Attendant (CST Hardware Lab)',
      role: InstitutionStaffRole.FOURTH_CLASS_EMPLOYEE_REVENUE,
      shift: Shift.FIRST_SHIFT,
      departmentId: cst?.id || null,
      displayOrder: 17,
    },
    {
      name: 'Abdul Barek',
      email: null,
      phone: '01711000082',
      designation: 'Office Peon (Admin Building)',
      role: InstitutionStaffRole.FOURTH_CLASS_EMPLOYEE_REVENUE,
      shift: Shift.SECOND_SHIFT,
      departmentId: null,
      displayOrder: 18,
    },

    // 🛠️ Outsourced Staff
    {
      name: 'Suman Das',
      email: null,
      phone: '01711000090',
      designation: 'Campus Cleaning Staff (Outsourced)',
      role: InstitutionStaffRole.OUTSOURCED_STAFF,
      shift: Shift.FIRST_SHIFT,
      departmentId: null,
      displayOrder: 19,
    },
    {
      name: 'Md. Harun-ur-Rashid',
      email: null,
      phone: '01711000091',
      designation: 'Night Watchman & Gate Keeper (Outsourced)',
      role: InstitutionStaffRole.OUTSOURCED_STAFF,
      shift: Shift.SECOND_SHIFT,
      departmentId: null,
      displayOrder: 20,
    },
  ];

  console.log(`🌱 Seeding ${demoStaffList.length} staff records...`);

  for (const staff of demoStaffList) {
    // Check if staff already exists with same name and role in institute
    const existing = await prisma.institutionStaff.findFirst({
      where: {
        instituteId: institute.id,
        name: staff.name,
        role: staff.role,
      },
    });

    if (existing) {
      await prisma.institutionStaff.update({
        where: { id: existing.id },
        data: {
          designation: staff.designation,
          email: staff.email,
          phone: staff.phone,
          departmentId: staff.departmentId,
          shift: staff.shift,
          displayOrder: staff.displayOrder,
          deletedAt: null,
          isPublished: true,
        },
      });
    } else {
      await prisma.institutionStaff.create({
        data: {
          instituteId: institute.id,
          name: staff.name,
          email: staff.email,
          phone: staff.phone,
          designation: staff.designation,
          role: staff.role,
          shift: staff.shift,
          departmentId: staff.departmentId,
          source: StaffSource.MANUAL,
          isPublished: true,
          displayOrder: staff.displayOrder,
        },
      });
    }
  }

  console.log('🎉 Successfully seeded InstitutionStaff demo data!');
  console.log('All roles represented:');
  console.log(' - PRINCIPAL');
  console.log(' - CHIEF_INSTRUCTOR, INSTRUCTOR, JUNIOR_INSTRUCTOR');
  console.log(' - ADMINISTRATIVE_SECTION');
  console.log(' - ACCOUNTS_SECTION');
  console.log(' - JOB_PLACEMENT_CELL');
  console.log(' - ROVER_SCOUT_UNIT');
  console.log(' - STORE_SECTION');
  console.log(' - SECURITY_SECTION');
  console.log(' - LIBRARY');
  console.log(' - FOURTH_CLASS_EMPLOYEE_REVENUE');
  console.log(' - OUTSOURCED_STAFF');
  console.log('Across FIRST_SHIFT and SECOND_SHIFT!');
}

seedStaff()
  .catch((e) => {
    console.error('❌ Error seeding staff:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
