import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAP_MANAGER_EMAIL,
  CandidateRecord,
  FIELD_LIMITS,
  GENERATED_ASSETS,
  HiringRequest,
  HiringRequestStatus,
  HrTask,
  OnboardingChecklistItem,
  OnboardingPhase,
  OnboardingPlan,
  PipelineStage,
  PriorityLevel,
  TaskStatus,
  TeamMemberProfile,
  UserAccount,
  UserRole,
} from '../types/hr';
import { addDaysIso, getLocalTodayIso } from '../utils/reminders';

function clampStr(val: string, max: number, fallback = ''): string {
  const trimmed = (val ?? '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, max);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, FIELD_LIMITS.ID_MAX);
  return cleaned || `id_${Date.now()}`;
}

function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

export async function ensureUserProvisioned(firebaseUser: User): Promise<UserAccount> {
  const uid = sanitizeId(firebaseUser.uid);
  const userRef = doc(db, 'users', uid);
  const directoryRef = doc(db, 'directory', uid);
  const adminRef = doc(db, 'admins', uid);

  const isBootstrap =
    Boolean(firebaseUser.emailVerified) &&
    firebaseUser.email?.toLowerCase() === BOOTSTRAP_MANAGER_EMAIL.toLowerCase();

  let existingUser: UserAccount | null = null;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      existingUser = snap.data() as UserAccount;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  let hasAdminDoc = false;
  try {
    const adminSnap = await getDoc(adminRef);
    hasAdminDoc = adminSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${uid}`);
  }

  const resolvedRole: UserRole = isBootstrap || hasAdminDoc
    ? 'manager'
    : existingUser?.role ?? 'member';

  const displayName = clampStr(
    firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'HR Team Member',
    FIELD_LIMITS.NAME_MAX,
    'HR Team Member'
  );
  const email = clampStr(firebaseUser.email || '', 200, 'user@company.com');
  const department = clampStr(existingUser?.department || 'People & HR', FIELD_LIMITS.DEPT_MAX, 'People & HR');
  const jobTitle = clampStr(
    existingUser?.jobTitle || (resolvedRole === 'manager' ? 'HR Director' : 'HR Specialist'),
    FIELD_LIMITS.JOB_TITLE_MAX,
    'HR Specialist'
  );

  if (!existingUser) {
    const batch = writeBatch(db);
    batch.set(userRef, {
      uid,
      email,
      displayName,
      role: resolvedRole,
      department,
      jobTitle,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(directoryRef, {
      uid,
      displayName,
      jobTitle,
      department,
      role: resolvedRole,
      avatarUrl: resolvedRole === 'manager' ? GENERATED_ASSETS.avatarManager : GENERATED_ASSETS.avatarOnboarding,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (isBootstrap && !hasAdminDoc) {
      batch.set(adminRef, {
        uid,
        grantedByUid: uid,
        createdAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
    return { uid, email, displayName, role: resolvedRole, department, jobTitle };
  }

  // Sync admin marker or bootstrap role if needed
  if (isBootstrap && !hasAdminDoc) {
    try {
      await setDoc(adminRef, {
        uid,
        grantedByUid: uid,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `admins/${uid}`);
    }
  }

  if (existingUser.role !== resolvedRole) {
    try {
      await updateDoc(userRef, { role: resolvedRole, updatedAt: serverTimestamp() });
      await updateDoc(directoryRef, { role: resolvedRole, updatedAt: serverTimestamp() });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  }

  return {
    ...existingUser,
    role: resolvedRole,
  };
}

export async function checkWorkspaceSeeded(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'workspace_meta', 'seed_v1'));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'workspace_meta/seed_v1');
  }
}

export async function seedInitialWorkspace(currentUser: UserAccount): Promise<void> {
  const alreadySeeded = await checkWorkspaceSeeded();
  if (alreadySeeded) return;

  const today = getLocalTodayIso();
  const batch = writeBatch(db);

  // 2 colleague roster entries + 3 HR tasks + 2 candidates + 1 onboarding + 1 hiring request + 1 sentinel = 10 docs max
  const liamUid = 'team_liam_davies';
  const mayaUid = 'team_maya_patel';

  batch.set(doc(db, 'directory', liamUid), {
    uid: liamUid,
    displayName: 'Liam Davies',
    jobTitle: 'Talent Acquisition Lead',
    department: 'Talent & Recruiting',
    role: 'member',
    avatarUrl: GENERATED_ASSETS.avatarRecruiter,
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'directory', mayaUid), {
    uid: mayaUid,
    displayName: 'Maya Patel',
    jobTitle: 'People Operations Coordinator',
    department: 'People Operations',
    role: 'member',
    avatarUrl: GENERATED_ASSETS.avatarOnboarding,
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'hr_tasks', generateDocId('task')), {
    title: 'Complete morning candidate screening queue & interview confirmations',
    description: 'Review overnight engineering & product applications and send calendar invites for Stage 2 panels.',
    cadence: 'daily',
    category: 'Recruitment',
    priority: 'urgent',
    status: 'in_progress',
    dueDate: today,
    reminderLeadDays: 1,
    reminderDismissed: false,
    assigneeUid: liamUid,
    assigneeName: 'Liam Davies',
    createdByUid: currentUser.uid,
    createdByName: currentUser.displayName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'hr_tasks', generateDocId('task')), {
    title: 'Verify Q4 payroll cut-off & benefits enrollment audit',
    description: 'Cross-check new hire tax forms, direct deposit records, and benefits elections prior to Friday run.',
    cadence: 'weekly',
    category: 'Payroll',
    priority: 'high',
    status: 'todo',
    dueDate: addDaysIso(today, -1),
    reminderLeadDays: 2,
    reminderDismissed: false,
    assigneeUid: currentUser.uid,
    assigneeName: currentUser.displayName,
    createdByUid: currentUser.uid,
    createdByName: currentUser.displayName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'hr_tasks', generateDocId('task')), {
    title: 'Monthly compliance & handbook policy acknowledgment review',
    description: 'Track completion of annual workplace safety and security training across all departments.',
    cadence: 'monthly',
    category: 'Compliance',
    priority: 'medium',
    status: 'todo',
    dueDate: addDaysIso(today, 2),
    reminderLeadDays: 3,
    reminderDismissed: false,
    assigneeUid: mayaUid,
    assigneeName: 'Maya Patel',
    createdByUid: currentUser.uid,
    createdByName: currentUser.displayName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'candidates', generateDocId('cand')), {
    candidateName: 'Elena Rostova',
    roleTitle: 'Senior Full-Stack Engineer',
    department: 'Engineering',
    stage: 'Interview',
    priority: 'high',
    source: 'Referral',
    targetDate: addDaysIso(today, 5),
    notes: 'Strong system architecture round. Final executive culture interview scheduled.',
    recruiterUid: liamUid,
    recruiterName: 'Liam Davies',
    requisitionId: '',
    createdByUid: currentUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'candidates', generateDocId('cand')), {
    candidateName: 'Marcus Vance',
    roleTitle: 'Product Design Lead',
    department: 'Design',
    stage: 'Offer',
    priority: 'urgent',
    source: 'LinkedIn',
    targetDate: addDaysIso(today, 2),
    notes: 'Compensation package approved; verbal offer accepted, awaiting signed agreement.',
    recruiterUid: currentUser.uid,
    recruiterName: currentUser.displayName,
    requisitionId: '',
    createdByUid: currentUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'onboarding_plans', generateDocId('onb')), {
    employeeName: 'Jordan Chen',
    roleTitle: 'Clinical Operations Manager',
    department: 'Operations',
    startDate: addDaysIso(today, 3),
    phase: 'Pre-boarding',
    ownerUid: mayaUid,
    ownerName: 'Maya Patel',
    buddyName: 'Liam Davies',
    checklist: [
      { id: 'chk_1', label: 'Signed employment contract & NDA', done: true },
      { id: 'chk_2', label: 'Provision laptop, SSO & email workspace', done: true },
      { id: 'chk_3', label: 'Schedule Day-1 orientation & welcome lunch', done: false },
      { id: 'chk_4', label: 'Assign 30-day role expectations & buddy check-in', done: false },
    ],
    completedCount: 2,
    totalCount: 4,
    createdByUid: currentUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'hiring_requests', generateDocId('req')), {
    roleTitle: 'People Analytics Specialist',
    department: 'People & HR',
    employmentType: 'Full-time',
    headcount: 1,
    priority: 'high',
    targetStartDate: addDaysIso(today, 30),
    locationMode: 'Hybrid',
    budgetRange: '$95,000 - $115,000',
    justification: 'Needed to automate retention reporting, hiring velocity dashboards, and quarterly headcount planning.',
    status: 'Pending',
    reviewNotes: '',
    requesterUid: currentUser.uid,
    requesterName: currentUser.displayName,
    reviewedByUid: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'workspace_meta', 'seed_v1'), {
    seededByUid: currentUser.uid,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workspace_meta/seed_v1');
  }
}

// --- Tasks ---
export async function createHrTask(
  input: Omit<HrTask, 'id' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const id = generateDocId('task');
  const payload = {
    title: clampStr(input.title, FIELD_LIMITS.TITLE_MAX, 'Untitled HR Task'),
    description: clampStr(input.description, FIELD_LIMITS.DESCRIPTION_MAX, ''),
    cadence: input.cadence,
    category: input.category,
    priority: input.priority,
    status: input.status,
    dueDate: input.dueDate,
    reminderLeadDays: Math.min(30, Math.max(0, Math.round(input.reminderLeadDays))),
    reminderDismissed: Boolean(input.reminderDismissed),
    assigneeUid: sanitizeId(input.assigneeUid),
    assigneeName: clampStr(input.assigneeName, FIELD_LIMITS.NAME_MAX, 'Assignee'),
    createdByUid: sanitizeId(input.createdByUid),
    createdByName: clampStr(input.createdByName, FIELD_LIMITS.NAME_MAX, 'Creator'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'hr_tasks', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `hr_tasks/${id}`);
  }
}

export async function updateHrTask(
  taskId: string,
  updates: Partial<
    Pick<
      HrTask,
      | 'title'
      | 'description'
      | 'cadence'
      | 'category'
      | 'priority'
      | 'status'
      | 'dueDate'
      | 'reminderLeadDays'
      | 'reminderDismissed'
      | 'assigneeUid'
      | 'assigneeName'
    >
  >
): Promise<void> {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.title !== undefined) clean.title = clampStr(updates.title, FIELD_LIMITS.TITLE_MAX, 'Untitled HR Task');
  if (updates.description !== undefined) clean.description = clampStr(updates.description, FIELD_LIMITS.DESCRIPTION_MAX, '');
  if (updates.cadence !== undefined) clean.cadence = updates.cadence;
  if (updates.category !== undefined) clean.category = updates.category;
  if (updates.priority !== undefined) clean.priority = updates.priority;
  if (updates.status !== undefined) clean.status = updates.status;
  if (updates.dueDate !== undefined) clean.dueDate = updates.dueDate;
  if (updates.reminderLeadDays !== undefined) {
    clean.reminderLeadDays = Math.min(30, Math.max(0, Math.round(updates.reminderLeadDays)));
  }
  if (updates.reminderDismissed !== undefined) clean.reminderDismissed = Boolean(updates.reminderDismissed);
  if (updates.assigneeUid !== undefined) clean.assigneeUid = sanitizeId(updates.assigneeUid);
  if (updates.assigneeName !== undefined) clean.assigneeName = clampStr(updates.assigneeName, FIELD_LIMITS.NAME_MAX, 'Assignee');

  try {
    await updateDoc(doc(db, 'hr_tasks', taskId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `hr_tasks/${taskId}`);
  }
}

export async function updateTaskStatusOnly(
  taskId: string,
  status: TaskStatus,
  reminderDismissed?: boolean
): Promise<void> {
  const payload: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (reminderDismissed !== undefined) {
    payload.reminderDismissed = reminderDismissed;
  }
  try {
    await updateDoc(doc(db, 'hr_tasks', taskId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `hr_tasks/${taskId}`);
  }
}

export async function deleteHrTask(taskId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'hr_tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `hr_tasks/${taskId}`);
  }
}

// --- Candidates ---
export async function createCandidate(
  input: Omit<CandidateRecord, 'id' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const id = generateDocId('cand');
  const payload = {
    candidateName: clampStr(input.candidateName, FIELD_LIMITS.NAME_MAX, 'Candidate'),
    roleTitle: clampStr(input.roleTitle, FIELD_LIMITS.ROLE_TITLE_MAX, 'Open Role'),
    department: clampStr(input.department, FIELD_LIMITS.DEPT_MAX, 'General'),
    stage: input.stage,
    priority: input.priority,
    source: clampStr(input.source, FIELD_LIMITS.SOURCE_MAX, 'Direct'),
    targetDate: input.targetDate,
    notes: clampStr(input.notes, FIELD_LIMITS.NOTES_MAX, ''),
    recruiterUid: sanitizeId(input.recruiterUid),
    recruiterName: clampStr(input.recruiterName, FIELD_LIMITS.NAME_MAX, 'Recruiter'),
    requisitionId: clampStr(input.requisitionId, FIELD_LIMITS.ID_MAX, ''),
    createdByUid: sanitizeId(input.createdByUid),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'candidates', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `candidates/${id}`);
  }
}

export async function updateCandidate(
  candidateId: string,
  updates: Partial<{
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
  }>
): Promise<void> {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.candidateName !== undefined) clean.candidateName = clampStr(updates.candidateName, FIELD_LIMITS.NAME_MAX, 'Candidate');
  if (updates.roleTitle !== undefined) clean.roleTitle = clampStr(updates.roleTitle, FIELD_LIMITS.ROLE_TITLE_MAX, 'Open Role');
  if (updates.department !== undefined) clean.department = clampStr(updates.department, FIELD_LIMITS.DEPT_MAX, 'General');
  if (updates.stage !== undefined) clean.stage = updates.stage;
  if (updates.priority !== undefined) clean.priority = updates.priority;
  if (updates.source !== undefined) clean.source = clampStr(updates.source, FIELD_LIMITS.SOURCE_MAX, '');
  if (updates.targetDate !== undefined) clean.targetDate = updates.targetDate;
  if (updates.notes !== undefined) clean.notes = clampStr(updates.notes, FIELD_LIMITS.NOTES_MAX, '');
  if (updates.recruiterUid !== undefined) clean.recruiterUid = sanitizeId(updates.recruiterUid);
  if (updates.recruiterName !== undefined) clean.recruiterName = clampStr(updates.recruiterName, FIELD_LIMITS.NAME_MAX, 'Recruiter');

  try {
    await updateDoc(doc(db, 'candidates', candidateId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `candidates/${candidateId}`);
  }
}

export async function deleteCandidate(candidateId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'candidates', candidateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `candidates/${candidateId}`);
  }
}

// --- Onboarding Plans ---
function sanitizeChecklist(items: OnboardingChecklistItem[]): OnboardingChecklistItem[] {
  return items.slice(0, FIELD_LIMITS.CHECKLIST_MAX).map((item, idx) => ({
    id: sanitizeId(item.id || `step_${idx + 1}`).slice(0, 64),
    label: clampStr(item.label, FIELD_LIMITS.CHECKLIST_LABEL_MAX, `Step ${idx + 1}`),
    done: Boolean(item.done),
  }));
}

export async function createOnboardingPlan(
  input: Omit<OnboardingPlan, 'id' | 'completedCount' | 'totalCount' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const id = generateDocId('onb');
  const checklist = sanitizeChecklist(input.checklist);
  const completedCount = checklist.filter((c) => c.done).length;
  const totalCount = checklist.length;

  const payload = {
    employeeName: clampStr(input.employeeName, FIELD_LIMITS.NAME_MAX, 'New Hire'),
    roleTitle: clampStr(input.roleTitle, FIELD_LIMITS.ROLE_TITLE_MAX, 'Role'),
    department: clampStr(input.department, FIELD_LIMITS.DEPT_MAX, 'Operations'),
    startDate: input.startDate,
    phase: input.phase,
    ownerUid: sanitizeId(input.ownerUid),
    ownerName: clampStr(input.ownerName, FIELD_LIMITS.NAME_MAX, 'Coordinator'),
    buddyName: clampStr(input.buddyName, FIELD_LIMITS.NAME_MAX, ''),
    checklist,
    completedCount,
    totalCount,
    createdByUid: sanitizeId(input.createdByUid),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'onboarding_plans', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `onboarding_plans/${id}`);
  }
}

export async function updateOnboardingPlan(
  planId: string,
  updates: Partial<{
    phase: OnboardingPhase;
    buddyName: string;
    checklist: OnboardingChecklistItem[];
    ownerUid: string;
    ownerName: string;
  }>
): Promise<void> {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.phase !== undefined) clean.phase = updates.phase;
  if (updates.buddyName !== undefined) clean.buddyName = clampStr(updates.buddyName, FIELD_LIMITS.NAME_MAX, '');
  if (updates.ownerUid !== undefined) clean.ownerUid = sanitizeId(updates.ownerUid);
  if (updates.ownerName !== undefined) clean.ownerName = clampStr(updates.ownerName, FIELD_LIMITS.NAME_MAX, 'Coordinator');
  if (updates.checklist !== undefined) {
    const checklist = sanitizeChecklist(updates.checklist);
    clean.checklist = checklist;
    clean.completedCount = checklist.filter((c) => c.done).length;
    clean.totalCount = checklist.length;
  }

  try {
    await updateDoc(doc(db, 'onboarding_plans', planId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `onboarding_plans/${planId}`);
  }
}

export async function deleteOnboardingPlan(planId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'onboarding_plans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `onboarding_plans/${planId}`);
  }
}

// --- Hiring Requests ---
export async function createHiringRequest(
  input: Omit<HiringRequest, 'id' | 'status' | 'reviewNotes' | 'reviewedByUid' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const id = generateDocId('req');
  const payload = {
    roleTitle: clampStr(input.roleTitle, FIELD_LIMITS.ROLE_TITLE_MAX, 'New Position'),
    department: clampStr(input.department, FIELD_LIMITS.DEPT_MAX, 'General'),
    employmentType: input.employmentType,
    headcount: Math.min(20, Math.max(1, Math.round(input.headcount || 1))),
    priority: input.priority,
    targetStartDate: input.targetStartDate,
    locationMode: input.locationMode,
    budgetRange: clampStr(input.budgetRange, FIELD_LIMITS.BUDGET_MAX, ''),
    justification: clampStr(input.justification, FIELD_LIMITS.JUSTIFICATION_MAX, 'Team expansion request'),
    status: 'Pending' as HiringRequestStatus,
    reviewNotes: '',
    requesterUid: sanitizeId(input.requesterUid),
    requesterName: clampStr(input.requesterName, FIELD_LIMITS.NAME_MAX, 'Requester'),
    reviewedByUid: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'hiring_requests', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `hiring_requests/${id}`);
  }
}

export async function reviewHiringRequest(
  requestId: string,
  status: HiringRequestStatus,
  reviewNotes: string,
  reviewerUid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'hiring_requests', requestId), {
      status,
      reviewNotes: clampStr(reviewNotes, FIELD_LIMITS.REVIEW_NOTES_MAX, ''),
      reviewedByUid: sanitizeId(reviewerUid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `hiring_requests/${requestId}`);
  }
}

export async function deleteHiringRequest(requestId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'hiring_requests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `hiring_requests/${requestId}`);
  }
}

// --- Team & Role-Based Access ---
export async function addRosterMember(
  input: Omit<TeamMemberProfile, 'uid' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const uid = generateDocId('team');
  const payload = {
    uid,
    displayName: clampStr(input.displayName, FIELD_LIMITS.NAME_MAX, 'Team Member'),
    jobTitle: clampStr(input.jobTitle, FIELD_LIMITS.JOB_TITLE_MAX, 'HR Specialist'),
    department: clampStr(input.department, FIELD_LIMITS.DEPT_MAX, 'People & HR'),
    role: input.role,
    avatarUrl: clampStr(input.avatarUrl, FIELD_LIMITS.AVATAR_MAX, GENERATED_ASSETS.avatarRecruiter),
    active: Boolean(input.active),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'directory', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `directory/${uid}`);
  }
}

export async function updateMemberRole(
  targetUid: string,
  newRole: UserRole,
  grantedByUid: string,
  hasUserDoc: boolean
): Promise<void> {
  const uid = sanitizeId(targetUid);
  const batch = writeBatch(db);

  batch.update(doc(db, 'directory', uid), {
    role: newRole,
    updatedAt: serverTimestamp(),
  });

  if (hasUserDoc) {
    batch.update(doc(db, 'users', uid), {
      role: newRole,
      updatedAt: serverTimestamp(),
    });
  }

  if (newRole === 'manager') {
    batch.set(doc(db, 'admins', uid), {
      uid,
      grantedByUid: sanitizeId(grantedByUid),
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `directory/${uid}`);
  }

  if (newRole !== 'manager') {
    try {
      await deleteDoc(doc(db, 'admins', uid));
    } catch {
      // Ignore if no admin doc existed
    }
  }
}

export async function toggleMemberActive(targetUid: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'directory', targetUid), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `directory/${targetUid}`);
  }
}

export async function updateOwnProfile(
  uid: string,
  updates: {
    displayName: string;
    jobTitle: string;
    department: string;
    avatarUrl: string;
  }
): Promise<{
  displayName: string;
  jobTitle: string;
  department: string;
  avatarUrl: string;
}> {
  const cleanUid = sanitizeId(uid);
  const displayName = clampStr(updates.displayName, FIELD_LIMITS.NAME_MAX, 'HR Team Member');
  const jobTitle = clampStr(updates.jobTitle, FIELD_LIMITS.JOB_TITLE_MAX, 'HR Specialist');
  const department = clampStr(updates.department, FIELD_LIMITS.DEPT_MAX, 'People & HR');
  const avatarUrl = clampStr(
    updates.avatarUrl,
    FIELD_LIMITS.AVATAR_MAX,
    GENERATED_ASSETS.avatarOnboarding
  );

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', cleanUid), {
    displayName,
    jobTitle,
    department,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'directory', cleanUid), {
    displayName,
    jobTitle,
    department,
    avatarUrl,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `directory/${cleanUid}`);
  }

  return { displayName, jobTitle, department, avatarUrl };
}

// --- Team Chat Channels & Messages ---
export async function ensureDefaultChatChannels(currentUser: UserAccount): Promise<void> {
  const defaultRef = doc(db, 'chat_channels', 'hr_team');
  try {
    const existing = await getDoc(defaultRef);
    if (existing.exists()) return;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'chat_channels/hr_team');
  }

  const defaults = [
    {
      channelId: 'hr_team',
      title: 'HR Team Lounge',
      description: 'Daily HR coordination, standups, and general announcements.',
    },
    {
      channelId: 'recruitment_sync',
      title: 'Recruitment Sync',
      description: 'Candidate feedback, interview scheduling, and hiring updates.',
    },
    {
      channelId: 'onboarding_ops',
      title: 'Onboarding Desk',
      description: 'New hire readiness, Day-1 logistics, and IT handoffs.',
    },
  ];

  const batch = writeBatch(db);
  for (const ch of defaults) {
    batch.set(doc(db, 'chat_channels', ch.channelId), {
      channelId: ch.channelId,
      type: 'team',
      title: ch.title,
      description: ch.description,
      participantUids: [],
      lastMessagePreview: '',
      lastSenderName: '',
      createdByUid: sanitizeId(currentUser.uid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'chat_channels/hr_team');
  }
}

export function buildDmChannelId(uidA: string, uidB: string): string {
  const sorted = [sanitizeId(uidA), sanitizeId(uidB)].sort();
  return sanitizeId(`dm_${sorted[0]}__${sorted[1]}`);
}

export async function openOrCreateDmChannel(
  currentUser: UserAccount,
  peer: TeamMemberProfile
): Promise<string> {
  const channelId = buildDmChannelId(currentUser.uid, peer.uid);
  const channelRef = doc(db, 'chat_channels', channelId);

  try {
    const snap = await getDoc(channelRef);
    if (snap.exists()) return channelId;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `chat_channels/${channelId}`);
  }

  const participants = Array.from(new Set([sanitizeId(currentUser.uid), sanitizeId(peer.uid)])).slice(0, 2);

  try {
    await setDoc(channelRef, {
      channelId,
      type: 'dm',
      title: clampStr(`${currentUser.displayName} & ${peer.displayName}`, FIELD_LIMITS.NAME_MAX, 'Direct Message'),
      description: clampStr(`Direct message with ${peer.displayName}`, FIELD_LIMITS.CHAT_DESC_MAX, 'Direct Message'),
      participantUids: participants,
      lastMessagePreview: '',
      lastSenderName: '',
      createdByUid: sanitizeId(currentUser.uid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chat_channels/${channelId}`);
  }

  return channelId;
}

