import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../../../core/prisma/prisma.service.js';
import { AuditService } from '../../../../core/audit/audit.service.js';
import { AdminPolicy } from '../../../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../../../auth/auth.constants.js';

export interface ResultGuideData {
  title: string;
  version: string;
  description: string;
  lastUpdated: string;
  updatedBy: string;
  markdownDocumentation?: string | null;
  workflow: Array<{
    step: number;
    title: string;
    description: string;
    endpoint?: string;
  }>;
  instructions: string[];
  customNotes?: string | null;
  supportedMethods: Array<{
    method: string;
    endpoint: string;
    name: string;
    description: string;
  }>;
  jsonSchema: {
    description: string;
    fields: Array<{
      field: string;
      type: string;
      required: boolean | string;
      description: string;
      example?: any;
    }>;
    marksItemFields: Array<{
      field: string;
      type: string;
      required: boolean | string;
      description: string;
      example?: any;
    }>;
  };
  examples: {
    recommendedCopyPasteUsingRollNo: Record<string, any>;
    midtermExamWithPassMarks: Record<string, any>;
    usingStudentUuid: Record<string, any>;
    bulkMultipleExamsSubmit: Array<Record<string, any>>;
    excelCsvFormat: {
      headers: string[];
      sampleRows: Array<Record<string, any>>;
      explanation: string;
    };
    textareaWrapperExample: Record<string, any>;
  };
  gradingScale: Array<{
    marksPercentage: string;
    grade: string;
    gradePoint: number;
    remarks: string;
  }>;
  rules: string[];
}

