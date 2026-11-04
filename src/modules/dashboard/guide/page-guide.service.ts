import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../core/prisma/prisma.service.js';

export interface PageGuideSection {
  title: string;
  description: string;
  steps?: string[];
  tips?: string[];
}

export interface PageGuideData {
  pageKey: string;
  title: string;
  targetRole: 'TEACHER' | 'STUDENT' | 'ADMIN' | 'ALL';
  badge: string;
  summary: string;
  sections: PageGuideSection[];
  quickFaq?: { question: string; answer: string }[];
  updatedAt?: string;
  customizedByAdmin?: boolean;
}

const DEFAULT_GUIDES: Record<string, PageGuideData> = {
  'teacher-attendance': {
    pageKey: 'teacher-attendance',
    title: 'Daily Attendance & Date-wise Register Guide',
    targetRole: 'TEACHER',
    badge: 'Attendance Module',
    summary: 'Master guide for taking daily classroom attendance, pre-enrolling offline students by roll number, and exporting PDF/Excel attendance registers.',
    sections: [
      {
        title: '1. Single-Click Attendance Selection',
        description: 'Simply select your Subject and Semester. The system automatically derives your Institute, Department, and Shift.',
        steps: [
          'Choose Subject and Semester from dropdown.',
          'Review the student list automatically populated by Roll Number order.',
          'Mark PRESENT (default) or toggle ABSENT for students who are not in class.',
          'Click "Submit Attendance" to finalize and notify students.',
        ],
      },
      {
        title: '2. Adding Students Who Do Not Have Accounts Yet (Pre-enrollment)',
        description: 'If new students join class before signing up online, you can pre-enroll them with their Name and Roll Number.',
        steps: [
          'Click "Pre-Enroll Students" or "Add Student".',
          'Provide Student Name, Roll No, and Shift.',
          'System immediately adds them to your attendance list.',
          'When the student signs up later via the Claim Account page, their attendance records automatically merge seamlessly!',
        ],
      },
      {
        title: '3. Date-wise Attendance Register (PDF & Excel Download)',
        description: 'Need a printout for the department head or semester inspection? Download the complete multi-date matrix.',
        steps: [
          'Select your Subject and optional Date Range (e.g. 2026-10-01 to 2026-10-31).',
          'Click "Download PDF" for a landscape printable sheet with daily P/A checkmarks and % totals.',
          'Click "Download Excel" for full spreadsheet data analysis.',
        ],
      },
    ],
    quickFaq: [
      {
        question: 'Can I edit an attendance session after submitting?',
        answer: 'Yes, go to Attendance History, select the session, and click "Update Records".',
      },
      {
        question: 'What if a student changes shift?',
        answer: 'The system strictly isolates 1st and 2nd shift attendance so students are never mixed.',
      },
    ],
  },
  'teacher-marks': {
    pageKey: 'teacher-marks',
    title: 'Exam Results, JSON Import & Master Overview Guide',
    targetRole: 'TEACHER',
    badge: 'Marks & Results',
    summary: 'Instructions on publishing exam marks, using 1-click JSON copy-paste, uploading Excel spreadsheets, and generating master academic overview PDFs.',
    sections: [
      {
        title: '1. Fast Result Entry & Publishing',
        description: 'Create Class Tests (CT), Midterms, Quizzes, or Finals in seconds.',
        steps: [
          'Input Exam Name (e.g. "Class Test 1"), Exam Type, Total Marks, and Pass Marks.',
          'Enter marks for each student next to their roll number.',
          'Toggle "Publish Now" to make marks immediately visible on students\' report cards.',
        ],
      },
      {
        title: '2. JSON Copy & Paste Import',
        description: 'Have scores in a spreadsheet, AI prompt, or notepad? Copy JSON and paste it directly.',
        steps: [
          'Format data as [{ "rollNo": "701", "marks": 18 }, { "rollNo": "702", "marks": 20 }].',
          'Paste into the JSON box and click Submit.',
          'System auto-resolves roll numbers to student profiles and calculates letter grades.',
        ],
      },
      {
        title: '3. 1-Click Semester & Subject Master Overview PDF',
        description: 'Generate an executive landscape summary report combining attendance and all exam marks.',
        steps: [
          'Select Subject and Semester.',
          'Click "Generate Master Overview PDF".',
          'The PDF shows total classes held, present/absent counts, scores in all exams conducted, overall %, and remarks.',
        ],
      },
    ],
  },
  'teacher-diary': {
    pageKey: 'teacher-diary',
    title: 'Digital Class Diary & Smart Exam Reminders Guide',
    targetRole: 'TEACHER',
    badge: 'Academic Diary',
    summary: 'Keep students informed about daily topics, upcoming lecture plans, download links for notes, and automated countdown reminders for exams.',
    sections: [
      {
        title: '1. Posting Daily Class Updates',
        description: 'Document what was covered in class today so students can review at home.',
        steps: [
          'Select Subject and enter today\'s Chapter / Topics taught.',
          'Enter "Next Class Plan" so students can prepare ahead of time.',
          'Attach a Class Note URL (Google Drive, Dropbox, or PDF link).',
          'Save entry. The update is instantly visible on students\' diaries.',
        ],
      },
      {
        title: '2. Scheduling Exam & Class Test Reminders',
        description: 'Announce an upcoming CT or quiz with automatic countdown alerts.',
        steps: [
          'Check "Upcoming Exam Announcement".',
          'Enter Exam Title (e.g. CT-2), Date, and Syllabus.',
          'Students receive urgent alerts starting 2 days prior with exact countdown days remaining.',
        ],
      },
    ],
  },
  'student-claim': {
    pageKey: 'student-claim',
    title: 'Student Account Claiming Guide',
    targetRole: 'STUDENT',
    badge: 'Account Activation',
    summary: 'Step-by-step instructions for students to claim their teacher-pre-enrolled accounts and set their permanent passwords.',
    sections: [
      {
        title: 'How to Claim Your Student Account',
        description: 'If your teacher has already taken your attendance or entered your marks in class, your profile exists in the system.',
        steps: [
          'Go to the "Claim Account" page.',
          'Select your Department, Shift (1st Shift / 2nd Shift), and enter your Official Roll Number.',
          'Enter your personal Email address, Phone number, and choose a secure Password.',
          'Click "Claim & Activate Account".',
          'Your profile is instantly activated with all past attendance and exam scores preserved!',
        ],
      },
    ],
  },
  'student-overview': {
    pageKey: 'student-overview',
    title: 'Student Dashboard & Semester Progression Guide',
    targetRole: 'STUDENT',
    badge: 'Student Portal',
    summary: 'Understanding your semester attendance rate, GPA calculations, lecture diaries, and switching between semesters.',
    sections: [
      {
        title: 'Clean Semester Experience',
        description: 'When you advance to a new semester, your dashboard starts fresh with your new subjects and clean attendance.',
        steps: [
          'Active view shows attendance and marks for your current semester.',
          'Use the "Semester Selector" archive dropdown to look back at previous semesters\' reports anytime.',
        ],
      },
      {
        title: 'Smart Reminders',
        description: 'Check the "Upcoming Exams" widget on your dashboard to see countdown alerts for class tests and midterms.',
      },
    ],
  },
  'admin-overview': {
    pageKey: 'admin-overview',
    title: 'Administrator Institute Management Guide',
    targetRole: 'ADMIN',
    badge: 'Administration',
    summary: 'System overview for department creation, teacher approvals, student verification, and platform integrity.',
    sections: [
      {
        title: '1. Teacher Approvals',
        description: 'When teachers sign up, they remain pending until an administrator approves their department and shift assignment.',
      },
      {
        title: '2. Institutional Health',
        description: 'Monitor total attendance taken across all departments and track exam result publications in real-time.',
      },
    ],
  },
};

