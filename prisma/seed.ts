import 'dotenv/config';
import {
  AccountStatus,
  Gender,
  PrismaClient,
  Shift,
  TeacherApprovalStatus,
  UserRole,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 Starting database seeding...');

  // Hash standard password for all seeded users
  const defaultPassword = 'Password123!';
  const passwordHash = await argon2.hash(defaultPassword, {
    type: argon2.argon2id,
  });

  // ==========================================
  // 1. Seed 2 Institutes
  // ==========================================
  console.log('🏫 Seeding Institutes...');

  // Target Institute 1: Kishoreganj Polytechnic Institute (exact UUID)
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
        address: 'Korimganj, Kishoreganj, Bangladesh',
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
        address: 'Korimganj, Kishoreganj, Bangladesh',
        website: 'https://kishoreganj.polytech.gov.bd',
        isActive: true,
      },
    });
  }

  // Institute 2: Dhaka Polytechnic Institute
  const dpi = await prisma.institute.upsert({
    where: { code: 'DPI' },
    update: {
      name: 'Dhaka Polytechnic Institute',
      division: 'Dhaka',
      district: 'Dhaka',
      address: 'Tejgaon, Dhaka-1208, Bangladesh',
      website: 'https://dpi.gov.bd',
      isActive: true,
    },
    create: {
      name: 'Dhaka Polytechnic Institute',
      code: 'DPI',
      division: 'Dhaka',
      district: 'Dhaka',
      address: 'Tejgaon, Dhaka-1208, Bangladesh',
      website: 'https://dpi.gov.bd',
      isActive: true,
    },
  });

  console.log(`✅ Seeded 2 Institutes: ${kipi.name} (${kipi.code}) & ${dpi.name} (${dpi.code})`);

  // ==========================================
  // 2. Seed 4 Departments
  // ==========================================
  console.log('🏢 Seeding 4 Departments...');

  const departmentsData = [
    {
      name: 'Computer Science & Technology',
      code: 'CST',
      description: 'Department of Computer Science & Technology focusing on software, networks, and AI.',
    },
    {
      name: 'Electrical Technology',
      code: 'ET',
      description: 'Department of Electrical Technology focusing on power systems, machines, and electronics.',
    },
    {
      name: 'Civil Technology',
      code: 'CT',
      description: 'Department of Civil Technology covering structural engineering, surveying, and construction.',
    },
    {
      name: 'Mechanical Technology',
      code: 'MT',
      description: 'Department of Mechanical Technology covering thermodynamics, robotics, and manufacturing.',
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

    // Link department to both institutes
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

    await prisma.instituteDepartment.upsert({
      where: {
        instituteId_departmentId: {
          instituteId: dpi.id,
          departmentId: record.id,
        },
      },
      update: { isActive: true },
      create: {
        instituteId: dpi.id,
        departmentId: record.id,
        isActive: true,
      },
    });
  }

  console.log('✅ Seeded 4 Departments and linked them to both institutes');

  // ==========================================
  // 3. Seed 30 Subjects Across 4 Departments
  // ==========================================
  console.log('📚 Seeding 30 Subjects across 4 Departments...');

  const subjectsData = [
    // 1. CST - 8 Subjects
    { dept: 'CST', code: '66611', name: 'Computer Application', semester: 1, credit: 2.0 },
    { dept: 'CST', code: '66621', name: 'Electrical Engineering Fundamental', semester: 2, credit: 3.0 },
    { dept: 'CST', code: '66631', name: 'Programming in Python', semester: 3, credit: 3.0 },
    { dept: 'CST', code: '66641', name: 'Data Structure & Algorithms', semester: 4, credit: 3.0 },
    { dept: 'CST', code: '66642', name: 'Web Development Basics', semester: 4, credit: 3.0 },
    { dept: 'CST', code: '66651', name: 'Database Management Systems', semester: 5, credit: 4.0 },
    { dept: 'CST', code: '66661', name: 'Computer Communication & Networking', semester: 6, credit: 4.0 },
    { dept: 'CST', code: '66671', name: 'Software Engineering', semester: 7, credit: 3.0 },

    // 2. ET - 8 Subjects
    { dept: 'ET', code: '66711', name: 'Basic Electricity', semester: 1, credit: 3.0 },
    { dept: 'ET', code: '66721', name: 'Electrical Circuits I', semester: 2, credit: 3.0 },
    { dept: 'ET', code: '66731', name: 'Electrical Circuits II', semester: 3, credit: 3.0 },
    { dept: 'ET', code: '66732', name: 'Electrical Appliances', semester: 3, credit: 2.0 },
    { dept: 'ET', code: '66741', name: 'Electrical Machines I', semester: 4, credit: 4.0 },
    { dept: 'ET', code: '66751', name: 'Electrical Machines II', semester: 5, credit: 4.0 },
    { dept: 'ET', code: '66761', name: 'Power System I', semester: 6, credit: 3.0 },
    { dept: 'ET', code: '66771', name: 'Switchgear & Protection', semester: 7, credit: 4.0 },

    // 3. CT - 7 Subjects
    { dept: 'CT', code: '66411', name: 'Civil Engineering Materials', semester: 1, credit: 3.0 },
    { dept: 'CT', code: '66421', name: 'Civil Engineering Drawing', semester: 2, credit: 2.0 },
    { dept: 'CT', code: '66431', name: 'Surveying I', semester: 3, credit: 3.0 },
    { dept: 'CT', code: '66441', name: 'Surveying II', semester: 4, credit: 3.0 },
    { dept: 'CT', code: '66442', name: 'Theory of Structure', semester: 4, credit: 3.0 },
    { dept: 'CT', code: '66451', name: 'Foundation Engineering', semester: 5, credit: 4.0 },
    { dept: 'CT', code: '66461', name: 'Transportation Engineering I', semester: 6, credit: 3.0 },

    // 4. MT - 7 Subjects
    { dept: 'MT', code: '67011', name: 'Mechanical Engineering Fundamentals', semester: 1, credit: 3.0 },
    { dept: 'MT', code: '67021', name: 'Engineering Drawing (Mechanical)', semester: 2, credit: 2.0 },
    { dept: 'MT', code: '67031', name: 'Thermodynamics & Heat Engine', semester: 3, credit: 3.0 },
    { dept: 'MT', code: '67041', name: 'Foundry & Welding Practice', semester: 4, credit: 3.0 },
    { dept: 'MT', code: '67042', name: 'Fluid Mechanics & Machinery', semester: 4, credit: 3.0 },
    { dept: 'MT', code: '67051', name: 'Machine Tool Practice', semester: 5, credit: 4.0 },
    { dept: 'MT', code: '67061', name: 'Advanced Welding & Fabrication', semester: 6, credit: 3.0 },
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

  console.log(`✅ Seeded ${subjectsData.length} Subjects (8 CST, 8 ET, 7 CT, 7 MT)`);

  // ==========================================
  // 4. Seed 5 Teachers
  // ==========================================
  console.log('👨‍🏫 Seeding 5 Teachers...');

  const teachersData = [
    {
      name: 'Engr. Mahmudul Hasan',
      email: 'teacher1@gmail.com',
      phone: '+8801711100001',
      instituteId: kipi.id,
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
      instituteId: kipi.id,
      deptCode: 'CST',
      shift: Shift.SECOND_SHIFT,
      designation: 'Senior Instructor',
      qualification: 'B.Sc in CSE, RUET',
      gender: Gender.FEMALE,
      bloodGroup: 'B+',
    },
    {
      name: 'Engr. Rafiqul Islam',
      email: 'teacher3@gmail.com',
      phone: '+8801711100003',
      instituteId: kipi.id,
      deptCode: 'ET',
      shift: Shift.FIRST_SHIFT,
      designation: 'Instructor (Electrical)',
      qualification: 'B.Sc in EEE, KUET',
      gender: Gender.MALE,
      bloodGroup: 'O+',
    },
    {
      name: 'Engr. Kamrul Hasan',
      email: 'teacher4@gmail.com',
      phone: '+8801711100004',
      instituteId: dpi.id,
      deptCode: 'CT',
      shift: Shift.FIRST_SHIFT,
      designation: 'Senior Instructor (Civil)',
      qualification: 'B.Sc in Civil Engineering, CUET',
      gender: Gender.MALE,
      bloodGroup: 'AB+',
    },
    {
      name: 'Engr. Tanjina Akter',
      email: 'teacher5@gmail.com',
      phone: '+8801711100005',
      instituteId: dpi.id,
      deptCode: 'MT',
      shift: Shift.SECOND_SHIFT,
      designation: 'Instructor (Mechanical)',
      qualification: 'B.Sc in Mechanical Engineering, DUET',
      gender: Gender.FEMALE,
      bloodGroup: 'O+',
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
        instituteId: t.instituteId,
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
        instituteId: t.instituteId,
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

  console.log(`✅ Seeded ${teachersData.length} Teachers with full profile & active accounts`);

  // ==========================================
  // 5. Seed 40 Students
  // ==========================================
  console.log('🎓 Seeding 40 Students...');

  const studentsData = [
    // 20 Students in Kishoreganj Polytechnic Institute (KIPI)
    {
      name: 'Salman Hossain',
      email: 'student1@gmail.com',
      phone: '+8801811000001',
      instituteId: kipi.id,
      deptCode: 'CST',
      rollNo: '610001',
      regNo: '1502610001',
      semester: 2,
      shift: Shift.FIRST_SHIFT,
      session: '2024-25',
      gender: Gender.MALE,
      bloodGroup: 'B+',
      guardianName: 'Md. Hossain Ali',
      guardianPhone: '+8801811900001',
      address: 'Kishoreganj Sadar, Kishoreganj',
    },
    {
      name: 'Ayesha Siddiqua',
      email: 'student2@gmail.com',
      phone: '+8801811000002',
      instituteId: kipi.id,
      deptCode: 'CST',
      rollNo: '610002',
      regNo: '1502610002',
      semester: 4,
      shift: Shift.FIRST_SHIFT,
      session: '2023-24',
      gender: Gender.FEMALE,
      bloodGroup: 'A+',
      guardianName: 'Md. Abdur Rahim',
      guardianPhone: '+8801811900002',
      address: 'Korimganj, Kishoreganj',
    },
    {
      name: 'Tanvir Hasan Shuvo',
      email: 'student3@gmail.com',
      phone: '+8801811000003',
      instituteId: kipi.id,
      deptCode: 'CST',
      rollNo: '610003',
      regNo: '1502610003',
      semester: 6,
      shift: Shift.SECOND_SHIFT,
      session: '2022-23',
      gender: Gender.MALE,
      bloodGroup: 'O+',
      guardianName: 'Abdul Mannan',
      guardianPhone: '+8801811900003',
      address: 'Bajitpur, Kishoreganj',
    },
    {
      name: 'Nusrat Jahan Mim',
      email: 'student4@gmail.com',
      phone: '+8801811000004',
      instituteId: kipi.id,
      deptCode: 'CST',
      rollNo: '610004',
      regNo: '1502610004',
      semester: 2,
      shift: Shift.SECOND_SHIFT,
      session: '2024-25',
      gender: Gender.FEMALE,
      bloodGroup: 'AB+',
      guardianName: 'Nurul Islam',
      guardianPhone: '+8801811900004',
      address: 'Katiadi, Kishoreganj',
    },
    {
      name: 'Mehedi Hasan',
      email: 'student5@gmail.com',
      phone: '+8801811000005',
      instituteId: kipi.id,
      deptCode: 'ET',
      rollNo: '610005',
      regNo: '1502610005',
      semester: 4,
      shift: Shift.FIRST_SHIFT,
      session: '2023-24',
      gender: Gender.MALE,
      bloodGroup: 'B+',
      guardianName: 'Shahidul Islam',
      guardianPhone: '+8801811900005',
      address: 'Bhairab, Kishoreganj',
    },
    {
      name: 'Rifat Ahmed',
      email: 'student6@gmail.com',
      phone: '+8801811000006',
      instituteId: kipi.id,
      deptCode: 'ET',
      rollNo: '610006',
      regNo: '1502610006',
      semester: 6,
      shift: Shift.SECOND_SHIFT,
      session: '2022-23',
      gender: Gender.MALE,
      bloodGroup: 'O+',
      guardianName: 'Mustafa Kamal',
      guardianPhone: '+8801811900006',
      address: 'Pakundia, Kishoreganj',
    },
    {
      name: 'Taslima Akter',
      email: 'student7@gmail.com',
      phone: '+8801811000007',
      instituteId: kipi.id,
      deptCode: 'ET',
      rollNo: '610007',
      regNo: '1502610007',
      semester: 2,
      shift: Shift.FIRST_SHIFT,
      session: '2024-25',
      gender: Gender.FEMALE,
      bloodGroup: 'A+',
      guardianName: 'Abul Kashem',
      guardianPhone: '+8801811900007',
      address: 'Hossainpur, Kishoreganj',
    },
    {
      name: 'Shafiqul Islam',
      email: 'student8@gmail.com',
      phone: '+8801811000008',
      instituteId: kipi.id,
      deptCode: 'CT',
      rollNo: '610008',
      regNo: '1502610008',
      semester: 4,
      shift: Shift.FIRST_SHIFT,
      session: '2023-24',
      gender: Gender.MALE,
      bloodGroup: 'O+',
      guardianName: 'Anwar Hossain',
      guardianPhone: '+8801811900008',
      address: 'Kishoreganj Sadar, Kishoreganj',
    },
    {
      name: 'Farjana Yesmin',
      email: 'student9@gmail.com',
      phone: '+8801811000009',
      instituteId: kipi.id,
      deptCode: 'CT',
      rollNo: '610009',
      regNo: '1502610009',
      semester: 6,
      shift: Shift.SECOND_SHIFT,
      session: '2022-23',
      gender: Gender.FEMALE,
      bloodGroup: 'B+',
      guardianName: 'Mozammel Haque',
      guardianPhone: '+8801811900009',
      address: 'Tarail, Kishoreganj',
    },
    {
      name: 'Al-Amin Mia',
      email: 'student10@gmail.com',
      phone: '+8801811000010',
      instituteId: kipi.id,
      deptCode: 'CT',
      rollNo: '610010',
      regNo: '1502610010',
      semester: 2,
      shift: Shift.FIRST_SHIFT,
      session: '2024-25',
      gender: Gender.MALE,
      bloodGroup: 'A+',
      guardianName: 'Md. Younus Mia',
      guardianPhone: '+8801811900010',
      address: 'Itna, Kishoreganj',
    },
    {
      name: 'Rakibul Islam',
      email: 'student11@gmail.com',
      phone: '+8801811000011',
      instituteId: kipi.id,
      deptCode: 'MT',
      rollNo: '610011',
      regNo: '1502610011',
      semester: 4,
      shift: Shift.FIRST_SHIFT,
      session: '2023-24',
      gender: Gender.MALE,
      bloodGroup: 'B+',
      guardianName: 'Sirajul Islam',
      guardianPhone: '+8801811900011',
      address: 'Mithamoin, Kishoreganj',
    },
    {
      name: 'Sabrina Sultana',
      email: 'student12@gmail.com',
      phone: '+8801811000012',
      instituteId: kipi.id,
      deptCode: 'MT',
      rollNo: '610012',
      regNo: '1502610012',
      semester: 6,
      shift: Shift.SECOND_SHIFT,
      session: '2022-23',
      gender: Gender.FEMALE,
      bloodGroup: 'O+',
      guardianName: 'Rafiqul Islam',
      guardianPhone: '+8801811900012',
      address: 'Austagram, Kishoreganj',
    },
    {
      name: 'Fahim Faisal',
      email: 'student13@gmail.com',
      phone: '+8801811000013',
      instituteId: kipi.id,
      deptCode: 'CST',
      rollNo: '610013',
      regNo: '1502610013',
      semester: 2,
      shift: Shift.FIRST_SHIFT,
      session: '2024-25',
      gender: Gender.MALE,
      bloodGroup: 'AB+',
      guardianName: 'Faisal Ahmed',
      guardianPhone: '+8801811900013',
      address: 'Kishoreganj Sadar, Kishoreganj',
    },
    {
      name: 'Sumaiya Akter',
      email: 'student14@gmail.com',
      phone: '+8801811000014',
      instituteId: kipi.id,
      deptCode: 'ET',
      rollNo: '610014',
      regNo: '1502610014',
      semester: 4,
      shift: Shift.FIRST_SHIFT,
      session: '2023-24',
      gender: Gender.FEMALE,
      bloodGroup: 'A+',
      guardianName: 'Kamal Uddin',
      guardianPhone: '+8801811900014',
      address: 'Katiadi, Kishoreganj',
    },
    {
      name: 'Nahid Hasan',
      email: 'student15@gmail.com',
      phone: '+8801811000015',
      instituteId: kipi.id,
      deptCode: 'MT',
      rollNo: '610015',
      regNo: '1502610015',
      semester: 6,
      shift: Shift.SECOND_SHIFT,
      session: '2022-23',
      gender: Gender.MALE,
      bloodGroup: 'O+',
      guardianName: 'Jashim Uddin',
      guardianPhone: '+8801811900015',
      address: 'Bhairab, Kishoreganj',
    },
    {
      name: 'Jannatul Ferdous',
      email: 'student16@gmail.com',
      phone: '+8801811000016',
      instituteId: kipi.id,
      deptCode: 'CST',
      rollNo: '610016',
      regNo: '1502610016',
      semester: 2,
      shift: Shift.FIRST_SHIFT,
      session: '2024-25',
      gender: Gender.FEMALE,
      bloodGroup: 'B+',
      guardianName: 'Abdul Jalil',
      guardianPhone: '+8801811900016',
      address: 'Kaptail, Kishoreganj',
    },
    {
      name: 'Mahmudul Karim',
      email: 'student17@gmail.com',
      phone: '+8801811000017',
      instituteId: kipi.id,
      deptCode: 'ET',
      rollNo: '610017',
      regNo: '1502610017',
      semester: 4,
      shift: Shift.SECOND_SHIFT,
      session: '2023-24',
      gender: Gender.MALE,
      bloodGroup: 'A+',
      guardianName: 'Karim Ullah',
      guardianPhone: '+8801811900017',
      address: 'Pakundia, Kishoreganj',
    },
    {
      name: 'Sharmin Akter',
      email: 'student18@gmail.com',
      phone: '+8801811000018',
      instituteId: kipi.id,
      deptCode: 'CT',
      rollNo: '610018',
      regNo: '1502610018',
      semester: 6,
      shift: Shift.FIRST_SHIFT,
      session: '2022-23',
      gender: Gender.FEMALE,
      bloodGroup: 'O+',
      guardianName: 'Mokbul Hossain',
      guardianPhone: '+8801811900018',
      address: 'Nikli, Kishoreganj',
    },
    {
      name: 'Tariqul Islam',
      email: 'student19@gmail.com',
      phone: '+8801811000019',
      instituteId: kipi.id,
      deptCode: 'MT',
      rollNo: '610019',
      regNo: '1502610019',
      semester: 2,
      shift: Shift.SECOND_SHIFT,
      session: '2024-25',
      gender: Gender.MALE,
      bloodGroup: 'AB+',
      guardianName: 'Shamsul Alam',
      guardianPhone: '+8801811900019',
      address: 'Korimganj, Kishoreganj',
    },
    {
      name: 'Bilkis Begum',
      email: 'student20@gmail.com',
      phone: '+8801811000020',
      instituteId: kipi.id,
      deptCode: 'CST',
      rollNo: '610020',
      regNo: '1502610020',
      semester: 4,
      shift: Shift.FIRST_SHIFT,
      session: '2023-24',
      gender: Gender.FEMALE,
      bloodGroup: 'A+',
      guardianName: 'Habibur Rahman',
      guardianPhone: '+8801811900020',
      address: 'Kishoreganj Sadar, Kishoreganj',
    },

    // 20 Students in Dhaka Polytechnic Institute (DPI)
    {
      name: 'Shakil Mahmud',
      email: 'student21@gmail.com',
      phone: '+8801811000021',
      instituteId: dpi.id,
      deptCode: 'CST',
      rollNo: '610021',
      regNo: '1502610021',
      semester: 6,
      shift: Shift.FIRST_SHIFT,
      session: '2022-23',
      gender: Gender.MALE,
      bloodGroup: 'B+',
      guardianName: 'Mahmudur Rahman',
      guardianPhone: '+8801811900021',
      address: 'Mirpur-10, Dhaka',
    },
    {
      name: 'Nazmul Huda',
      email: 'student22@gmail.com',
      phone: '+8801811000022',
      instituteId: dpi.id,
      deptCode: 'ET',
      rollNo: '610022',
      regNo: '1502610022',
      semester: 2,
      shift: Shift.SECOND_SHIFT,
      session: '2024-25',
      gender: Gender.MALE,
      bloodGroup: 'A+',
      guardianName: 'Shamsul Huda',
      guardianPhone: '+8801811900022',
      address: 'Mohammadpur, Dhaka',
    },
    {
      name: 'Sadia Sultana',
      email: 'student23@gmail.com',
      phone: '+8801811000023',
      instituteId: dpi.id,
      deptCode: 'CT',
      rollNo: '610023',
      regNo: '1502610023',
      semester: 4,
      shift: Shift.FIRST_SHIFT,
      session: '2023-24',
      gender: Gender.FEMALE,
      bloodGroup: 'O+',
      guardianName: 'Moniruzzaman',
      guardianPhone: '+8801811900023',
      address: 'Dhanmondi, Dhaka',
    },
    {
      name: 'Ariful Islam',
      email: 'student24@gmail.com',
      phone: '+8801811000024',
      instituteId: dpi.id,
      deptCode: 'MT',
      rollNo: '610024',
      regNo: '1502610024',
      semester: 6,
      shift: Shift.SECOND_SHIFT,
      session: '2022-23',
      gender: Gender.MALE,
      bloodGroup: 'AB+',
      guardianName: 'Golam Mostafa',
      guardianPhone: '+8801811900024',
      address: 'Uttara, Dhaka',
    },
    {
      name: 'Marufa Akter',
      email: 'student25@gmail.com',
      phone: '+8801811000025',
      instituteId: dpi.id,
      deptCode: 'CST',
      rollNo: '610025',
      regNo: '1502610025',
      semester: 2,
      shift: Shift.FIRST_SHIFT,
      session: '2024-25',
      gender: Gender.FEMALE,
      bloodGroup: 'A+',
      guardianName: 'Azizul Haque',
      guardianPhone: '+8801811900025',
      address: 'Tejgaon, Dhaka',
    },
    {
      name: 'Ashraful Alam',
      email: 'student26@gmail.com',
      phone: '+8801811000026',
      instituteId: dpi.id,
      deptCode: 'CST',
      rollNo: '610026',
      regNo: '1502610026',
      semester: 4,
      shift: Shift.SECOND_SHIFT,
      session: '2023-24',
      gender: Gender.MALE,
      bloodGroup: 'O+',
      guardianName: 'Alimuddin Sheikh',
      guardianPhone: '+8801811900026',
      address: 'Farmgate, Dhaka',
    },
    {
      name: 'Tania Sultana',
      email: 'student27@gmail.com',
      phone: '+8801811000027',
      instituteId: dpi.id,
      deptCode: 'ET',
      rollNo: '610027',
      regNo: '1502610027',
      semester: 6,
      shift: Shift.FIRST_SHIFT,
      session: '2022-23',
      gender: Gender.FEMALE,
      bloodGroup: 'B+',
      guardianName: 'Sultan Mahmud',
      guardianPhone: '+8801811900027',
      address: 'Gulshan-1, Dhaka',
    },
    {
      name: 'Habibur Rahman',
      email: 'student28@gmail.com',
      phone: '+8801811000028',
      instituteId: dpi.id,
      deptCode: 'CT',
      rollNo: '610028',
      regNo: '1502610028',
      semester: 2,
      shift: Shift.SECOND_SHIFT,
      session: '2024-25',
      gender: Gender.MALE,
      bloodGroup: 'A+',
      guardianName: 'Lutfar Rahman',
      guardianPhone: '+8801811900028',
      address: 'Badda, Dhaka',
    },
    {
      name: 'Shamima Nasrin',
      email: 'student29@gmail.com',
      phone: '+8801811000029',
      instituteId: dpi.id,
      deptCode: 'MT',
      rollNo: '610029',
      regNo: '1502610029',
      semester: 4,
      shift: Shift.FIRST_SHIFT,
      session: '2023-24',
      gender: Gender.FEMALE,
      bloodGroup: 'AB+',
      guardianName: 'Nasir Uddin',
      guardianPhone: '+8801811900029',
      address: 'Khilgaon, Dhaka',
    },
    {
      name: 'Imran Hossain',
      email: 'student30@gmail.com',
      phone: '+8801811000030',
      instituteId: dpi.id,
      deptCode: 'CST',
      rollNo: '610030',
      regNo: '1502610030',
      semester: 6,
      shift: Shift.FIRST_SHIFT,
      session: '2022-23',
      gender: Gender.MALE,
      bloodGroup: 'O+',
      guardianName: 'Anwar Hossain',
      guardianPhone: '+8801811900030',
      address: 'Malibagh, Dhaka',
    },
    {
      name: 'Rumana Yasmin',
      email: 'student31@gmail.com',
      phone: '+8801811000031',
      instituteId: dpi.id,
      deptCode: 'ET',
      rollNo: '610031',
      regNo: '1502610031',
      semester: 2,
      shift: Shift.SECOND_SHIFT,
      session: '2024-25',
      gender: Gender.FEMALE,
      bloodGroup: 'A+',
      guardianName: 'Abdul Jalil',
      guardianPhone: '+8801811900031',
      address: 'Rampura, Dhaka',
    },
    {
      name: 'Zahid Hasan',
      email: 'student32@gmail.com',
      phone: '+8801811000032',
      instituteId: dpi.id,
      deptCode: 'CT',
      rollNo: '610032',
      regNo: '1502610032',
      semester: 4,
      shift: Shift.FIRST_SHIFT,
      session: '2023-24',
      gender: Gender.MALE,
      bloodGroup: 'B+',
      guardianName: 'Kamal Hasan',
      guardianPhone: '+8801811900032',
      address: 'Shahbagh, Dhaka',
    },
    {
      name: 'Fatema Tuj Zohra',
      email: 'student33@gmail.com',
      phone: '+8801811000033',
      instituteId: dpi.id,
      deptCode: 'MT',
      rollNo: '610033',
      regNo: '1502610033',
      semester: 6,
      shift: Shift.SECOND_SHIFT,
      session: '2022-23',
      gender: Gender.FEMALE,
      bloodGroup: 'O+',
      guardianName: 'Golam Rabbani',
      guardianPhone: '+8801811900033',
      address: 'Azimpur, Dhaka',
    },
    {
      name: 'Sohel Rana',
      email: 'student34@gmail.com',
      phone: '+8801811000034',
      instituteId: dpi.id,
      deptCode: 'CST',
      rollNo: '610034',
      regNo: '1502610034',
      semester: 2,
      shift: Shift.FIRST_SHIFT,
      session: '2024-25',
      gender: Gender.MALE,
      bloodGroup: 'AB+',
      guardianName: 'Mojibur Rahman',
      guardianPhone: '+8801811900034',
      address: 'Mirpur-2, Dhaka',
    },
    {
      name: 'Mst. Rina Khatun',
      email: 'student35@gmail.com',
      phone: '+8801811000035',
      instituteId: dpi.id,
      deptCode: 'ET',
      rollNo: '610035',
      regNo: '1502610035',
      semester: 4,
      shift: Shift.SECOND_SHIFT,
      session: '2023-24',
      gender: Gender.FEMALE,
      bloodGroup: 'A+',
      guardianName: 'Amjad Ali',
      guardianPhone: '+8801811900035',
      address: 'Jatrabari, Dhaka',
    },
    {
      name: 'Kamrul Islam',
      email: 'student36@gmail.com',
      phone: '+8801811000036',
      instituteId: dpi.id,
      deptCode: 'CT',
      rollNo: '610036',
      regNo: '1502610036',
      semester: 6,
      shift: Shift.FIRST_SHIFT,
      session: '2022-23',
      gender: Gender.MALE,
      bloodGroup: 'B+',
      guardianName: 'Nazrul Islam',
      guardianPhone: '+8801811900036',
      address: 'Motijheel, Dhaka',
    },
    {
      name: 'Asif Mahmud',
      email: 'student37@gmail.com',
      phone: '+8801811000037',
      instituteId: dpi.id,
      deptCode: 'MT',
      rollNo: '610037',
      regNo: '1502610037',
      semester: 2,
      shift: Shift.SECOND_SHIFT,
      session: '2024-25',
      gender: Gender.MALE,
      bloodGroup: 'O+',
      guardianName: 'Mahmud Ali',
      guardianPhone: '+8801811900037',
      address: 'Lalbagh, Dhaka',
    },
    {
      name: 'Munira Khanam',
      email: 'student38@gmail.com',
      phone: '+8801811000038',
      instituteId: dpi.id,
      deptCode: 'CST',
      rollNo: '610038',
      regNo: '1502610038',
      semester: 4,
      shift: Shift.FIRST_SHIFT,
      session: '2023-24',
      gender: Gender.FEMALE,
      bloodGroup: 'AB+',
      guardianName: 'Monir Khan',
      guardianPhone: '+8801811900038',
      address: 'Mohakhali, Dhaka',
    },
    {
      name: 'Shihab Uddin',
      email: 'student39@gmail.com',
      phone: '+8801811000039',
      instituteId: dpi.id,
      deptCode: 'ET',
      rollNo: '610039',
      regNo: '1502610039',
      semester: 6,
      shift: Shift.SECOND_SHIFT,
      session: '2022-23',
      gender: Gender.MALE,
      bloodGroup: 'A+',
      guardianName: 'Borhan Uddin',
      guardianPhone: '+8801811900039',
      address: 'Banani, Dhaka',
    },
    {
      name: 'Naila Parveen',
      email: 'student40@gmail.com',
      phone: '+8801811000040',
      instituteId: dpi.id,
      deptCode: 'CT',
      rollNo: '610040',
      regNo: '1502610040',
      semester: 2,
      shift: Shift.FIRST_SHIFT,
      session: '2024-25',
      gender: Gender.FEMALE,
      bloodGroup: 'B+',
      guardianName: 'Parvez Ahmed',
      guardianPhone: '+8801811900040',
      address: 'Bashundhara R/A, Dhaka',
    },
  ];

  for (const s of studentsData) {
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: s.email }, { phone: s.phone }],
      },
    });

    let user;
    if (existingUser) {
      user = await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          name: s.name,
          email: s.email,
          phone: s.phone,
          password: passwordHash,
          role: UserRole.STUDENT,
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      });
    } else {
      user = await prisma.user.create({
        data: {
          name: s.name,
          email: s.email,
          phone: s.phone,
          password: passwordHash,
          role: UserRole.STUDENT,
          status: AccountStatus.ACTIVE,
          emailVerifiedAt: new Date(),
        },
      });
    }

    const deptId = departments[s.deptCode].id;

    await prisma.studentProfile.upsert({
      where: { userId: user.id },
      update: {
        instituteId: s.instituteId,
        departmentId: deptId,
        rollNo: s.rollNo,
        registrationNo: s.regNo,
        semester: s.semester,
        shift: s.shift,
        session: s.session,
        gender: s.gender,
        bloodGroup: s.bloodGroup,
        guardianName: s.guardianName,
        guardianPhone: s.guardianPhone,
        address: s.address,
      },
      create: {
        userId: user.id,
        instituteId: s.instituteId,
        departmentId: deptId,
        rollNo: s.rollNo,
        registrationNo: s.regNo,
        semester: s.semester,
        shift: s.shift,
        session: s.session,
        gender: s.gender,
        bloodGroup: s.bloodGroup,
        guardianName: s.guardianName,
        guardianPhone: s.guardianPhone,
        address: s.address,
      },
    });
  }

  console.log(`✅ Seeded ${studentsData.length} Students with full profile & active accounts`);
  console.log('\n🎉 Seeding completed successfully!');
  console.log(`🔑 All seeded users have the password: ${defaultPassword}`);
  console.log('👨‍🏫 Teachers: teacher1@gmail.com to teacher5@gmail.com');
  console.log('🎓 Students: student1@gmail.com to student40@gmail.com (Semesters: 2, 4, 6)');
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
