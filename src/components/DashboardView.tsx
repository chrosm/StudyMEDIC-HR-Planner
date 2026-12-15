import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BellRing,
  Check,
  Clock,
  FileDown,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  CandidateRecord,
  HiringRequest,
  HrTask,
  OnboardingPlan,
  PipelineStage,
  TeamMemberProfile,
  UserAccount,
} from '../types/hr';
import {
  addDaysIso,
  computeActiveReminders,
  formatShortDate,
} from '../utils/reminders';
import { updateHrTask, updateTaskStatusOnly } from '../services/hrService';
import { TeamAvatar } from './TeamAvatar';

export type WorkspaceTab =
  | 'dashboard'
  | 'planner'
  | 'recruitment'
  | 'onboarding'
  | 'hiring_requests'
  | 'team'
  | 'chat';

interface DashboardViewProps {
  currentUser: UserAccount;
  tasks: HrTask[];
  candidates: CandidateRecord[];
  onboardingPlans: OnboardingPlan[];
  hiringRequests: HiringRequest[];
  directory: TeamMemberProfile[];
  canSeedSample: boolean;
  seeding: boolean;
  onSeedSample: () => Promise<void>;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenNewTask: () => void;
  onOpenPdfModal: () => void;
  onOpenReminders: () => void;
}

const PIPELINE_STAGES: PipelineStage[] = [
  'Sourcing',
  'Screening',
  'Interview',
  'Offer',
  'Hired',
];

