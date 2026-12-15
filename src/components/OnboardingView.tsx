import React, { useState } from 'react';
import { Check, Plus, Trash2, UserCheck, X } from 'lucide-react';
import {
  GENERATED_ASSETS,
  OnboardingChecklistItem,
  OnboardingPhase,
  OnboardingPlan,
  TeamMemberProfile,
  UserAccount,
} from '../types/hr';
import {
  createOnboardingPlan,
  deleteOnboardingPlan,
  updateOnboardingPlan,
} from '../services/hrService';
import { addDaysIso, formatShortDate, getLocalTodayIso } from '../utils/reminders';

interface OnboardingViewProps {
  currentUser: UserAccount;
  plans: OnboardingPlan[];
  directory: TeamMemberProfile[];
  prefillNewHire?: { employeeName: string; roleTitle: string; department: string } | null;
  onClearPrefill: () => void;
}

const PHASES: OnboardingPhase[] = [
  'Pre-boarding',
  'Day 1',
  'Week 1',
  'Month 1',
  'Completed',
];

const DEFAULT_CHECKLIST: OnboardingChecklistItem[] = [
  { id: 'chk_1', label: 'Signed offer contract, NDA & tax documentation', done: false },
  { id: 'chk_2', label: 'Laptop, badge, SSO & workspace tools provisioned', done: false },
  { id: 'chk_3', label: 'Day-1 HR orientation & policy acknowledgment', done: false },
  { id: 'chk_4', label: '30-day role expectations & peer buddy check-in', done: false },
];

