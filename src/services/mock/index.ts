import type { Services } from "../contracts";
import { mockAuthService } from "./auth";
import { mockAssignmentService, mockAttendanceService, mockExamService, mockStudentService, mockTeacherService } from "./academic";
import { mockAdminService, mockFeeService, mockFinanceService } from "./admin";
import { mockCommunicationService, mockNotificationService, mockProfileService, mockSearchService } from "./communication";
import { mockAiService } from "./ai";
import { mockPlatformService } from "./platform";
import { mockDriverService } from "./driver";

/** In-browser implementations backed by seeded sample data. DEVELOPMENT ONLY. */
export const mockServices: Services = {
  auth: mockAuthService,
  students: mockStudentService,
  teachers: mockTeacherService,
  attendance: mockAttendanceService,
  assignments: mockAssignmentService,
  exams: mockExamService,
  fees: mockFeeService,
  finance: mockFinanceService,
  admin: mockAdminService,
  notifications: mockNotificationService,
  communication: mockCommunicationService,
  ai: mockAiService,
  search: mockSearchService,
  profile: mockProfileService,
  platform: mockPlatformService,
  driver: mockDriverService,
};