@Injectable()
export class PageGuideService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 1. Get guide for a specific page key
   */
  async getPageGuide(pageKey: string): Promise<PageGuideData> {
    const customLog = await this.prisma.auditLog.findFirst({
      where: {
        action: 'PAGE_GUIDE_CONFIG',
        entityId: pageKey,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (customLog && customLog.metadata) {
      return {
        ...(customLog.metadata as unknown as PageGuideData),
        customizedByAdmin: true,
        updatedAt: customLog.createdAt.toISOString(),
      };
    }

    const defaultGuide = DEFAULT_GUIDES[pageKey];
    if (defaultGuide) {
      return defaultGuide;
    }

    // Generic fallback guide
    return {
      pageKey,
      title: `${pageKey.replace(/-/g, ' ').toUpperCase()} Guide`,
      targetRole: 'ALL',
      badge: 'Edunova Portal',
      summary: `Help documentation and guidelines for ${pageKey}.`,
      sections: [
        {
          title: 'General Instructions',
          description: 'Use the controls on this page to manage your academic workflows.',
          tips: ['Ensure your profile department and semester settings are accurate.'],
        },
      ],
    };
  }

  /**
   * 2. List all available page guides
   */
  async listAllGuides(): Promise<PageGuideData[]> {
    const keys = Object.keys(DEFAULT_GUIDES);
    const results: PageGuideData[] = [];

    for (const k of keys) {
      results.push(await this.getPageGuide(k));
    }
    return results;
  }

  /**
   * 3. Admin updates/customizes documentation for a page
   */
  async updatePageGuide(
    adminUserId: string,
    pageKey: string,
    dto: Partial<PageGuideData>,
  ) {
    const existing = await this.getPageGuide(pageKey);
    const updated: PageGuideData = {
      ...existing,
      ...dto,
      pageKey,
      customizedByAdmin: true,
      updatedAt: new Date().toISOString(),
    };

    await this.prisma.auditLog.create({
      data: {
        actorId: adminUserId,
        action: 'PAGE_GUIDE_CONFIG',
        entityType: 'PAGE_GUIDE',
        entityId: pageKey,
        metadata: updated as any,
      },
    });

    return {
      success: true,
      message: `Documentation for "${pageKey}" updated successfully!`,
      data: updated,
    };
  }
}