export function OnboardingView({
  currentUser,
  plans,
  directory,
  prefillNewHire,
  onClearPrefill,
}: OnboardingViewProps) {
  const [phaseFilter, setPhaseFilter] = useState<'all' | OnboardingPhase>('all');
  const [modalOpen, setModalOpen] = useState(Boolean(prefillNewHire));
  const [imgFailed, setImgFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create form state
  const [employeeName, setEmployeeName] = useState(prefillNewHire?.employeeName || '');
  const [roleTitle, setRoleTitle] = useState(prefillNewHire?.roleTitle || '');
  const [department, setDepartment] = useState(prefillNewHire?.department || 'Operations');
  const [startDate, setStartDate] = useState(addDaysIso(getLocalTodayIso(), 7));
  const [buddyName, setBuddyName] = useState('');
  const [ownerUid, setOwnerUid] = useState(directory[0]?.uid || currentUser.uid);

  const openModal = () => {
    setEmployeeName(prefillNewHire?.employeeName || '');
    setRoleTitle(prefillNewHire?.roleTitle || '');
    setDepartment(prefillNewHire?.department || 'Operations');
    setStartDate(addDaysIso(getLocalTodayIso(), 7));
    setBuddyName('');
    setOwnerUid(directory[0]?.uid || currentUser.uid);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    onClearPrefill();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeName.trim() || !roleTitle.trim()) return;
    setSaving(true);
    const chosenOwner =
      directory.find((m) => m.uid === ownerUid) || {
        uid: currentUser.uid,
        displayName: currentUser.displayName,
      };

    try {
      await createOnboardingPlan({
        employeeName,
        roleTitle,
        department,
        startDate,
        phase: 'Pre-boarding',
        ownerUid: chosenOwner.uid,
        ownerName: chosenOwner.displayName,
        buddyName,
        checklist: DEFAULT_CHECKLIST.map((item) => ({ ...item })),
        createdByUid: currentUser.uid,
      });
      closeModal();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleItem = async (plan: OnboardingPlan, itemId: string) => {
    if (plan.phase === 'Completed' && currentUser.role !== 'manager') return;
    const updated = plan.checklist.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item
    );
    const allDone = updated.length > 0 && updated.every((i) => i.done);
    await updateOnboardingPlan(plan.id, {
      checklist: updated,
      ...(allDone ? { phase: 'Completed' } : {}),
    });
  };

  const handlePhaseChange = async (plan: OnboardingPlan, phase: OnboardingPhase) => {
    await updateOnboardingPlan(plan.id, { phase });
  };

  const filteredPlans = plans.filter((p) =>
    phaseFilter === 'all' ? true : p.phase === phaseFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Employee Onboarding
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Coordinate pre-boarding logistics, Day-1 orientation, IT setup, and 30-day check-ins.
          </p>
        </div>

        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Onboarding Plan</span>
        </button>
      </div>

      {/* Phase Filter Bar */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-fit max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setPhaseFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            phaseFilter === 'all'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All ({plans.length})
        </button>
        {PHASES.map((ph) => (
          <button
            key={ph}
            type="button"
            onClick={() => setPhaseFilter(ph)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              phaseFilter === ph
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {ph} ({plans.filter((p) => p.phase === ph).length})
          </button>
        ))}
      </div>

      {filteredPlans.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-5">
            {!imgFailed ? (
              <img
                src={GENERATED_ASSETS.onboardingVisual}
                alt="Employee welcome kit illustration"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-56 object-cover rounded-lg bg-slate-50 border border-slate-100"
              />
            ) : (
              <div className="w-full h-56 rounded-lg bg-slate-100 flex items-center justify-center">
                <UserCheck className="w-10 h-10 text-slate-400" />
              </div>
            )}
          </div>
          <div className="md:col-span-7 space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Launch a structured onboarding cohort
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every onboarding plan includes pre-boarding compliance, IT provisioning, Day-1
              orientation, and 30-day check-in milestones assigned to a People Ops owner and peer buddy.
            </p>
            <button
              type="button"
              onClick={openModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Onboarding Plan</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredPlans.map((plan) => {
            const pct =
              plan.totalCount > 0
                ? Math.round((plan.completedCount / plan.totalCount) * 100)
                : 0;
            const canEdit =
              currentUser.role === 'manager' ||
              (plan.ownerUid === currentUser.uid && plan.phase !== 'Completed');

            return (
              <div
                key={plan.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {plan.employeeName}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {plan.roleTitle} · {plan.department} · Start{' '}
                      {formatShortDate(plan.startDate)}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Owner: {plan.ownerName}
                      {plan.buddyName ? ` · Buddy: ${plan.buddyName}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={plan.phase}
                      disabled={!canEdit}
                      onChange={(e) =>
                        handlePhaseChange(plan, e.target.value as OnboardingPhase)
                      }
                      aria-label={`Phase for ${plan.employeeName}`}
                      className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-800 disabled:opacity-60"
                    >
                      {PHASES.map((ph) => (
                        <option key={ph} value={ph}>
                          {ph}
                        </option>
                      ))}
                    </select>
                    {currentUser.role === 'manager' && (
                      <button
                        type="button"
                        onClick={() => deleteOnboardingPlan(plan.id)}
                        title="Delete onboarding plan"
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-700">
                      Checklist Readiness
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {plan.completedCount}/{plan.totalCount} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {plan.checklist.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleToggleItem(plan, item.id)}
                      className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          item.done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {item.done && <Check className="w-3 h-3" />}
                      </span>
                      <span
                        className={`text-xs ${
                          item.done ? 'line-through text-slate-400' : 'text-slate-700'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Onboarding Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Create Onboarding Plan
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    New Hire Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={employeeName}
                    onChange={(e) => setEmployeeName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Role Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    HR Owner
                  </label>
                  <select
                    value={ownerUid}
                    onChange={(e) => setOwnerUid(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {directory.length > 0 ? (
                      directory.map((m) => (
                        <option key={m.uid} value={m.uid}>
                          {m.displayName}
                        </option>
                      ))
                    ) : (
                      <option value={currentUser.uid}>{currentUser.displayName}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Peer Buddy Name
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={buddyName}
                    onChange={(e) => setBuddyName(e.target.value)}
                    placeholder="Optional peer mentor"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Creating...' : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
