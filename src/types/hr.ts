export type UserRole = 'manager' | 'member' | 'requester';

export type TaskCadence = 'daily' | 'weekly' | 'monthly';
export type TaskCategory =
  | 'Recruitment'
  | 'Onboarding'
  | 'Compliance'
  | 'Payroll'
  | 'Employee Relations'
  | 'Operations';
export type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done';

export type PipelineStage =
  | 'Sourcing'
  | 'Screening'
  | 'Interview'
  | 'Offer'
  | 'Hired'
  | 'Archived';

export type OnboardingPhase =
  | 'Pre-boarding'
  | 'Day 1'
  | 'Week 1'
  | 'Month 1'
  | 'Completed';

export type EmploymentType = 'Full-time' | 'Part-time' | 'Contract' | 'Intern';
export type LocationMode = 'Onsite' | 'Hybrid' | 'Remote';
export type HiringRequestStatus =
  | 'Pending'
  | 'Approved'
  | 'Changes Requested'
  | 'Declined';

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  department: string;
  jobTitle: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamMemberProfile {
  uid: string;
  displayName: string;
  jobTitle: string;
  department: string;
  role: UserRole;
  avatarUrl: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HrTask {
  id: string;
  title: string;
  description: string;
  cadence: TaskCadence;
  category: TaskCategory;
  priority: PriorityLevel;
  status: TaskStatus;
  dueDate: string;
  reminderLeadDays: number;
  reminderDismissed: boolean;
  assigneeUid: string;
  assigneeName: string;
  createdByUid: string;
  createdByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CandidateRecord {
  id: string;
  candidateName: string;
  roleTitle: string;
  department: string;
  stage: PipelineStage;
  priority: PriorityLevel;
  source: string;
  targetDate: string;
  notes: string;
  recruiterUid: string;
  recruiterName: string;
  requisitionId: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OnboardingChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface OnboardingPlan {
  id: string;
  employeeName: string;
  roleTitle: string;
  department: string;
  startDate: string;
  phase: OnboardingPhase;
  ownerUid: string;
  ownerName: string;
  buddyName: string;
  checklist: OnboardingChecklistItem[];
  completedCount: number;
  totalCount: number;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HiringRequest {
  id: string;
  roleTitle: string;
  department: string;
  employmentType: EmploymentType;
  headcount: number;
  priority: PriorityLevel;
  targetStartDate: string;
  locationMode: LocationMode;
  budgetRange: string;
  justification: string;
  status: HiringRequestStatus;
  reviewNotes: string;
  requesterUid: string;
  requesterName: string;
  reviewedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ChatChannelType = 'team' | 'dm';

export interface ChatChannel {
  channelId: string;
  type: ChatChannelType;
  title: string;
  description: string;
  participantUids: string[];
  lastMessagePreview: string;
  lastSenderName: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  text: string;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  senderAvatarUrl: string;
  createdAt?: unknown;
}

export const FIELD_LIMITS = {
  ID_MAX: 128,
  NAME_MAX: 120,
  TITLE_MAX: 160,
  ROLE_TITLE_MAX: 140,
  DEPT_MAX: 80,
  JOB_TITLE_MAX: 100,
  DESCRIPTION_MAX: 1000,
  NOTES_MAX: 1000,
  JUSTIFICATION_MAX: 1500,
  REVIEW_NOTES_MAX: 800,
  SOURCE_MAX: 80,
  BUDGET_MAX: 100,
  AVATAR_MAX: 16000,
  CHECKLIST_MAX: 12,
  CHECKLIST_LABEL_MAX: 160,
  CHAT_TEXT_MAX: 2000,
  CHAT_PREVIEW_MAX: 200,
  CHAT_DESC_MAX: 240,
} as const;

export const BOOTSTRAP_MANAGER_EMAIL = 'chro@studymedic.com';

export const GENERATED_ASSETS = {
  heroWorkspace: '/src/assets/images/hr_hero_workspace_1797319044537.jpg',
  avatarManager: '/src/assets/images/hr_avatar_manager_1797319044599.jpg',
  avatarRecruiter: '/src/assets/images/hr_avatar_recruiter_1797319044696.jpg',
  avatarOnboarding: '/src/assets/images/hr_avatar_onboarding_1797319044374.jpg',
  onboardingVisual: '/src/assets/images/hr_onboarding_visual_1797319046389.jpg',
} as const;