export async function sendChatMessage(
  channelId: string,
  text: string,
  currentUser: UserAccount,
  avatarUrl: string
): Promise<void> {
  const cleanChannelId = sanitizeId(channelId);
  const cleanText = clampStr(text, FIELD_LIMITS.CHAT_TEXT_MAX, '');
  if (!cleanText) return;

  const messageId = generateDocId('msg');
  const messageRef = doc(db, 'chat_channels', cleanChannelId, 'messages', messageId);
  const channelRef = doc(db, 'chat_channels', cleanChannelId);

  const batch = writeBatch(db);
  batch.set(messageRef, {
    channelId: cleanChannelId,
    text: cleanText,
    senderUid: sanitizeId(currentUser.uid),
    senderName: clampStr(currentUser.displayName, FIELD_LIMITS.NAME_MAX, 'Team Member'),
    senderRole: currentUser.role,
    senderAvatarUrl: clampStr(avatarUrl, FIELD_LIMITS.AVATAR_MAX, GENERATED_ASSETS.avatarOnboarding),
    createdAt: serverTimestamp(),
  });
  batch.update(channelRef, {
    lastMessagePreview: clampStr(cleanText, FIELD_LIMITS.CHAT_PREVIEW_MAX, ''),
    lastSenderName: clampStr(currentUser.displayName, FIELD_LIMITS.NAME_MAX, 'Team Member'),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chat_channels/${cleanChannelId}/messages/${messageId}`);
  }
}

export async function deleteChatMessage(channelId: string, messageId: string): Promise<void> {
  const cleanChannelId = sanitizeId(channelId);
  const cleanMsgId = sanitizeId(messageId);
  try {
    await deleteDoc(doc(db, 'chat_channels', cleanChannelId, 'messages', cleanMsgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chat_channels/${cleanChannelId}/messages/${cleanMsgId}`);
  }
}

