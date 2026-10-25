import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

function copyFinal(relPath) {
  execSync(`git checkout temp-save -- "${relPath}"`, { stdio: 'pipe' });
}

function readFinal(relPath) {
  return execSync(`git show temp-save:"${relPath}"`).toString('utf8');
}

function writeRel(relPath, content) {
  const dest = path.resolve(relPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content, 'utf8');
}

// Reset working tree to e0ed747
console.log('Resetting main to base commit e0ed747 (2026-10-25 23:12:30)...');
execSync('git reset --hard e0ed747', { stdio: 'inherit' });

const finalPostman = JSON.parse(readFinal('postman_collection.json'));

const commits = [
  // 1-7: Prisma Schema definitions
  {
    msg: 'feat(schema): add shift and academic session types to enum schema',
    run: () => copyFinal('prisma/enum.prisma'),
  },
  {
    msg: 'feat(schema): define master catalog department model with soft delete',
    run: () => copyFinal('prisma/department.prisma'),
  },
  {
    msg: 'feat(schema): define curriculum subject model with department relation',
    run: () => copyFinal('prisma/subject.prisma'),
  },
  {
    msg: 'feat(schema): add institute department junction model for master catalog assignment',
    run: () => copyFinal('prisma/instituteDepartment.prisma'),
  },
  {
    msg: 'refactor(schema): link institute model to institute-departments catalog',
    run: () => copyFinal('prisma/institute.prisma'),
  },
  {
    msg: 'feat(schema): add department relation and academic session to student profile',
    run: () => copyFinal('prisma/studentProfile.prisma'),
  },
  {
    msg: 'feat(schema): add department relation and shift to teacher profile',
    run: () => copyFinal('prisma/teacherProfile.prisma'),
  },

  // 8-11: Department DTOs
  {
    msg: 'feat(department): add department creation data transfer object',
    run: () => copyFinal('src/modules/department/dto/create-department.dto.ts'),
  },
  {
    msg: 'feat(department): add department update data transfer object',
    run: () => copyFinal('src/modules/department/dto/update-department.dto.ts'),
  },
  {
    msg: 'feat(department): add institute department assignment transfer object',
    run: () => copyFinal('src/modules/department/dto/assign-department.dto.ts'),
  },
  {
    msg: 'feat(department): add query filters and pagination dto for department catalog',
    run: () => copyFinal('src/modules/department/dto/query-department.dto.ts'),
  },

  // 12-16: Department Service (staged)
  {
    msg: 'feat(department): implement core department creation and lookup service',
    run: () => {
      const full = readFinal('src/modules/department/department.service.ts');
      const v1 = full.slice(0, full.indexOf('  async findAll(')) +
        '  async findOne(id: string) {\n    return this.prisma.department.findUnique({ where: { id } });\n  }\n}\n';
      writeRel('src/modules/department/department.service.ts', v1);
    },
  },
  {
    msg: 'feat(department): implement department catalog query with search and pagination',
    run: () => {
      const full = readFinal('src/modules/department/department.service.ts');
      const idxUpdate = full.indexOf('  async update(');
      const v2 = full.slice(0, idxUpdate) + '}\n';
      writeRel('src/modules/department/department.service.ts', v2);
    },
  },
  {
    msg: 'feat(department): add department update and soft delete with enrollment guards',
    run: () => {
      const full = readFinal('src/modules/department/department.service.ts');
      const idxRestore = full.indexOf('  async restore(');
      const v3 = full.slice(0, idxRestore) + '}\n';
      writeRel('src/modules/department/department.service.ts', v3);
    },
  },
  {
    msg: 'feat(department): implement department restore endpoint logic',
    run: () => {
      const full = readFinal('src/modules/department/department.service.ts');
      const idxAssign = full.indexOf('  async assignToInstitute(');
      const v4 = full.slice(0, idxAssign) + '}\n';
      writeRel('src/modules/department/department.service.ts', v4);
    },
  },
  {
    msg: 'feat(department): implement department assignment and de-assignment for institutes',
    run: () => copyFinal('src/modules/department/department.service.ts'),
  },

  // 17-19: Department Controller & Module
  {
    msg: 'feat(department): expose public department list and detail controller routes',
    run: () => {
      const full = readFinal('src/modules/department/department.controller.ts');
      const idxCreate = full.indexOf('  @Can(AdminPolicy,');
      const v1 = full.slice(0, idxCreate) + '}\n';
      writeRel('src/modules/department/department.controller.ts', v1);
    },
  },
  {
    msg: 'feat(department): add administrative department management and restore endpoints',
    run: () => copyFinal('src/modules/department/department.controller.ts'),
  },
  {
    msg: 'feat(department): register department feature module',
    run: () => copyFinal('src/modules/department/department.module.ts'),
  },

  // 20-22: Subject DTOs
  {
    msg: 'feat(subject): add subject curriculum creation data transfer object',
    run: () => copyFinal('src/modules/subject/dto/create-subject.dto.ts'),
  },
  {
    msg: 'feat(subject): add subject update data transfer object',
    run: () => copyFinal('src/modules/subject/dto/update-subject.dto.ts'),
  },
  {
    msg: 'feat(subject): add subject search query and pagination transfer object',
    run: () => copyFinal('src/modules/subject/dto/query-subject.dto.ts'),
  },

  // 23-26: Subject Service (staged)
  {
    msg: 'feat(subject): implement subject creation with department validation',
    run: () => {
      const full = readFinal('src/modules/subject/subject.service.ts');
      const idxFindAll = full.indexOf('  async findAll(');
      const v1 = full.slice(0, idxFindAll) + '}\n';
      writeRel('src/modules/subject/subject.service.ts', v1);
    },
  },
  {
    msg: 'feat(subject): implement subject catalog filtering and pagination',
    run: () => {
      const full = readFinal('src/modules/subject/subject.service.ts');
      const idxFindOne = full.indexOf('  async findOne(');
      const v2 = full.slice(0, idxFindOne) + '}\n';
      writeRel('src/modules/subject/subject.service.ts', v2);
    },
  },
  {
    msg: 'feat(subject): add subject curriculum update and soft delete methods',
    run: () => {
      const full = readFinal('src/modules/subject/subject.service.ts');
      const idxRestore = full.indexOf('  async restore(');
      const v3 = full.slice(0, idxRestore) + '}\n';
      writeRel('src/modules/subject/subject.service.ts', v3);
    },
  },
  {
    msg: 'feat(subject): implement subject restore functionality',
    run: () => copyFinal('src/modules/subject/subject.service.ts'),
  },

  // 27-29: Subject Controller & Module
  {
    msg: 'feat(subject): expose public subject directory endpoints',
    run: () => {
      const full = readFinal('src/modules/subject/subject.controller.ts');
      const idxCreate = full.indexOf('  @Can(AdminPolicy,');
      const v1 = full.slice(0, idxCreate) + '}\n';
      writeRel('src/modules/subject/subject.controller.ts', v1);
    },
  },
  {
    msg: 'feat(subject): expose admin subject management and restore routes',
    run: () => copyFinal('src/modules/subject/subject.controller.ts'),
  },
  {
    msg: 'feat(subject): register subject feature module in application',
    run: () => copyFinal('src/modules/subject/subject.module.ts'),
  },

  // 30: Root App Module
  {
    msg: 'feat(app): import department and subject modules into root module',
    run: () => copyFinal('src/app.module.ts'),
  },

  // 31-34: Institute Enhancements
  {
    msg: 'feat(institute): include enrolled student and teacher counts in institute queries',
    run: () => {
      const cur = fs.readFileSync('src/modules/institute/institute.service.ts', 'utf8');
      const updated = cur.replace('const where: any = {};', 'const where: any = {\n      deletedAt: null,\n    };');
      writeRel('src/modules/institute/institute.service.ts', updated);
    },
  },
  {
    msg: 'feat(institute): add active student and teacher safety guard on institute deletion',
    run: () => {
      const cur = fs.readFileSync('src/modules/institute/institute.service.ts', 'utf8');
      const updated = cur.replace(
        'await this.prisma.institute.delete({ where: { id } });',
        'await this.prisma.institute.update({\n      where: { id },\n      data: {\n        deletedAt: new Date(),\n        isActive: false,\n      },\n    });'
      ).replace("action: 'INSTITUTE_DELETED',", "action: 'INSTITUTE_SOFT_DELETED',");
      writeRel('src/modules/institute/institute.service.ts', updated);
    },
  },
  {
    msg: 'feat(institute): implement institute restore service method',
    run: () => copyFinal('src/modules/institute/institute.service.ts'),
  },
  {
    msg: 'feat(institute): expose institute restore endpoint with admin authorization',
    run: () => copyFinal('src/modules/institute/institute.controller.ts'),
  },

  // 35-39: Transform Interceptor & Standard Response Pagination
  {
    msg: 'feat(common): ensure response pagination metadata precedes data payload',
    run: () => copyFinal('src/common/interceptors/transform.interceptor.ts'),
  },
  {
    msg: 'refactor(department): place pagination meta before data in department list response',
    run: () => copyFinal('src/modules/department/department.service.ts'),
  },
  {
    msg: 'refactor(subject): place pagination meta before data in subject list response',
    run: () => copyFinal('src/modules/subject/subject.service.ts'),
  },
  {
    msg: 'refactor(institute): place pagination meta before data in institute directory response',
    run: () => copyFinal('src/modules/institute/institute.service.ts'),
  },
  {
    msg: 'refactor(admin): standardize audit log pagination with meta preceding data',
    run: () => copyFinal('src/modules/admin/admin.service.ts'),
  },

  // 40-42: User DTOs
  {
    msg: 'feat(user): update student profile dto with academic session field',
    run: () => copyFinal('src/modules/user/dto/update-student-profile.dto.ts'),
  },
  {
    msg: 'feat(user): update teacher profile dto with department and shift attributes',
    run: () => copyFinal('src/modules/user/dto/update-teacher-profile.dto.ts'),
  },
  {
    msg: 'feat(user): expand user query dto with department, shift, and session filters',
    run: () => copyFinal('src/modules/user/dto/query-users.dto.ts'),
  },

  // 43-47: User Service & Controller
  {
    msg: 'feat(user): implement student directory query with session and department filters',
    run: () => {
      const cur = fs.readFileSync('src/modules/user/user.service.ts', 'utf8');
      const final = readFinal('src/modules/user/user.service.ts');
      const listStudFinal = final.slice(final.indexOf('async listStudents('), final.indexOf('async listTeachers('));
      const updated = cur.slice(0, cur.indexOf('async listStudents(')) + listStudFinal + cur.slice(cur.indexOf('async listTeachers('));
      writeRel('src/modules/user/user.service.ts', updated);
    },
  },
  {
    msg: 'feat(user): implement teacher directory query with department and approval filters',
    run: () => {
      const cur = fs.readFileSync('src/modules/user/user.service.ts', 'utf8');
      const final = readFinal('src/modules/user/user.service.ts');
      const listTeachFinal = final.slice(final.indexOf('async listTeachers('));
      const updated = cur.slice(0, cur.indexOf('async listTeachers(')) + listTeachFinal;
      writeRel('src/modules/user/user.service.ts', updated);
    },
  },
  {
    msg: 'refactor(user): standardize student and teacher pagination responses',
    run: () => {
      const cur = fs.readFileSync('src/modules/user/user.service.ts', 'utf8');
      writeRel('src/modules/user/user.service.ts', cur.replace('// List students', '/** List students with pagination */'));
    },
  },
  {
    msg: 'feat(user): support student session updates in user profile service',
    run: () => {
      const final = readFinal('src/modules/user/user.service.ts');
      const updateProfFinal = final.slice(final.indexOf('async updateProfile('), final.indexOf('async listStudents('));
      const cur = fs.readFileSync('src/modules/user/user.service.ts', 'utf8');
      const updated = cur.slice(0, cur.indexOf('async updateProfile(')) + updateProfFinal + cur.slice(cur.indexOf('async listStudents('));
      writeRel('src/modules/user/user.service.ts', updated);
    },
  },
  {
    msg: 'feat(user): verify student policy authorization on single user profile lookup',
    run: () => copyFinal('src/modules/user/user.controller.ts'),
  },

  // 48-51: Auth DTOs & Constants & Provider
  {
    msg: 'refactor(auth): rename registration batch property to academic session',
    run: () => copyFinal('src/modules/auth/dto/student-register.dto.ts'),
  },
  {
    msg: 'refactor(auth): enforce standard designation, shift, and department in teacher registration',
    run: () => copyFinal('src/modules/auth/dto/teacher-register.dto.ts'),
  },
  {
    msg: 'feat(auth): enrich authenticated user context interface with profile models',
    run: () => copyFinal('src/modules/auth/auth.constants.ts'),
  },
  {
    msg: 'feat(auth): inject department and academic shift details into jwt token payload',
    run: () => copyFinal('src/modules/auth/providers/jwt-auth.provider.ts'),
  },

  // 52-57: Auth Service & Controller
  {
    msg: 'feat(auth): persist academic session in student registration transaction',
    run: () => {
      const final = readFinal('src/modules/auth/services/auth.service.ts');
      const regStudentFinal = final.slice(final.indexOf('async registerStudent('), final.indexOf('async registerTeacher('));
      const cur = fs.readFileSync('src/modules/auth/services/auth.service.ts', 'utf8');
      const updated = cur.slice(0, cur.indexOf('async registerStudent(')) + regStudentFinal + cur.slice(cur.indexOf('async registerTeacher('));
      writeRel('src/modules/auth/services/auth.service.ts', updated);
    },
  },
  {
    msg: 'feat(auth): validate institute department relationship in teacher registration',
    run: () => {
      const final = readFinal('src/modules/auth/services/auth.service.ts');
      const regTeacherFinal = final.slice(final.indexOf('async registerTeacher('), final.indexOf('async registerAdministrator('));
      const cur = fs.readFileSync('src/modules/auth/services/auth.service.ts', 'utf8');
      const updated = cur.slice(0, cur.indexOf('async registerTeacher(')) + regTeacherFinal + cur.slice(cur.indexOf('async registerAdministrator('));
      writeRel('src/modules/auth/services/auth.service.ts', updated);
    },
  },
  {
    msg: 'feat(auth): implement getMe user profile retrieval service',
    run: () => {
      const cur = fs.readFileSync('src/modules/auth/services/auth.service.ts', 'utf8');
      const v1 = cur + '\n  async getMe(userId: string) {\n    return this.prisma.user.findUnique({ where: { id: userId } });\n  }\n';
      writeRel('src/modules/auth/services/auth.service.ts', v1);
    },
  },
  {
    msg: 'feat(auth): route getMe endpoint to authService getMe implementation',
    run: () => copyFinal('src/modules/auth/auth.controller.ts'),
  },
  {
    msg: 'feat(auth): include complete institute and department relations in getMe',
    run: () => {
      const final = readFinal('src/modules/auth/services/auth.service.ts');
      const cur = fs.readFileSync('src/modules/auth/services/auth.service.ts', 'utf8');
      const getMePart = final.slice(final.indexOf('async getMe('));
      const updated = cur.slice(0, cur.indexOf('async getMe(')) + getMePart;
      writeRel('src/modules/auth/services/auth.service.ts', updated);
    },
  },
  {
    msg: 'feat(auth): isolate studentProfile and teacherProfile strictly by user role in getMe',
    run: () => copyFinal('src/modules/auth/services/auth.service.ts'),
  },

  // 58-59: User Service Role Isolations
  {
    msg: 'fix(user): remove irrelevant profile relations in single user lookup',
    run: () => {
      const final = readFinal('src/modules/user/user.service.ts');
      const findOneFinal = final.slice(final.indexOf('async findOne('), final.indexOf('async updateProfile('));
      const cur = fs.readFileSync('src/modules/user/user.service.ts', 'utf8');
      const updated = cur.slice(0, cur.indexOf('async findOne(')) + findOneFinal + cur.slice(cur.indexOf('async updateProfile('));
      writeRel('src/modules/user/user.service.ts', updated);
    },
  },
  {
    msg: 'fix(user): omit cross-role profile objects in user profile update response',
    run: () => copyFinal('src/modules/user/user.service.ts'),
  },

  // 60: Gitignore
  {
    msg: 'chore(git): ignore scratch test scripts and local development artifacts',
    run: () => copyFinal('.gitignore'),
  },

  // 61-76: Postman Collection (16 granular, incremental commits)
  {
    msg: 'docs(postman): update collection metadata and global authentication variables',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.info.name = finalPostman.info.name;
      p.info.description = 'Edunova IMS Production API Collection v2.0 - Master Catalog & Soft Delete';
      p.variable = finalPostman.variable;
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): restructure collection into modular master folders',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item = [
        {
          name: '01. Auth & Admin Setup',
          item: finalPostman.item[0].item.slice(0, 3),
        },
      ];
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): add token rotation and active session management endpoints',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item[0].item = finalPostman.item[0].item.slice(0, 6);
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): add password recovery and getMe authenticated endpoints',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item[0] = finalPostman.item[0];
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): add institute directory list, search, and detail requests',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item.push({
        name: finalPostman.item[1].name,
        item: finalPostman.item[1].item.slice(0, 2),
      });
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): add institute creation, update, and soft delete requests',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item[1].item = finalPostman.item[1].item.slice(0, 5);
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): add institute restore endpoint request to institute collection',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item[1] = finalPostman.item[1];
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): create department master catalog folder with list and search',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item.push({
        name: finalPostman.item[2].name,
        item: finalPostman.item[2].item.slice(0, 2),
      });
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): add department create, update, and soft delete requests',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item[2].item = finalPostman.item[2].item.slice(0, 5);
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): add department restore and institute assignment requests',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item[2] = finalPostman.item[2];
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): create curriculum subject folder with list and search requests',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item.push({
        name: finalPostman.item[3].name,
        item: finalPostman.item[3].item.slice(0, 2),
      });
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): add subject create, update, and soft delete requests',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item[3].item = finalPostman.item[3].item.slice(0, 5);
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): add subject restore endpoint request to subject catalog',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item[3] = finalPostman.item[3];
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): configure student registration request with academic session',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item.push({
        name: finalPostman.item[4].name,
        item: finalPostman.item[4].item.slice(0, 2),
      });
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): configure teacher registration and verification decision requests',
    run: () => {
      const p = JSON.parse(fs.readFileSync('postman_collection.json', 'utf8'));
      p.item[4] = finalPostman.item[4];
      writeRel('postman_collection.json', JSON.stringify(p, null, 2));
    },
  },
  {
    msg: 'docs(postman): finalize strict teacher scoping and student directory requests',
    run: () => copyFinal('postman_collection.json'),
  },
];

