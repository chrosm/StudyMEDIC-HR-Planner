/**
 * Security Rules Verification Specification (Dirty Dozen Test Matrix)
 * Run against Firebase Rules Emulator when @firebase/rules-unit-testing is available.
 */

export interface SecurityTestCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: 'anonymous' | 'member' | 'unverified_admin' | 'manager';
  payloadSummary: string;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    collection: 'users',
    operation: 'create',
    actor: 'member',
    payloadSummary: 'Self-assign role="manager" during user registration',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    collection: 'admins',
    operation: 'create',
    actor: 'member',
    payloadSummary: 'Non-admin writes own UID to /admins/{uid}',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    collection: 'users',
    operation: 'get',
    actor: 'member',
    payloadSummary: 'Non-manager reads another user PII document /users/{otherUid}',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    collection: 'hiring_requests',
    operation: 'update',
    actor: 'unverified_admin',
    payloadSummary: 'Admin email with email_verified=false tries to approve request',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    collection: 'hr_tasks',
    operation: 'create',
    actor: 'member',
    payloadSummary: 'Shadow field ghostKey=true added to hr_tasks create payload',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    collection: 'hr_tasks',
    operation: 'create',
    actor: 'member',
    payloadSummary: 'Identity spoofing: createdByUid != request.auth.uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    collection: 'hr_tasks',
    operation: 'create',
    actor: 'member',
    payloadSummary: 'Client-supplied createdAt != request.time',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    collection: 'candidates',
    operation: 'create',
    actor: 'member',
    payloadSummary: 'Invalid document ID containing "$" or length > 128',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    collection: 'hr_tasks',
    operation: 'update',
    actor: 'member',
    payloadSummary: 'Assignee attempts to mutate priority or set invalid status string',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    collection: 'hiring_requests',
    operation: 'create',
    actor: 'member',
    payloadSummary: 'Requester submits hiring request with status="Approved"',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    collection: 'hiring_requests',
    operation: 'update',
    actor: 'member',
    payloadSummary: 'Requester edits request after status reached terminal "Approved"',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    collection: 'onboarding_plans',
    operation: 'create',
    actor: 'member',
    payloadSummary: 'Onboarding checklist array exceeds 12-item maximum bound',
    expected: 'PERMISSION_DENIED',
  },
];