export function DashboardView({
  currentUser,
  tasks,
  candidates,
  onboardingPlans,
  hiringRequests,
  directory,
  canSeedSample,
  seeding,
  onSeedSample,
  onNavigate,
  onOpenNewTask,
  onOpenPdfModal,
  onOpenReminders,
}: DashboardViewProps) {
  const [perspective, setPerspective] = useState<'team' | 'mine'>(
    currentUser.role === 'manager' ? 'team' : 'mine'
  );
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const scopedTasks =
    perspective === 'mine'
      ? tasks.filter((t) => t.assigneeUid === currentUser.uid)
      : tasks;

  const activeReminders = computeActiveReminders(scopedTasks);
  const overdueCount = activeReminders.filter((r) => r.severity === 'overdue').length;
  const openTasksCount = scopedTasks.filter((t) => t.status !== 'done').length;
  const doneTasksCount = scopedTasks.filter((t) => t.status === 'done').length;
  const completionPct =
    scopedTasks.length > 0 ? Math.round((doneTasksCount / scopedTasks.length) * 100) : 0;

  const activeCandidates = candidates.filter(
    (c) => c.stage !== 'Hired' && c.stage !== 'Archived'
  );
  const avgOnboardingPct =
    onboardingPlans.length > 0
      ? Math.round(
          onboardingPlans.reduce(
            (sum, p) => sum + (p.totalCount > 0 ? (p.completedCount / p.totalCount) * 100 : 0),
            0
          ) / onboardingPlans.length
        )
      : 0;
  const pendingHiringRequests = hiringRequests.filter((r) => r.status === 'Pending');

  // Cadence breakdown
  const cadenceCounts = {
    daily: scopedTasks.filter((t) => t.cadence === 'daily' && t.status !== 'done').length,
    weekly: scopedTasks.filter((t) => t.cadence === 'weekly' && t.status !== 'done').length,
    monthly: scopedTasks.filter((t) => t.cadence === 'monthly' && t.status !== 'done').length,
  };
  const maxCadence = Math.max(1, cadenceCounts.daily, cadenceCounts.weekly, cadenceCounts.monthly);

  // Team workload distribution (for managers or visible roster)
  const workloadRows = directory
    .filter((m) => m.active)
    .map((member) => {
      const assigned = tasks.filter((t) => t.assigneeUid === member.uid);
      const open = assigned.filter((t) => t.status !== 'done').length;
      const done = assigned.filter((t) => t.status === 'done').length;
      return { member, open, done, total: assigned.length };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  const stageCounts = PIPELINE_STAGES.map((stage) => ({
    stage,
    count: candidates.filter((c) => c.stage === stage).length,
  }));
  const maxStageCount = Math.max(1, ...stageCounts.map((s) => s.count));

  const handleMarkDone = async (task: HrTask) => {
    setBusyTaskId(task.id);
    try {
      await updateTaskStatusOnly(task.id, 'done', true);
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleSnooze = async (task: HrTask) => {
    setBusyTaskId(task.id);
    try {
      await updateHrTask(task.id, {
        dueDate: addDaysIso(task.dueDate, 2),
        reminderDismissed: false,
      });
    } finally {
      setBusyTaskId(null);
    }
  };

  const isEmptyWorkspace =
    tasks.length === 0 &&
    candidates.length === 0 &&
    onboardingPlans.length === 0 &&
    hiringRequests.length === 0;

  return (
    <div className="space-y-6">
      {/* Header & Perspective Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {currentUser.role === 'manager' ? 'HR Operations Dashboard' : 'My HR Workspace'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {currentUser.displayName} · {currentUser.jobTitle} · {currentUser.department}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {currentUser.role === 'manager' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setPerspective('team')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  perspective === 'team'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Team Overview
              </button>
              <button
                type="button"
                onClick={() => setPerspective('mine')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  perspective === 'mine'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Assigned to Me
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenPdfModal}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Task</span>
          </button>
        </div>
      </div>

      {/* First-Time Empty Workspace Action */}
      {isEmptyWorkspace && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Your HR workspace is ready
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Start by adding your first daily, weekly, or monthly task, submitting a hiring
              request, or loading starter sample data to explore pipelines and automated reminders.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {canSeedSample && (
              <button
                type="button"
                onClick={onSeedSample}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{seeding ? 'Loading sample data...' : 'Load Sample HR Data'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenNewTask}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Task</span>
            </button>
          </div>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('planner')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Open HR Tasks</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {openTasksCount}
            </span>
            <span className="text-xs font-medium text-emerald-700 tabular-nums">
              {completionPct}% complete
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {cadenceCounts.daily} daily · {cadenceCounts.weekly} weekly · {cadenceCounts.monthly} monthly
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenReminders}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Automated Reminders</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {activeReminders.length}
            </span>
            {overdueCount > 0 ? (
              <span className="text-xs font-semibold text-red-700 tabular-nums">
                {overdueCount} overdue
              </span>
            ) : (
              <span className="text-xs font-medium text-slate-500">On schedule</span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Tasks due soon or requiring action
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('recruitment')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Active Pipeline</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {activeCandidates.length}
            </span>
            <span className="text-xs font-medium text-blue-700 tabular-nums">
              {candidates.filter((c) => c.stage === 'Offer').length} at offer
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {candidates.filter((c) => c.stage === 'Hired').length} hired · {pendingHiringRequests.length} pending requests
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('onboarding')}
          className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Onboarding Progress</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {avgOnboardingPct}%
            </span>
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              {onboardingPlans.length} active cohorts
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${avgOnboardingPct}%` }}
            />
          </div>
        </button>
      </div>

      {/* Main Analytics + Automated Reminders Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Automated Due Reminders Queue */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900">
                Automated Due Task Reminders
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenReminders}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeReminders.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700">
                No overdue or upcoming reminders
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Tasks within their reminder lead window will surface here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 mt-2">
              {activeReminders.slice(0, 5).map(({ task, severity, label }) => (
                <div
                  key={task.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      {severity === 'overdue' ? (
                        <span className="inline-flex items-center gap-1 text-red-700">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          {label}
                        </span>
                      ) : severity === 'due_today' ? (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          {label}
                        </span>
                      ) : (
                        <span className="text-slate-600">{label}</span>
                      )}
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500 capitalize">{task.cadence}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500 truncate">{task.assigneeName}</span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 mt-0.5 truncate">
                      {task.title}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                      Due {formatShortDate(task.dueDate)} · Priority: {task.priority}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {currentUser.role === 'manager' || task.createdByUid === currentUser.uid ? (
                      <button
                        type="button"
                        disabled={busyTaskId === task.id}
                        onClick={() => handleSnooze(task)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        Snooze +2d
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={busyTaskId === task.id}
                      onClick={() => handleMarkDone(task)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Done</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Recruitment Funnel & Task Cadence Visuals */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Recruitment Funnel
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('recruitment')}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Pipeline
              </button>
            </div>
            <div className="space-y-2.5">
              {stageCounts.map(({ stage, count }) => {
                const widthPct = Math.round((count / maxStageCount) * 100);
                return (
                  <div key={stage} className="grid grid-cols-12 items-center gap-3 text-xs">
                    <span className="col-span-3 text-slate-600 font-medium truncate">
                      {stage}
                    </span>
                    <div className="col-span-7 h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-blue-700 rounded-sm transition-all duration-300"
                        style={{ width: `${count > 0 ? Math.max(8, widthPct) : 0}%` }}
                      />
                    </div>
                    <span className="col-span-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Active Planner Cadence Load
            </h3>
            <svg
              viewBox="0 0 320 96"
              className="w-full h-24"
              role="img"
              aria-label="Open HR tasks grouped by daily, weekly, and monthly cadence"
            >
              {(
                [
                  { label: 'Daily', value: cadenceCounts.daily, x: 10, color: '#1d4ed8' },
                  { label: 'Weekly', value: cadenceCounts.weekly, x: 115, color: '#0f172a' },
                  { label: 'Monthly', value: cadenceCounts.monthly, x: 220, color: '#475569' },
                ] as const
              ).map((bar) => {
                const barHeight = Math.round((bar.value / maxCadence) * 48);
                const y = 58 - barHeight;
                return (
                  <g key={bar.label}>
                    <rect
                      x={bar.x}
                      y={10}
                      width={88}
                      height={48}
                      rx={4}
                      fill="#f1f5f9"
                    />
                    {bar.value > 0 && (
                      <rect
                        x={bar.x}
                        y={y}
                        width={88}
                        height={barHeight}
                        rx={4}
                        fill={bar.color}
                      />
                    )}
                    <text
                      x={bar.x + 44}
                      y={76}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#475569"
                      fontFamily="DM Sans, sans-serif"
                    >
                      {bar.label} ({bar.value})
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      </div>

      {/* Bottom Grid: Team Workload & Pending Hiring Requests / Onboarding */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              Team Workload Distribution
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('team')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Team &amp; Access
            </button>
          </div>

          {workloadRows.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Team members will appear here once added to the directory.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 mt-1">
              {workloadRows.map(({ member, open, done }) => (
                <div
                  key={member.uid}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <TeamAvatar src={member.avatarUrl} name={member.displayName} sizeClass="w-8 h-8" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {member.displayName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {member.jobTitle} · {member.department}
                      </p>
                    </div>
                  </div>
                  <div className="text-right text-xs font-mono tabular-nums shrink-0">
                    <span className="font-semibold text-slate-900">{open} open</span>
                    <span className="text-slate-300 mx-1.5">/</span>
                    <span className="text-emerald-700">{done} done</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              Hiring Requests Queue
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('hiring_requests')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Submit / Review
            </button>
          </div>

          {hiringRequests.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-600">No hiring requests submitted yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('hiring_requests')}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Submit Hiring Request</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 mt-1">
              {hiringRequests.slice(0, 5).map((req) => (
                <div
                  key={req.id}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {req.roleTitle}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate tabular-nums">
                      {req.department} · {req.headcount} headcount · Target{' '}
                      {formatShortDate(req.targetStartDate)}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      req.status === 'Approved'
                        ? 'text-emerald-700'
                        : req.status === 'Declined'
                        ? 'text-red-700'
                        : req.status === 'Changes Requested'
                        ? 'text-amber-700'
                        : 'text-blue-700'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
