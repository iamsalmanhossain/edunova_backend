import 'dotenv/config';
import {
  AccountStatus,
  AttendanceSessionStatus,
  AttendanceStatus,
  AttendanceType,
  ExamType,
  Gender,
  PrismaClient,
  ResultPublicationStatus,
  Shift,
  TeacherApprovalStatus,
  UserRole,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

// Bengali first and last names for generating realistic student rosters
const FIRST_NAMES_MALE = [
  'Md. Salman', 'Tanvir Hasan', 'Arifur Rahman', 'Mehedi Hasan', 'Shahadat',
  'Rakibul Islam', 'Mahfuzur', 'Nazmul Huda', 'Sabbir Ahmed', 'Fahim',
  'Shakil Ahmed', 'Rafiul Islam', 'Imran Hossain', 'Nahid Hasan', 'Sohanur',
  'Ashiqur Rahman', 'Jubayer Ahmed', 'Kamrul Hasan', 'Mizanur Rahman', 'Al-Amin',
  'Rashedul Islam', 'Tariqul Islam', 'Nayeem', 'Shuvo', 'Hasan Mahmud',
];

const FIRST_NAMES_FEMALE = [
  'Ayesha', 'Sadia', 'Fatema', 'Nusrat Jahan', 'Samia Akter',
  'Sumaiya', 'Mst. Jannatul', 'Tahmina', 'Israt Jahan', 'Rina Akter',
  'Farhana', 'Sharmin', 'Nigar Sultana', 'Tania Sultana', 'Sabrina',
  'Humaira', 'Marufa', 'Khadija', 'Tasnim', 'Rokeya',
];

const LAST_NAMES = [
  'Hossain', 'Ahmed', 'Rahman', 'Islam', 'Ali', 'Khan', 'Sarker',
  'Chowdhury', 'Miah', 'Sheikh', 'Bhuiyan', 'Akter', 'Khatun', 'Hasan',
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

function getRandomElement<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function calcGrade(obtainedMarks: number) {
  if (obtainedMarks >= 80) return { grade: 'A+', gp: 4.0 };
  if (obtainedMarks >= 75) return { grade: 'A', gp: 3.75 };
  if (obtainedMarks >= 70) return { grade: 'A-', gp: 3.5 };
  if (obtainedMarks >= 65) return { grade: 'B+', gp: 3.25 };
  if (obtainedMarks >= 60) return { grade: 'B', gp: 3.0 };
  if (obtainedMarks >= 55) return { grade: 'B-', gp: 2.75 };
  if (obtainedMarks >= 50) return { grade: 'C+', gp: 2.5 };
  if (obtainedMarks >= 45) return { grade: 'C', gp: 2.25 };
  if (obtainedMarks >= 40) return { grade: 'D', gp: 2.0 };
  return { grade: 'F', gp: 0.0 };
}

async function main() {
  console.log('🌱 Starting EduNova database seeding...');

  console.log('🧹 Cleaning existing database records...');
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE 
      "attendance_records",
      "attendance_sessions",
      "student_marks",
      "exams",
      "audit_logs",
      "auth_sessions",
      "password_reset_tokens",
      "email_verification_tokens",
      "student_profiles",
      "teacher_profiles",
      "institute_departments",
      "subjects",
      "departments",
      "users",
      "institution_staffs",
      "institutes"
    CASCADE;
  `);
  console.log('✨ All old data truncated successfully.');

  // Standard password for all seeded users
  const defaultPassword = 'Password123!';
  const passwordHash = await argon2.hash(defaultPassword, {
    type: argon2.argon2id,
  });

  // ==========================================
  // 1. Seed Kishoreganj Polytechnic Institute (ONLY)
  // ==========================================
  console.log('🏫 Seeding Kishoreganj Polytechnic Institute...');

  const targetKipiId = 'a26f5d5c-08d5-4dcd-9d2b-41944d52a14b';
  let kipi = await prisma.institute.findFirst({
    where: {
      OR: [{ id: targetKipiId }, { code: 'KIPI' }],
    },
  });

  if (kipi) {
    kipi = await prisma.institute.update({
      where: { id: kipi.id },
      data: {
        name: 'Kishoreganj Polytechnic Institute',
        code: 'KIPI',
        division: 'Dhaka',
        district: 'Kishoreganj',
        address: 'Karimganj, Kishoreganj, Bangladesh',
        website: 'https://kishoreganj.polytech.gov.bd',
        isActive: true,
      },
    });
  } else {
    kipi = await prisma.institute.create({
      data: {
        id: targetKipiId,
        name: 'Kishoreganj Polytechnic Institute',
        code: 'KIPI',
        division: 'Dhaka',
        district: 'Kishoreganj',
        address: 'Karimganj, Kishoreganj, Bangladesh',
        website: 'https://kishoreganj.polytech.gov.bd',
        isActive: true,
      },
    });
  }

  console.log(`✅ Institute ready: ${kipi.name} (${kipi.code})`);

  // ==========================================
  // 2. Seed Super Admin & Institute Admin
  // ==========================================
  console.log('👑 Seeding Super Admin and Institute Admin...');

  // Super Admin
  await prisma.user.upsert({
    where: { email: 'admin@edunova.com' },
    update: {
      name: 'System Super Administrator',
      password: passwordHash,
      role: UserRole.SUPER_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
    create: {
      name: 'System Super Administrator',
      email: 'admin@edunova.com',
      phone: '+8801700000001',
      password: passwordHash,
      role: UserRole.SUPER_ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });

  // Institute Admin for KIPI
  await prisma.user.upsert({
    where: { email: 'kipi.admin@edunova.com' },
    update: {
      name: 'KIPI Campus Administrator',
      password: passwordHash,
      role: UserRole.ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
    create: {
      name: 'KIPI Campus Administrator',
      email: 'kipi.admin@edunova.com',
      phone: '+8801700000002',
      password: passwordHash,
      role: UserRole.ADMIN,
      status: AccountStatus.ACTIVE,
      emailVerifiedAt: new Date(),
    },
  });

  console.log('✅ Seeded Super Admin (admin@edunova.com) & Institute Admin (kipi.admin@edunova.com)');

  // ==========================================
  // 3. Seed Exactly 4 Departments: CST, ENT, FOOD, RAC
  // ==========================================
  console.log('🏢 Seeding 4 Departments (CST, ENT, FOOD, RAC)...');

  const departmentsData = [
    {
      code: 'CST',
      name: 'Computer Science & Technology',
      description: 'Department of Computer Science & Technology focusing on software development, computer networks, AI and system administration.',
    },
    {
      code: 'ENT',
      name: 'Electronics Technology',
      description: 'Department of Electronics Technology covering analog & digital circuits, microprocessors, telecommunications, and robotics.',
    },
    {
      code: 'FOOD',
      name: 'Food Technology',
      description: 'Department of Food Technology emphasizing food chemistry, microbiology, food processing, quality control, and safety compliance.',
    },
    {
      code: 'RAC',
      name: 'Refrigeration & Air Conditioning Technology',
      description: 'Department of Refrigeration and Air Conditioning Technology covering HVAC systems, thermal dynamics, commercial refrigeration, and energy management.',
    },
  ];

  const departments: Record<string, any> = {};

  for (const dept of departmentsData) {
    const record = await prisma.department.upsert({
      where: { code: dept.code },
      update: {
        name: dept.name,
        description: dept.description,
      },
      create: {
        name: dept.name,
        code: dept.code,
        description: dept.description,
      },
    });
    departments[dept.code] = record;

    // Link department to KIPI
    await prisma.instituteDepartment.upsert({
      where: {
        instituteId_departmentId: {
          instituteId: kipi.id,
          departmentId: record.id,
        },
      },
      update: { isActive: true },
      create: {
        instituteId: kipi.id,
        departmentId: record.id,
        isActive: true,
      },
    });
  }

  console.log('✅ Seeded 4 Departments and linked to Kishoreganj Polytechnic Institute');

  // ==========================================
  // 4. Seed 2-3 Subjects per Semester (Semesters 1 to 7) for Each Department
  // (NO 8th semester subjects!)
  // ==========================================
  console.log('📚 Seeding Subjects across 7 Semesters for all 4 Departments...');

  const subjectsData = [
    // ----------------------------------------
    // CST: Computer Science & Technology (Sem 1-7)
    // ----------------------------------------
    { dept: 'CST', code: '66611', name: 'Computer Application', semester: 1, credit: 2.0 },
    { dept: 'CST', code: '65911', name: 'Mathematics I', semester: 1, credit: 3.0 },
    { dept: 'CST', code: '65812', name: 'Physical Education & Life Skill', semester: 1, credit: 1.0 },

    { dept: 'CST', code: '66621', name: 'Electrical Engineering Fundamental', semester: 2, credit: 3.0 },
    { dept: 'CST', code: '65921', name: 'Mathematics II', semester: 2, credit: 3.0 },
    { dept: 'CST', code: '65712', name: 'English II', semester: 2, credit: 2.0 },

    { dept: 'CST', code: '66631', name: 'Programming in Python', semester: 3, credit: 3.0 },
    { dept: 'CST', code: '66632', name: 'Digital Electronics', semester: 3, credit: 3.0 },
    { dept: 'CST', code: '65931', name: 'Mathematics III', semester: 3, credit: 3.0 },

    { dept: 'CST', code: '66641', name: 'Data Structure & Algorithms', semester: 4, credit: 4.0 },
    { dept: 'CST', code: '66642', name: 'Web Development Basics', semester: 4, credit: 3.0 },
    { dept: 'CST', code: '66643', name: 'Object Oriented Programming with Java', semester: 4, credit: 3.0 },

    { dept: 'CST', code: '66651', name: 'Database Management Systems', semester: 5, credit: 4.0 },
    { dept: 'CST', code: '66652', name: 'Operating System & Linux Administration', semester: 5, credit: 3.0 },
    { dept: 'CST', code: '66653', name: 'Computer Architecture & Microprocessor', semester: 5, credit: 3.0 },

    { dept: 'CST', code: '66661', name: 'Computer Communication & Networking', semester: 6, credit: 4.0 },
    { dept: 'CST', code: '66662', name: 'Advanced Web Application Engineering', semester: 6, credit: 3.0 },
    { dept: 'CST', code: '66663', name: 'Microcontroller & Embedded Systems', semester: 6, credit: 3.0 },

    { dept: 'CST', code: '66671', name: 'Software Engineering & Agile Project Management', semester: 7, credit: 4.0 },
    { dept: 'CST', code: '66672', name: 'Cyber Security & Network Defense', semester: 7, credit: 3.0 },
    { dept: 'CST', code: '66673', name: 'Cloud Computing & Applied AI', semester: 7, credit: 3.0 },

    // ----------------------------------------
    // ENT: Electronics Technology (Sem 1-7)
    // ----------------------------------------
    { dept: 'ENT', code: '66811', name: 'Basic Electronics', semester: 1, credit: 3.0 },
    { dept: 'ENT', code: '65911', name: 'Mathematics I', semester: 1, credit: 3.0 },
    { dept: 'ENT', code: '66712', name: 'Electrical Engineering Materials', semester: 1, credit: 2.0 },

    { dept: 'ENT', code: '66821', name: 'Analog Electronics I', semester: 2, credit: 3.0 },
    { dept: 'ENT', code: '65921', name: 'Mathematics II', semester: 2, credit: 3.0 },
    { dept: 'ENT', code: '65712', name: 'English II', semester: 2, credit: 2.0 },

    { dept: 'ENT', code: '66831', name: 'Analog Electronics II', semester: 3, credit: 3.0 },
    { dept: 'ENT', code: '66832', name: 'Electronic Measurement & Instruments', semester: 3, credit: 3.0 },
    { dept: 'ENT', code: '65931', name: 'Mathematics III', semester: 3, credit: 3.0 },

    { dept: 'ENT', code: '66841', name: 'Digital Electronics I', semester: 4, credit: 3.0 },
    { dept: 'ENT', code: '66842', name: 'PCB Design & Prototyping', semester: 4, credit: 2.0 },
    { dept: 'ENT', code: '66843', name: 'Audio & Video Engineering', semester: 4, credit: 3.0 },

    { dept: 'ENT', code: '66851', name: 'Digital Electronics II', semester: 5, credit: 3.0 },
    { dept: 'ENT', code: '66852', name: 'Microprocessor & Interfacing', semester: 5, credit: 4.0 },
    { dept: 'ENT', code: '66853', name: 'Industrial Electronics & Power Control', semester: 5, credit: 3.0 },

    { dept: 'ENT', code: '66861', name: 'Telecommunication Networks', semester: 6, credit: 4.0 },
    { dept: 'ENT', code: '66862', name: 'Microwave & Satellite Communication', semester: 6, credit: 3.0 },
    { dept: 'ENT', code: '66863', name: 'Biomedical Instruments & Devices', semester: 6, credit: 3.0 },

    { dept: 'ENT', code: '66871', name: 'VLSI & Embedded System Design', semester: 7, credit: 4.0 },
    { dept: 'ENT', code: '66872', name: 'Optical Fiber Communication', semester: 7, credit: 3.0 },
    { dept: 'ENT', code: '66873', name: 'Robotics & Industrial Automation', semester: 7, credit: 3.0 },

    // ----------------------------------------
    // FOOD: Food Technology (Sem 1-7)
    // ----------------------------------------
    { dept: 'FOOD', code: '66911', name: 'Introduction to Food Technology', semester: 1, credit: 3.0 },
    { dept: 'FOOD', code: '65911', name: 'Mathematics I', semester: 1, credit: 3.0 },
    { dept: 'FOOD', code: '65913', name: 'Chemistry I', semester: 1, credit: 3.0 },

    { dept: 'FOOD', code: '66921', name: 'Food Chemistry I', semester: 2, credit: 3.0 },
    { dept: 'FOOD', code: '65921', name: 'Mathematics II', semester: 2, credit: 3.0 },
    { dept: 'FOOD', code: '65712', name: 'English II', semester: 2, credit: 2.0 },

    { dept: 'FOOD', code: '66931', name: 'Food Microbiology', semester: 3, credit: 3.0 },
    { dept: 'FOOD', code: '66932', name: 'Post-Harvest Technology', semester: 3, credit: 3.0 },
    { dept: 'FOOD', code: '66933', name: 'Food Biochemistry & Human Nutrition', semester: 3, credit: 3.0 },

    { dept: 'FOOD', code: '66941', name: 'Fruits & Vegetables Processing', semester: 4, credit: 4.0 },
    { dept: 'FOOD', code: '66942', name: 'Food Analysis & Quality Control I', semester: 4, credit: 3.0 },
    { dept: 'FOOD', code: '66943', name: 'Food Engineering Fundamentals', semester: 4, credit: 3.0 },

    { dept: 'FOOD', code: '66951', name: 'Grain & Bakery Technology', semester: 5, credit: 4.0 },
    { dept: 'FOOD', code: '66952', name: 'Dairy & Dairy Products Technology', semester: 5, credit: 3.0 },
    { dept: 'FOOD', code: '66953', name: 'Food Fermentation Technology', semester: 5, credit: 3.0 },

    { dept: 'FOOD', code: '66961', name: 'Meat, Poultry & Fish Processing', semester: 6, credit: 4.0 },
    { dept: 'FOOD', code: '66962', name: 'Beverage & Confectionery Technology', semester: 6, credit: 3.0 },
    { dept: 'FOOD', code: '66963', name: 'Food Packaging Technology', semester: 6, credit: 3.0 },

    { dept: 'FOOD', code: '66971', name: 'Food Plant Sanitation & HACCP', semester: 7, credit: 4.0 },
    { dept: 'FOOD', code: '66972', name: 'Food Safety, Regulations & Standards', semester: 7, credit: 3.0 },
    { dept: 'FOOD', code: '66973', name: 'Food Plant Design & Waste Management', semester: 7, credit: 3.0 },

    // ----------------------------------------
    // RAC: Refrigeration & Air Conditioning Technology (Sem 1-7)
    // ----------------------------------------
    { dept: 'RAC', code: '67211', name: 'Basic Refrigeration & Air Conditioning', semester: 1, credit: 3.0 },
    { dept: 'RAC', code: '65911', name: 'Mathematics I', semester: 1, credit: 3.0 },
    { dept: 'RAC', code: '67012', name: 'Mechanical Workshop Practice', semester: 1, credit: 2.0 },

    { dept: 'RAC', code: '67221', name: 'Thermodynamics of RAC Systems', semester: 2, credit: 3.0 },
    { dept: 'RAC', code: '65921', name: 'Mathematics II', semester: 2, credit: 3.0 },
    { dept: 'RAC', code: '65712', name: 'English II', semester: 2, credit: 2.0 },

    { dept: 'RAC', code: '67231', name: 'RAC Electrical Circuits & Controls', semester: 3, credit: 3.0 },
    { dept: 'RAC', code: '67232', name: 'Heat Transfer & Psychrometrics', semester: 3, credit: 3.0 },
    { dept: 'RAC', code: '67233', name: 'RAC Engineering Drawing & CAD', semester: 3, credit: 2.0 },

    { dept: 'RAC', code: '67241', name: 'Domestic Refrigeration Systems', semester: 4, credit: 4.0 },
    { dept: 'RAC', code: '67242', name: 'Commercial Refrigeration Systems', semester: 4, credit: 3.0 },
    { dept: 'RAC', code: '67243', name: 'Piping, Duct Design & Air Distribution', semester: 4, credit: 3.0 },

    { dept: 'RAC', code: '67251', name: 'Comfort & Automobile Air Conditioning', semester: 5, credit: 4.0 },
    { dept: 'RAC', code: '67252', name: 'Industrial Refrigeration & Cold Storage', semester: 5, credit: 3.0 },
    { dept: 'RAC', code: '67253', name: 'Compressors, Condensers & Evaporators', semester: 5, credit: 3.0 },

    { dept: 'RAC', code: '67261', name: 'Central Air Conditioning Plants', semester: 6, credit: 4.0 },
    { dept: 'RAC', code: '67262', name: 'Refrigerant Safety & Environmental Standards', semester: 6, credit: 3.0 },
    { dept: 'RAC', code: '67263', name: 'RAC Control Systems & Automation', semester: 6, credit: 3.0 },

    { dept: 'RAC', code: '67271', name: 'Cryogenics & Low Temperature Refrigeration', semester: 7, credit: 4.0 },
    { dept: 'RAC', code: '67272', name: 'RAC Plant Maintenance & Troubleshooting', semester: 7, credit: 3.0 },
    { dept: 'RAC', code: '67273', name: 'HVAC Design, Energy Efficiency & Green Building', semester: 7, credit: 3.0 },
  ];

  for (const sub of subjectsData) {
    const departmentId = departments[sub.dept].id;
    await prisma.subject.upsert({
      where: {
        departmentId_code: {
          departmentId,
          code: sub.code,
        },
      },
      update: {
        name: sub.name,
        semester: sub.semester,
        credit: sub.credit,
      },
      create: {
        departmentId,
        code: sub.code,
        name: sub.name,
        semester: sub.semester,
        credit: sub.credit,
      },
    });
  }

  console.log(`✅ Seeded ${subjectsData.length} Subjects across Semesters 1 to 7 (21 per dept)`);

  // ==========================================
  // 5. Seed Exactly 8 Teachers: 4 Departments x 2 Shifts
  // ==========================================
  console.log('👨‍🏫 Seeding exactly 8 Teachers across 4 Departments and 2 Shifts...');

  const teachersData = [
    // CST
    {
      name: 'Engr. Mahmudul Hasan',
      email: 'teacher1@gmail.com',
      phone: '+8801711100001',
      deptCode: 'CST',
      shift: Shift.FIRST_SHIFT,
      designation: 'Chief Instructor & Head of Department',
      qualification: 'M.Sc in CSE, BUET',
      gender: Gender.MALE,
      bloodGroup: 'A+',
    },
    {
      name: 'Engr. Sadia Afrin',
      email: 'teacher2@gmail.com',
      phone: '+8801711100002',
      deptCode: 'CST',
      shift: Shift.SECOND_SHIFT,
      designation: 'Senior Instructor (Computer)',
      qualification: 'B.Sc in CSE, RUET',
      gender: Gender.FEMALE,
      bloodGroup: 'B+',
    },
    // ENT
    {
      name: 'Engr. Rafiqul Islam',
      email: 'teacher3@gmail.com',
      phone: '+8801711100003',
      deptCode: 'ENT',
      shift: Shift.FIRST_SHIFT,
      designation: 'Chief Instructor (Electronics)',
      qualification: 'B.Sc in EEE, KUET',
      gender: Gender.MALE,
      bloodGroup: 'O+',
    },
    {
      name: 'Engr. Nasrin Sultana',
      email: 'teacher4@gmail.com',
      phone: '+8801711100004',
      deptCode: 'ENT',
      shift: Shift.SECOND_SHIFT,
      designation: 'Senior Instructor (Electronics)',
      qualification: 'B.Sc in EEE, IUT',
      gender: Gender.FEMALE,
      bloodGroup: 'AB+',
    },
    // FOOD
    {
      name: 'Engr. Tariqul Anam',
      email: 'teacher5@gmail.com',
      phone: '+8801711100005',
      deptCode: 'FOOD',
      shift: Shift.FIRST_SHIFT,
      designation: 'Chief Instructor & Head of Food Technology',
      qualification: 'M.Sc in Food Engineering, BAU',
      gender: Gender.MALE,
      bloodGroup: 'B+',
    },
    {
      name: 'Engr. Farhana Yeasmin',
      email: 'teacher6@gmail.com',
      phone: '+8801711100006',
      deptCode: 'FOOD',
      shift: Shift.SECOND_SHIFT,
      designation: 'Instructor (Food Technology)',
      qualification: 'B.Sc in Food Technology, JUST',
      gender: Gender.FEMALE,
      bloodGroup: 'A+',
    },
    // RAC
    {
      name: 'Engr. Jahangir Alam',
      email: 'teacher7@gmail.com',
      phone: '+8801711100007',
      deptCode: 'RAC',
      shift: Shift.FIRST_SHIFT,
      designation: 'Chief Instructor (RAC Technology)',
      qualification: 'B.Sc in Mechanical Engineering, DUET',
      gender: Gender.MALE,
      bloodGroup: 'O+',
    },
    {
      name: 'Engr. Shahadat Hossain',
      email: 'teacher8@gmail.com',
      phone: '+8801711100008',
      deptCode: 'RAC',
      shift: Shift.SECOND_SHIFT,
      designation: 'Senior Instructor (Refrigeration & AC)',
      qualification: 'B.Sc in Mechanical Engineering, CUET',
      gender: Gender.MALE,
      bloodGroup: 'B+',
    },
  ];

  for (const t of teachersData) {
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: t.email }, { phone: t.phone }],
      },
    });

    let user;
    if (existingUser) {
      user = await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          name: t.name,
          email: t.email,
          phone: t.phone,
          password: passwordHash,
          role: UserRole.TEACHER,
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      });
    } else {
      user = await prisma.user.create({
        data: {
          name: t.name,
          email: t.email,
          phone: t.phone,
          password: passwordHash,
          role: UserRole.TEACHER,
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      });
    }

    const deptId = departments[t.deptCode].id;

    await prisma.teacherProfile.upsert({
      where: { userId: user.id },
      update: {
        instituteId: kipi.id,
        departmentId: deptId,
        shift: t.shift,
        designation: t.designation,
        qualification: t.qualification,
        gender: t.gender,
        bloodGroup: t.bloodGroup,
        approvalStatus: TeacherApprovalStatus.APPROVED,
        approvedAt: new Date(),
      },
      create: {
        userId: user.id,
        instituteId: kipi.id,
        departmentId: deptId,
        shift: t.shift,
        designation: t.designation,
        qualification: t.qualification,
        gender: t.gender,
        bloodGroup: t.bloodGroup,
        approvalStatus: TeacherApprovalStatus.APPROVED,
        approvedAt: new Date(),
      },
    });
  }

  console.log(`✅ Seeded exactly 8 Teachers across 4 Departments and 2 Shifts (All at KIPI)`);

  // ==========================================
  // 6. Seed 50 Students per Department per Semester per Shift
  // 4 Depts x 7 Semesters x 2 Shifts x 50 Students = 2,800 Students Total!
  // ==========================================
  console.log('🎓 Seeding 2,800 Students (50 students per dept, semester 1-7, and shift)...');

  const DEPT_CODES = ['CST', 'ENT', 'FOOD', 'RAC'];
  const SHIFTS = [Shift.FIRST_SHIFT, Shift.SECOND_SHIFT];
  const SEMESTERS = [1, 2, 3, 4, 5, 6, 7]; // Strictly 1 to 7

  let totalStudentCount = 0;
  const BATCH_SIZE = 400; // Efficient batch chunk

  let userBatch: any[] = [];
  let profileBatch: any[] = [];

  // Department code prefixes for realistic 6-digit roll numbers
  const DEPT_ROLL_PREFIX: Record<string, string> = {
    CST: '61',
    ENT: '62',
    FOOD: '63',
    RAC: '64',
  };

  for (const deptCode of DEPT_CODES) {
    const deptRecord = departments[deptCode];
    const rollPrefix = DEPT_ROLL_PREFIX[deptCode];

    for (const sem of SEMESTERS) {
      // Academic session mapping based on semester
      const session =
        sem <= 2 ? '2024-25' : sem <= 4 ? '2023-24' : sem <= 6 ? '2022-23' : '2021-22';

      for (const shift of SHIFTS) {
        const shiftCode = shift === Shift.FIRST_SHIFT ? '1' : '2';

        for (let i = 1; i <= 50; i++) {
          totalStudentCount++;

          const userId = randomUUID();
          const profileId = randomUUID();

          // Padded numbers for unique rolls & registrations
          const rollIndex = String(i).padStart(3, '0');
          const rollNo = `${rollPrefix}${sem}${shiftCode}${rollIndex}`; // e.g. 6121001
          const regNo = `1502${String(totalStudentCount).padStart(6, '0')}`;

          const isMale = i % 3 !== 0;
          const firstName = isMale
            ? getRandomElement(FIRST_NAMES_MALE)
            : getRandomElement(FIRST_NAMES_FEMALE);
          const lastName = getRandomElement(LAST_NAMES);

          // Give first student of CST Sem 2 Shift 1 the name "Salman Hossain" & email "student1@gmail.com"
          let studentName = `${firstName} ${lastName}`;
          let email: string;
          if (deptCode === 'CST' && sem === 2 && shift === Shift.FIRST_SHIFT && i === 1) {
            studentName = 'Salman Hossain';
            email = 'student1@gmail.com';
          } else {
            email = `student.${deptCode.toLowerCase()}.s${sem}.${shift === Shift.FIRST_SHIFT ? 'm' : 'd'}.${i}@edunova.com`;
          }

          const phone = `+88018${String(10000000 + totalStudentCount)}`;

          userBatch.push({
            id: userId,
            name: studentName,
            email,
            phone,
            password: passwordHash,
            role: UserRole.STUDENT,
            status: AccountStatus.ACTIVE,
            emailVerifiedAt: new Date(),
          });

          profileBatch.push({
            id: profileId,
            userId,
            instituteId: kipi.id,
            departmentId: deptRecord.id,
            rollNo,
            registrationNo: regNo,
            semester: sem,
            shift,
            session,
            gender: isMale ? Gender.MALE : Gender.FEMALE,
            bloodGroup: getRandomElement(BLOOD_GROUPS),
            guardianName: `Md. ${lastName} Guardian`,
            guardianPhone: `+88017${String(10000000 + totalStudentCount)}`,
            address: 'Karimganj, Kishoreganj, Bangladesh',
            isClaimed: true,
          });

          // Insert batch when chunk size reached
          if (userBatch.length >= BATCH_SIZE) {
            await prisma.user.createMany({
              data: userBatch,
              skipDuplicates: true,
            });
            await prisma.studentProfile.createMany({
              data: profileBatch,
              skipDuplicates: true,
            });
            console.log(`   ...seeded ${totalStudentCount} / 2800 students`);
            userBatch = [];
            profileBatch = [];
          }
        }
      }
    }
  }

  // Insert remaining
  if (userBatch.length > 0) {
    await prisma.user.createMany({
      data: userBatch,
      skipDuplicates: true,
    });
    await prisma.studentProfile.createMany({
      data: profileBatch,
      skipDuplicates: true,
    });
  }

  console.log(`✅ Finished seeding all ${totalStudentCount} students across 4 departments (Semesters 1-7, 2 shifts, 50 students per group)`);

  // ==========================================
  // 7. Seed Sample Live Attendance Sessions & Published Exam Marks
  // (Provides realistic data for Teacher & Student Dashboards)
  // ==========================================
  console.log('📊 Seeding sample attendance sessions & exam marks for CST...');

  const teacher1User = await prisma.user.findFirst({
    where: { email: 'teacher1@gmail.com' },
    include: { teacherProfile: true },
  });

  const cstDept = departments['CST'];

  if (teacher1User?.teacherProfile) {
    const cstSem2Subject = await prisma.subject.findFirst({
      where: {
        departmentId: cstDept.id,
        semester: 2,
        code: '66621',
      },
    });

    // Fetch the 50 students of CST Semester 2, Shift 1
    const sem2Students = await prisma.studentProfile.findMany({
      where: {
        departmentId: cstDept.id,
        semester: 2,
        shift: Shift.FIRST_SHIFT,
      },
      take: 50,
    });

    if (cstSem2Subject && sem2Students.length > 0) {
      // 1. Create a finalized attendance session
      const attSession = await prisma.attendanceSession.create({
        data: {
          instituteId: kipi.id,
          departmentId: cstDept.id,
          teacherId: teacher1User.teacherProfile.id,
          subjectId: cstSem2Subject.id,
          semester: 2,
          shift: Shift.FIRST_SHIFT,
          date: new Date('2024-10-20'),
          type: AttendanceType.THEORY,
          status: AttendanceSessionStatus.FINALIZED,
          remarks: 'Electrical Circuit Fundamentals & Kirchhoff Laws',
        },
      });

      const attRecords = sem2Students.map((st, idx) => ({
        sessionId: attSession.id,
        studentId: st.id,
        status: idx % 12 === 0 ? AttendanceStatus.ABSENT : AttendanceStatus.PRESENT,
      }));

      await prisma.attendanceRecord.createMany({
        data: attRecords,
        skipDuplicates: true,
      });

      // 2. Create Published Mid-Term Exam
      const exam = await prisma.exam.create({
        data: {
          instituteId: kipi.id,
          departmentId: cstDept.id,
          teacherId: teacher1User.teacherProfile.id,
          subjectId: cstSem2Subject.id,
          semester: 2,
          shift: Shift.FIRST_SHIFT,
          session: '2024-25',
          name: 'Mid Term Examination 2024',
          examType: ExamType.MID_TERM,
          totalMarks: 100,
          passMarks: 40,
          examDate: new Date('2024-10-15'),
          status: ResultPublicationStatus.PUBLISHED,
          publishedAt: new Date('2024-10-25'),
          remarks: 'Official Mid Term Results for CST Semester 2',
        },
      });

      const marksData = sem2Students.map((st, idx) => {
        const obtained = 60 + ((idx * 7) % 38);
        const { grade, gp } = calcGrade(obtained);
        return {
          examId: exam.id,
          studentId: st.id,
          obtainedMarks: obtained,
          totalMarks: 100,
          percentage: obtained,
          grade,
          gradePoint: gp,
          status: ResultPublicationStatus.PUBLISHED,
          remarks: grade === 'A+' ? 'Excellent score' : 'Satisfactory performance',
        };
      });

      await prisma.studentMark.createMany({
        data: marksData,
        skipDuplicates: true,
      });

      console.log('✅ Seeded live attendance session and published mid-term marks for CST Semester 2');
    }
  }

  // ==========================================
  // SEED INSTITUTE ABOUT CONTENT (MARKDOWN)
  // ==========================================
  const kipiAboutContent = `# Welcome to Kishoreganj Polytechnic Institute (KIPI)

Kishoreganj Polytechnic Institute (KIPI) is a leading government technical education institution located in Kishoreganj, Dhaka division, Bangladesh. Operating under the Directorate of Technical Education (DTE) and affiliated with the Bangladesh Technical Education Board (BTEB), KIPI offers accredited 4-year Diploma in Engineering programs.

---

## 🏛️ Our Mission & Objectives
- **Excellence in Pedagogy**: Deliver top-tier technical and vocational education equipped with modern laboratories and cutting-edge workshops.
- **Industry Readiness**: Equip diploma engineers with direct industrial competencies, hands-on skills, and problem-solving mindsets.
- **Ethical Leadership**: Cultivate professional ethics, innovation, and leadership for national infrastructural transformation.

---

## 🏢 Academic Departments
1. **Computer Science & Technology (CST)**: Software development, computer networking, database management, and emerging web technologies.
2. **Electronics Technology (ENT)**: Telecommunications, embedded systems, microcontrollers, and industrial automation.
3. **Food Technology (FOOD)**: Food processing, quality control, microbiology, and agricultural biochemistry.
4. **Refrigeration & Air Conditioning Technology (RAC)**: HVAC systems, thermal dynamics, commercial cooling, and green energy maintenance.

---

## 🌟 Campus Highlights & Facilities
- Modern air-conditioned Computer Labs with gigabit networking
- Comprehensive Electronics and Robotics Experimentation Kits
- Advanced Food Processing and Quality Assurance Testing Labs
- Central Library with over 15,000 engineering and reference titles
- Active extracurriculars: Rover Scout Unit, Sports Club, and Tech Placement Cell`;

  await prisma.instituteAbout.upsert({
    where: {
      instituteId_slug: {
        instituteId: kipi.id,
        slug: 'main',
      },
    },
    update: {
      title: 'About Kishoreganj Polytechnic Institute',
      tagline: 'Empowering Engineering Minds with Purpose & Precision',
      content: kipiAboutContent,
      bannerUrl: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?q=80&w=1200&auto=format&fit=crop',
      images: [
        'https://images.unsplash.com/photo-1562774053-701939374585?q=80&w=1000&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?q=80&w=1000&auto=format&fit=crop',
      ],
      mission: 'To impart quality technical education, hands-on skills, and innovation mindset to youth for the industrial growth of Bangladesh.',
      vision: 'To emerge as a premier center of technical excellence in South Asia.',
      history: 'Established as a premier polytechnic institute in Kishoreganj to meet the rising demand for skilled technical professionals across the nation.',
      markdownFile: 'README.md',
      isPublished: true,
      deletedAt: null,
    },
    create: {
      instituteId: kipi.id,
      slug: 'main',
      title: 'About Kishoreganj Polytechnic Institute',
      tagline: 'Empowering Engineering Minds with Purpose & Precision',
      content: kipiAboutContent,
      bannerUrl: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?q=80&w=1200&auto=format&fit=crop',
      images: [
        'https://images.unsplash.com/photo-1562774053-701939374585?q=80&w=1000&auto=format&fit=crop',
        'https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?q=80&w=1000&auto=format&fit=crop',
      ],
      mission: 'To impart quality technical education, hands-on skills, and innovation mindset to youth for the industrial growth of Bangladesh.',
      vision: 'To emerge as a premier center of technical excellence in South Asia.',
      history: 'Established as a premier polytechnic institute in Kishoreganj to meet the rising demand for skilled technical professionals across the nation.',
      markdownFile: 'README.md',
      isPublished: true,
    },
  });

  console.log('✅ Seeded Institute About profile with rich Markdown and images');

  // Seed Campus Facilities, Galleries, and Campus Life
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

  console.log('✅ Seeded Campus Facilities, Galleries, and Campus Life');

  console.log('\n======================================================');
  console.log('🎉 Database seeding completed successfully!');
  console.log('======================================================');
  console.log('🏫 Institute: Kishoreganj Polytechnic Institute (KIPI) [ONLY]');
  console.log('🏢 Departments (4): CST, ENT, FOOD, RAC');
  console.log('📚 Semesters: 1 through 7 (NO 8th semester exists)');
  console.log('👨‍🏫 Teachers: 8 instructors (teacher1@gmail.com to teacher8@gmail.com)');
  console.log('🎓 Students: 2,800 students (50 per dept per semester 1-7 per shift)');
  console.log('👑 Super Admin: admin@edunova.com');
  console.log('🔑 Universal Password: Password123!');
  console.log('======================================================\n');
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