@Injectable()
export class ResultGuideService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly adminPolicy: AdminPolicy,
  ) {}

  /**
   * Generates default baseline documentation for result submission
   */
  private getDefaultGuide(): ResultGuideData {
    return {
      title: 'Edunova Result Submission & Integration Guidelines (শিক্ষকদের রেজাল্ট গাইড)',
      version: '2.1',
      description:
        'Official specifications, JSON copy-paste formats, Excel formats, and validation rules for submitting student marks into Edunova.',
      lastUpdated: new Date().toISOString(),
      updatedBy: 'System Administration',
      markdownDocumentation: `
# 📝 শিক্ষক রেজাল্ট সাবমিশন গাইডলাইন (Edunova System)

শিক্ষকগণ ৪টি উপায়ে রেজাল্ট এন্ট্রি করতে পারবেন:
1. **JSON Copy-Paste:** সরাসরি রোল নম্বর এবং মার্কস সহ JSON কপি করে পেস্ট করা (সবচেয়ে দ্রুত ও সহজ)।
2. **Direct Submit Form:** ফ্রন্টএন্ড ফর্ম থেকে একক পরীক্ষার নম্বর ইনপুট দেওয়া।
3. **Excel / CSV Upload:** রোল নম্বর ও নম্বরের এক্সেল ফাইল সরাসরি আপলোড করা।
4. **Bulk Submit:** একসাথে একাধিক পরীক্ষা (যেমন: CT1, CT2, Quiz) এক ক্লিকে সাবমিট করা।

### ⚠️ গুরুত্বপূর্ণ নিয়মাবলী:
* ছাত্রদের রোল নম্বর (\`rollNo\`) ব্যবহার করুন, কোনো কঠিন UUID মুখস্থ করার প্রয়োজন নেই।
* পরীক্ষা নেওয়ার পর যদি সাথে সাথে ছাত্রদের ফলাফল দেখাতে চান তবে \`"publish": true\` রাখবেন, অন্যথায় \`"publish": false\` দিলে ড্রাফট থাকবে।
* প্রাপ্ত নম্বর (\`obtainedMarks\`) কখনোই মোট নম্বর (\`totalMarks\`) এর চেয়ে বড় কিংবা ঋণাত্মক হতে পারবে না।
      `.trim(),
      workflow: [
        {
          step: 1,
          title: 'সেমিস্টার সিলেক্ট করুন ও সাবজেক্ট নিন',
          description:
            'প্রথমে সেমিস্টার সিলেক্ট করুন (যেমন: 4), API স্বয়ংক্রিয়ভাবে আপনার ডিপার্টমেন্টের ওই সেমিস্টারের সাবজেক্ট লিস্ট ফিরিয়ে দিবে।',
          endpoint: 'GET /dashboard/teacher/marks/subjects?semester=4',
        },
        {
          step: 2,
          title: 'স্টুডেন্টদের তালিকা ও রোল দেখুন (ঐচ্ছিক)',
          description:
            'সেমিস্টার ও সেশন অনুযায়ী কোন কোন স্টুডেন্ট ক্লাসে আছে তাদের রোল ও আইডি দেখতে পারেন।',
          endpoint: 'GET /dashboard/teacher/marks/students?semester=4&session=2023-24',
        },
        {
          step: 3,
          title: 'রেজাল্ট পেস্ট অথবা সাবমিট করুন',
          description:
            'রোল নম্বর ও প্রাপ্ত নম্বর সহ JSON পেস্ট করুন বা ফর্ম ফিলাপ করে সাবমিট বাটনে চাপ দিন।',
          endpoint: 'POST /dashboard/teacher/marks/paste-json',
        },
      ],
      instructions: [
        'Teachers can submit results in 4 ways: Standard Form Submit, JSON Copy-Paste, Excel/CSV Upload, or Bulk Multi-Exams.',
        'When using JSON Copy-Paste, you can provide either "rollNo" (Class/Board Roll) or "studentId" (UUID). Using "rollNo" is recommended for convenience.',
        'Total marks must be greater than 0, and obtained marks cannot exceed total marks.',
        'If "publish" is set to true, marks become instantly visible to students; if false, they are saved as a private Draft.',
        'Subject must belong to your authorized department and semester.',
      ],
      customNotes: 'সকল শিক্ষককে পরীক্ষা গ্রহণের সর্বোচ্চ ৭ কার্যদিবসের মধ্যে ফলাফল ইনপুট দেওয়ার অনুরোধ করা যাচ্ছে।',
      supportedMethods: [
        {
          method: 'POST',
          endpoint: '/api/v1/dashboard/teacher/marks/paste-json',
          name: 'JSON Copy & Paste Import (পেস্ট করে রেজাল্ট দিন)',
          description:
            'Allows teachers to copy and paste JSON data directly into the system. Supports rollNo directly.',
        },
        {
          method: 'POST',
          endpoint: '/api/v1/dashboard/teacher/marks',
          name: 'Standard Result Submit (ফর্ম থেকে রেজাল্ট দিন)',
          description:
            'Submit a single exam result with marks via standard form JSON payload.',
        },
        {
          method: 'POST',
          endpoint: '/api/v1/dashboard/teacher/marks/import-excel',
          name: 'Excel / CSV File Upload (এক্সেল ফাইল আপলোড)',
          description:
            'Upload a spreadsheet with Roll No and Marks columns to auto-generate marks.',
        },
        {
          method: 'POST',
          endpoint: '/api/v1/dashboard/teacher/marks/bulk',
          name: 'Bulk Multi-Exams Submission (একাধিক পরীক্ষা একসাথে)',
          description:
            'Submit multiple different exams (e.g. CT1, CT2, Quiz) simultaneously in one request.',
        },
      ],
      jsonSchema: {
        description: 'Complete schema definition for JSON result submission.',
        fields: [
          {
            field: 'subjectId',
            type: 'string (UUID)',
            required: true,
            description: 'Subject UUID retrieved from /dashboard/teacher/marks/subjects?semester=4',
            example: '3a3a6c21-81b6-4883-a3ef-1022eaea1aeb',
          },
          {
            field: 'examName',
            type: 'string (2-120 chars)',
            required: true,
            description: 'Descriptive title of the exam',
            example: 'Class Test 1',
          },
          {
            field: 'semester',
            type: 'number (1-8)',
            required: true,
            description: 'Academic semester',
            example: 4,
          },
          {
            field: 'session',
            type: 'string',
            required: true,
            description: 'Academic session year (e.g. 2023-24 or 2023-2024)',
            example: '2023-24',
          },
          {
            field: 'totalMarks',
            type: 'number (>= 1)',
            required: true,
            description: 'Full marks allocated for this exam',
            example: 20,
          },
          {
            field: 'passMarks',
            type: 'number',
            required: false,
            description: 'Passing score threshold (defaults to 40% if omitted)',
            example: 8,
          },
          {
            field: 'publish',
            type: 'boolean',
            required: false,
            description: 'true = publish to students immediately, false = save as draft',
            example: true,
          },
          {
            field: 'shift',
            type: 'string ("FIRST" | "SECOND")',
            required: false,
            description: 'Shift of the class. Defaults to teacher profile shift.',
            example: 'FIRST',
          },
          {
            field: 'remarks',
            type: 'string',
            required: false,
            description: 'General remarks or notes for the overall exam',
            example: 'Covered Chapter 1 to 3',
          },
          {
            field: 'marks',
            type: 'array of student mark objects',
            required: true,
            description: 'Array containing each student\'s marks',
          },
        ],
        marksItemFields: [
          {
            field: 'rollNo',
            type: 'string',
            required: 'Required if studentId is not provided',
            description: 'Student Board/Class Roll Number. Auto-resolved by backend.',
            example: '610234',
          },
          {
            field: 'studentId',
            type: 'string (UUID)',
            required: 'Required if rollNo is not provided',
            description: 'Unique internal UUID of the student.',
            example: 'c74ac788-a175-4487-81a3-a2c9c8b71e0e',
          },
          {
            field: 'obtainedMarks',
            type: 'number (0 to totalMarks)',
            required: true,
            description: 'Marks scored by the student in this exam.',
            example: 18,
          },
          {
            field: 'remarks',
            type: 'string (max 255 chars)',
            required: false,
            description: 'Individual comment or feedback.',
            example: 'Excellent',
          },
        ],
      },
      examples: {
        recommendedCopyPasteUsingRollNo: {
          subjectId: '3a3a6c21-81b6-4883-a3ef-1022eaea1aeb',
          examName: 'Class Test 1',
          semester: 4,
          session: '2023-24',
          totalMarks: 20,
          passMarks: 8,
          publish: true,
          marks: [
            {
              rollNo: '610234',
              obtainedMarks: 18,
              remarks: 'Excellent',
            },
            {
              rollNo: '610235',
              obtainedMarks: 14,
              remarks: 'Good',
            },
            {
              rollNo: '610236',
              obtainedMarks: 19,
              remarks: 'Top score',
            },
          ],
        },
        midtermExamWithPassMarks: {
          subjectId: '3a3a6c21-81b6-4883-a3ef-1022eaea1aeb',
          examName: 'Midterm Examination 2024',
          examType: 'MID_TERM',
          semester: 4,
          session: '2023-24',
          totalMarks: 60,
          passMarks: 24,
          publish: true,
          remarks: 'Midterm conducted on 15th October',
          marks: [
            {
              rollNo: '610234',
              obtainedMarks: 52,
              remarks: 'Passed with Distinction',
            },
            {
              rollNo: '610235',
              obtainedMarks: 45,
              remarks: 'Passed',
            },
          ],
        },
        usingStudentUuid: {
          subjectId: '3a3a6c21-81b6-4883-a3ef-1022eaea1aeb',
          examName: 'Class Test 1',
          semester: 4,
          session: '2023-24',
          totalMarks: 20,
          passMarks: 8,
          publish: true,
          marks: [
            {
              studentId: 'c74ac788-a175-4487-81a3-a2c9c8b71e0e',
              obtainedMarks: 18,
              remarks: 'Excellent',
            },
            {
              studentId: 'd2a717f0-a361-4711-ad28-a28bd7fb6ece',
              obtainedMarks: 14,
              remarks: 'Good',
            },
          ],
        },
        bulkMultipleExamsSubmit: [
          {
            subjectId: '3a3a6c21-81b6-4883-a3ef-1022eaea1aeb',
            examName: 'Class Test 1',
            semester: 4,
            session: '2023-24',
            totalMarks: 20,
            publish: true,
            marks: [
              { rollNo: '610234', obtainedMarks: 18 },
              { rollNo: '610235', obtainedMarks: 14 },
            ],
          },
          {
            subjectId: '3a3a6c21-81b6-4883-a3ef-1022eaea1aeb',
            examName: 'Class Test 2',
            semester: 4,
            session: '2023-24',
            totalMarks: 20,
            publish: true,
            marks: [
              { rollNo: '610234', obtainedMarks: 19 },
              { rollNo: '610235', obtainedMarks: 16 },
            ],
          },
        ],
        excelCsvFormat: {
          headers: ['Roll No', 'Student Name', 'Marks', 'Remarks'],
          sampleRows: [
            { 'Roll No': '610234', 'Student Name': 'Tanvir Ahmed', 'Marks': 18, 'Remarks': 'Excellent' },
            { 'Roll No': '610235', 'Student Name': 'Salman Hossain', 'Marks': 14, 'Remarks': 'Good' },
          ],
          explanation: 'এক্সেল ফাইলে কমপক্ষে "Roll No" এবং "Marks" কলাম দুটি থাকতে হবে।',
        },
        textareaWrapperExample: {
          rawJson:
            '{"subjectId":"3a3a6c21-81b6-4883-a3ef-1022eaea1aeb","examName":"Quiz 1","semester":4,"session":"2023-24","totalMarks":20,"publish":true,"marks":[{"rollNo":"610234","obtainedMarks":18}]}',
        },
      },
      gradingScale: [
        { marksPercentage: '80% - 100%', grade: 'A+', gradePoint: 4.0, remarks: 'Outstanding' },
        { marksPercentage: '75% - 79%', grade: 'A', gradePoint: 3.75, remarks: 'Excellent' },
        { marksPercentage: '70% - 74%', grade: 'A-', gradePoint: 3.5, remarks: 'Very Good' },
        { marksPercentage: '65% - 69%', grade: 'B+', gradePoint: 3.25, remarks: 'Good' },
        { marksPercentage: '60% - 64%', grade: 'B', gradePoint: 3.0, remarks: 'Satisfactory' },
        { marksPercentage: '55% - 59%', grade: 'B-', gradePoint: 2.75, remarks: 'Above Average' },
        { marksPercentage: '50% - 54%', grade: 'C+', gradePoint: 2.5, remarks: 'Average' },
        { marksPercentage: '45% - 49%', grade: 'C', gradePoint: 2.25, remarks: 'Pass' },
        { marksPercentage: '40% - 44%', grade: 'D', gradePoint: 2.0, remarks: 'Bare Pass' },
        { marksPercentage: 'Below 40%', grade: 'F', gradePoint: 0.0, remarks: 'Fail' },
      ],
      rules: [
        'Roll numbers are automatically matched within the teacher\'s department and semester.',
        'Students must be currently active or pending in the system.',
        'Negative obtained marks or marks exceeding total marks will be rejected with an immediate error.',
        'Draft results can be edited and published later at any time by the teacher.',
      ],
    };
  }

  /**
   * Retrieves the current active result submission guide.
   * Merges system defaults with any customized guidelines created/updated by Administrators.
   */
  async getResultGuide(): Promise<ResultGuideData> {
    const defaultGuide = this.getDefaultGuide();

    // Fetch the latest admin customization log from database
    const latestConfig = await this.prisma.auditLog.findFirst({
      where: {
        action: 'RESULT_GUIDE_CONFIG',
        entityId: 'RESULT_GUIDE',
      },
      orderBy: { createdAt: 'desc' },
      include: {
        actor: { select: { name: true, role: true } },
      },
    });

    if (!latestConfig || !latestConfig.metadata) {
      return defaultGuide;
    }

    const meta = latestConfig.metadata as Record<string, any>;
    return {
      ...defaultGuide,
      title: meta.title || defaultGuide.title,
      description: meta.description || defaultGuide.description,
      markdownDocumentation: meta.markdownDocumentation || defaultGuide.markdownDocumentation,
      instructions: Array.isArray(meta.instructions) && meta.instructions.length > 0
        ? meta.instructions
        : defaultGuide.instructions,
      workflow: Array.isArray(meta.workflow) && meta.workflow.length > 0
        ? meta.workflow
        : defaultGuide.workflow,
      customNotes: meta.customNotes !== undefined ? meta.customNotes : defaultGuide.customNotes,
      rules: Array.isArray(meta.rules) && meta.rules.length > 0 ? meta.rules : defaultGuide.rules,
      lastUpdated: latestConfig.createdAt.toISOString(),
      updatedBy: latestConfig.actor ? `${latestConfig.actor.name} (${latestConfig.actor.role})` : 'Administrator',
      examples: {
        ...defaultGuide.examples,
        ...meta.examples,
        ...(meta.samplePayload ? { recommendedCopyPasteUsingRollNo: meta.samplePayload } : {}),
      },
    };
  }

  /**
   * Admin updates or creates new Result Submission Guidelines, Examples & Rules
   */
  async updateResultGuide(
    adminUser: AuthenticatedUserContext,
    dto: {
      title?: string;
      description?: string;
      markdownDocumentation?: string;
      workflow?: Array<{ step: number; title: string; description: string; endpoint?: string }>;
      instructions?: string[];
      customNotes?: string;
      examples?: Record<string, any>;
      samplePayload?: any;
      rules?: string[];
    },
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (!this.adminPolicy.manageUsers(adminUser)) {
      throw new ForbiddenException('Only Administrators can update Result Guidelines');
    }

    if (dto.instructions && !Array.isArray(dto.instructions)) {
      throw new BadRequestException('instructions must be an array of strings');
    }

    if (dto.rules && !Array.isArray(dto.rules)) {
      throw new BadRequestException('rules must be an array of strings');
    }

    if (dto.workflow && !Array.isArray(dto.workflow)) {
      throw new BadRequestException('workflow must be an array of step objects');
    }

    await this.auditService.logEvent({
      action: 'RESULT_GUIDE_CONFIG',
      entityType: 'SystemConfig',
      entityId: 'RESULT_GUIDE',
      actorId: adminUser.id,
      ipAddress,
      userAgent,
      metadata: {
        title: dto.title?.trim(),
        description: dto.description?.trim(),
        markdownDocumentation: dto.markdownDocumentation?.trim(),
        workflow: dto.workflow,
        instructions: dto.instructions,
        customNotes: dto.customNotes?.trim(),
        examples: dto.examples,
        samplePayload: dto.samplePayload,
        rules: dto.rules,
        updatedAt: new Date().toISOString(),
      },
    });

    const updatedGuide = await this.getResultGuide();
    return {
      success: true,
      message: 'Result submission guidelines with examples have been successfully updated',
      data: updatedGuide,
    };
  }
}
