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
  samplePayloads: {
    recommendedCopyPasteUsingRollNo: Record<string, any>;
    usingStudentUuid: Record<string, any>;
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
      title: 'Edunova Result Submission & Integration Guidelines',
      version: '2.0',
      description:
        'Official specifications, JSON copy-paste formats, and validation rules for submitting student marks into the Edunova Academic System.',
      lastUpdated: new Date().toISOString(),
      updatedBy: 'System Administration',
      instructions: [
        'Teachers can submit results in 4 ways: Standard Form Submit, JSON Copy-Paste, Excel/CSV Upload, or Bulk Multi-Exams.',
        'When using JSON Copy-Paste, you can provide either "rollNo" (Class/Board Roll) or "studentId" (UUID). Using "rollNo" is recommended for convenience.',
        'Total marks must be greater than 0, and obtained marks cannot exceed total marks.',
        'If "publish" is set to true, marks become instantly visible to students; if false, they are saved as a private Draft.',
        'Subject must belong to your authorized department and semester.',
      ],
      customNotes: null,
      supportedMethods: [
        {
          method: 'POST',
          endpoint: '/api/v1/dashboard/teacher/marks/paste-json',
          name: 'JSON Copy & Paste Import',
          description:
            'Allows teachers to copy and paste JSON data directly into the system. Supports both rollNo and studentId.',
        },
        {
          method: 'POST',
          endpoint: '/api/v1/dashboard/teacher/marks',
          name: 'Standard Result Submit',
          description:
            'Submit a single exam result with marks via JSON API.',
        },
        {
          method: 'POST',
          endpoint: '/api/v1/dashboard/teacher/marks/import-excel',
          name: 'Excel / CSV File Upload',
          description:
            'Upload a spreadsheet with Roll No and Marks columns.',
        },
        {
          method: 'POST',
          endpoint: '/api/v1/dashboard/teacher/marks/bulk',
          name: 'Bulk Multi-Exams Submission',
          description:
            'Submit multiple different exams (e.g. CT1, CT2, Quiz) in one request.',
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
      samplePayloads: {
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
      instructions: Array.isArray(meta.instructions) && meta.instructions.length > 0
        ? meta.instructions
        : defaultGuide.instructions,
      customNotes: meta.customNotes !== undefined ? meta.customNotes : defaultGuide.customNotes,
      rules: Array.isArray(meta.rules) && meta.rules.length > 0 ? meta.rules : defaultGuide.rules,
      lastUpdated: latestConfig.createdAt.toISOString(),
      updatedBy: latestConfig.actor ? `${latestConfig.actor.name} (${latestConfig.actor.role})` : 'Administrator',
      ...(meta.samplePayload ? {
        samplePayloads: {
          ...defaultGuide.samplePayloads,
          recommendedCopyPasteUsingRollNo: meta.samplePayload,
        },
      } : {}),
    };
  }

  /**
   * Admin updates or creates new Result Submission Guidelines & Rules
   */
  async updateResultGuide(
    adminUser: AuthenticatedUserContext,
    dto: {
      title?: string;
      description?: string;
      instructions?: string[];
      customNotes?: string;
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
        instructions: dto.instructions,
        customNotes: dto.customNotes?.trim(),
        samplePayload: dto.samplePayload,
        rules: dto.rules,
        updatedAt: new Date().toISOString(),
      },
    });

    const updatedGuide = await this.getResultGuide();
    return {
      success: true,
      message: 'Result submission guidelines have been successfully updated',
      data: updatedGuide,
    };
  }
}