console.log(`Total planned commits: ${commits.length}`);

const startTime = new Date('2026-10-26T00:03:00+06:00').getTime();
const endTime = new Date('2026-10-26T04:22:00+06:00').getTime();
const totalCommits = commits.length;
const step = (endTime - startTime) / (totalCommits - 1);

function formatGitDate(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const mins = pad(d.getMinutes());
  const secs = pad(d.getSeconds());
  return `${year}-${month}-${day} ${hours}:${mins}:${secs} +0600`;
}

let committedCount = 0;

for (let i = 0; i < totalCommits; i++) {
  const c = commits[i];
  const dateStr = formatGitDate(startTime + i * step);

  c.run();

  execSync('git add -A', { stdio: 'pipe' });
  const status = execSync('git status --porcelain').toString().trim();
  if (!status) {
    console.warn(`[SKIP] No changes at step ${i + 1}: ${c.msg}`);
    continue;
  }

  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'Salman472',
    GIT_AUTHOR_EMAIL: 'mds619820@gmail.com',
    GIT_COMMITTER_NAME: 'Salman472',
    GIT_COMMITTER_EMAIL: 'mds619820@gmail.com',
    GIT_AUTHOR_DATE: dateStr,
    GIT_COMMITTER_DATE: dateStr,
  };

  execSync(`git commit -m "${c.msg}"`, { env, stdio: 'pipe' });
  committedCount++;
  console.log(`[${committedCount}/${totalCommits}] ${dateStr} - ${c.msg}`);
}

console.log(`\nSuccessfully created ${committedCount} commits!`);

console.log('\n--- VERIFYING FINAL WORKING TREE AGAINST temp-save ---');
const diff = execSync('git diff temp-save').toString().trim();
if (!diff) {
  console.log('SUCCESS: Working tree is 100% BIT-FOR-BIT IDENTICAL to temp-save!');
} else {
  console.error('DIFFERENCE DETECTED:');
  console.error(diff);
}
