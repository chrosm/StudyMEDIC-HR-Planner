# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity & Privilege Integrity**: Users cannot self-assign `manager` role on `/users/{uid}` or `/directory/{uid}` unless they hold verified admin status (`chro@studymedic.com` with `email_verified == true` or an existing `/admins/{uid}` document).
2. **PII Isolation**: `/users/{uid}` holds email addresses and may only be read by the account owner (`request.auth.uid == uid`) or a verified HR Manager.
3. **Immutable Ownership & Timestamps**: `createdByUid` / `requesterUid` / `createdAt` cannot be modified after creation, and `createdAt`/`updatedAt` must equal `request.time`.
4. **Tiered Action Updates & Terminal Locking**:
   - Assignees on `/hr_tasks/{taskId}` may only update `['status', 'reminderDismissed', 'updatedAt']` unless they are the creator or an HR Manager.
   - Requesters on `/hiring_requests/{requestId}` cannot approve or decline their own request (`status` must remain `'Pending'` unless updated by an HR Manager); once `'Approved'` or `'Declined'`, non-managers cannot mutate the request.
   - Completed onboarding plans (`phase == 'Completed'`) are locked against non-manager edits.
5. **Path & Array Guards**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string has explicit `.size()` bounds, and onboarding `checklist` is bounded to `<= 12` items.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Privilege Escalation (`users`)**: Non-admin user tries to create `/users/{uid}` with `role: "manager"`.
2. **Admin Grant Forgery (`admins`)**: Non-admin user tries to write `/admins/{uid}` to make themselves an HR Manager.
3. **PII Cross-Read (`users`)**: Non-manager user tries to `get` or `list` another user's `/users/{otherUid}` document.
4. **Email Spoofing**: Request with `email: "chro@studymedic.com"` where `email_verified: false` attempts manager write.
5. **Shadow Field Injection (`hr_tasks`)**: Authenticated user creates an HR task with an extra undeclared field `isApproved: true`.
6. **Identity Spoofing (`hr_tasks`)**: User A creates a task with `createdByUid: "userB"`.
7. **Timestamp Forgery (`hr_tasks`)**: User creates or updates a task with a backdated `createdAt` / `updatedAt` != `request.time`.
8. **ID Poisoning (`candidates`)**: User writes `/candidates/bad$id` or a 200-char document ID.
9. **Value Poisoning (`hr_tasks`)**: Assignee updates task `status` with a 500-char junk string or modifies `priority` / `assigneeUid`.
10. **Self-Approval (`hiring_requests`)**: Requester creates or updates their own `/hiring_requests/{id}` setting `status: "Approved"`.
11. **Terminal State Mutation (`hiring_requests`)**: Requester edits a hiring request after `existing().status == "Approved"`.
12. **Unbounded Array / List Scraping (`onboarding_plans` & `hr_tasks`)**: User creates an onboarding plan with 25 checklist items (`> 12`), or runs an unscoped `list` query on `/hr_tasks` without `assigneeUid`/`createdByUid` filter as a non-manager.
