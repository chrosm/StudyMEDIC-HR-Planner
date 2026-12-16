import React, { useState } from 'react';
import {
  ArrowRight,
  Columns3,
  FileSpreadsheet,
  List,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CandidateRecord,
  PipelineStage,
  PriorityLevel,
  TeamMemberProfile,
  UserAccount,
} from '../types/hr';
import {
  createCandidate,
  deleteCandidate,
  updateCandidate,
} from '../services/hrService';
import { addDaysIso, formatShortDate, getLocalTodayIso } from '../utils/reminders';

interface RecruitmentViewProps {
  currentUser: UserAccount;
  candidates: CandidateRecord[];
  directory: TeamMemberProfile[];
  onStartOnboardingFromCandidate: (cand: CandidateRecord) => void;
  onOpenSheetSync: () => void;
}

const STAGES: PipelineStage[] = [
  'Sourcing',
  'Screening',
  'Interview',
  'Offer',
  'Hired',
  'Archived',
];

const ACTIVE_BOARD_STAGES: PipelineStage[] = [
  'Sourcing',
  'Screening',
  'Interview',
  'Offer',
  'Hired',
];

export function RecruitmentView({
  currentUser,
  candidates,
  directory,
  onStartOnboardingFromCandidate,
  onOpenSheetSync,
}: RecruitmentViewProps) {
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
  const [stageFilter, setStageFilter] = useState<'all' | PipelineStage>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CandidateRecord | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [candidateName, setCandidateName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [stage, setStage] = useState<PipelineStage>('Sourcing');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [source, setSource] = useState('LinkedIn');
  const [targetDate, setTargetDate] = useState(addDaysIso(getLocalTodayIso(), 14));
  const [notes, setNotes] = useState('');
  const [recruiterUid, setRecruiterUid] = useState(currentUser.uid);

  const openNew = () => {
    setEditing(null);
    setCandidateName('');
    setRoleTitle('');
    setDepartment('Engineering');
    setStage('Sourcing');
    setPriority('medium');
    setSource('LinkedIn');
    setTargetDate(addDaysIso(getLocalTodayIso(), 14));
    setNotes('');
    setRecruiterUid(directory[0]?.uid || currentUser.uid);
    setModalOpen(true);
  };

  const openEdit = (cand: CandidateRecord) => {
    setEditing(cand);
    setCandidateName(cand.candidateName);
    setRoleTitle(cand.roleTitle);
    setDepartment(cand.department);
    setStage(cand.stage);
    setPriority(cand.priority);
    setSource(cand.source);
    setTargetDate(cand.targetDate);
    setNotes(cand.notes);
    setRecruiterUid(cand.recruiterUid);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidateName.trim() || !roleTitle.trim()) return;
    setSaving(true);
    const chosenRecruiter =
      directory.find((m) => m.uid === recruiterUid) || {
        uid: currentUser.uid,
        displayName: currentUser.displayName,
      };

    try {
      if (editing) {
        const isManager = currentUser.role === 'manager';
        await updateCandidate(editing.id, {
          ...(isManager
            ? {
                candidateName,
                roleTitle,
                department,
                source,
                recruiterUid: chosenRecruiter.uid,
                recruiterName: chosenRecruiter.displayName,
              }
            : {}),
          stage,
          priority,
          targetDate,
          notes,
        });
      } else {
        await createCandidate({
          candidateName,
          roleTitle,
          department,
          stage,
          priority,
          source,
          targetDate,
          notes,
          recruiterUid: chosenRecruiter.uid,
          recruiterName: chosenRecruiter.displayName,
          requisitionId: '',
          createdByUid: currentUser.uid,
        });
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const filtered = candidates
    .filter((c) => (stageFilter === 'all' ? true : c.stage === stageFilter))
    .filter((c) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        c.candidateName.toLowerCase().includes(q) ||
        c.roleTitle.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q)
      );
    });

  const advanceStage = async (cand: CandidateRecord) => {
    const idx = ACTIVE_BOARD_STAGES.indexOf(cand.stage);
    if (idx >= 0 && idx < ACTIVE_BOARD_STAGES.length - 1) {
      await updateCandidate(cand.id, { stage: ACTIVE_BOARD_STAGES[idx + 1] });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Recruitment Pipeline
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track candidates from sourcing to hire, assign recruiters, and hand off directly to onboarding.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'board'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSheetSync}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Link Google Sheet</span>
          </button>

          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Candidate</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search candidate, role, or department..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'all' | PipelineStage)}
            aria-label="Filter pipeline stage"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">All Stages ({candidates.length})</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s} ({candidates.filter((c) => c.stage === s).length})
              </option>
            ))}
          </select>
        </div>
      </div>

      {viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 items-start">
          {ACTIVE_BOARD_STAGES.map((boardStage) => {
            const items = filtered.filter((c) => c.stage === boardStage);
            return (
              <div
                key={boardStage}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                  <h2 className="text-xs font-semibold text-slate-900 tracking-wide">
                    {boardStage}
                  </h2>
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-500">
                    {items.length}
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    No candidates
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {items.map((cand) => {
                      const canMutate =
                        currentUser.role === 'manager' ||
                        (cand.recruiterUid === currentUser.uid &&
                          cand.stage !== 'Hired' &&
                          cand.stage !== 'Archived');
                      return (
                        <div key={cand.id} className="py-3 first:pt-1 last:pb-1 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(cand)}
                              className="text-left group cursor-pointer"
                            >
                              <p className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                                {cand.candidateName}
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5">
                                {cand.roleTitle}
                              </p>
                            </button>
                            <span
                              className={`text-[11px] font-semibold capitalize shrink-0 ${
                                cand.priority === 'urgent'
                                  ? 'text-red-700'
                                  : cand.priority === 'high'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {cand.priority}
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {cand.department} · {cand.recruiterName} · Target{' '}
                            {formatShortDate(cand.targetDate)}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            {cand.stage !== 'Hired' && canMutate ? (
                              <button
                                type="button"
                                onClick={() => advanceStage(cand)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                              >
                                <span>Advance</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            ) : cand.stage === 'Hired' ? (
                              <button
                                type="button"
                                onClick={() => onStartOnboardingFromCandidate(cand)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                              >
                                <UserPlus className="w-3 h-3" />
                                <span>Start Onboarding</span>
                              </button>
                            ) : (
                              <span />
                            )}

                            {(currentUser.role === 'manager' ||
                              cand.createdByUid === currentUser.uid) && (
                              <button
                                type="button"
                                onClick={() => deleteCandidate(cand.id)}
                                title="Remove candidate"
                                className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 pr-4">Candidate &amp; Role</th>
                <th className="py-3 px-3">Department</th>
                <th className="py-3 px-3">Stage</th>
                <th className="py-3 px-3">Priority</th>
                <th className="py-3 px-3">Target Date</th>
                <th className="py-3 px-3">Recruiter</th>
                <th className="py-3 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((cand) => (
                <tr key={cand.id} className="hover:bg-slate-50">
                  <td className="py-3.5 pr-4">
                    <button
                      type="button"
                      onClick={() => openEdit(cand)}
                      className="text-left hover:text-blue-700 cursor-pointer"
                    >
                      <p className="font-medium text-slate-900">{cand.candidateName}</p>
                      <p className="text-xs text-slate-500">{cand.roleTitle}</p>
                    </button>
                  </td>
                  <td className="py-3.5 px-3 text-xs text-slate-600">{cand.department}</td>
                  <td className="py-3.5 px-3 text-xs font-medium text-slate-800">{cand.stage}</td>
                  <td className="py-3.5 px-3 text-xs capitalize text-slate-700">{cand.priority}</td>
                  <td className="py-3.5 px-3 text-xs tabular-nums text-slate-600">
                    {formatShortDate(cand.targetDate)}
                  </td>
                  <td className="py-3.5 px-3 text-xs text-slate-600">{cand.recruiterName}</td>
                  <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                    {cand.stage === 'Hired' && (
                      <button
                        type="button"
                        onClick={() => onStartOnboardingFromCandidate(cand)}
                        className="text-xs font-medium text-emerald-700 hover:text-emerald-800 mr-3 cursor-pointer"
                      >
                        Start Onboarding
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(cand)}
                      className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Candidate Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Update Pipeline Candidate' : 'Add Candidate to Pipeline'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Candidate Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={candidateName}
                    onChange={(e) => setCandidateName(e.target.value)}
                    disabled={Boolean(editing && currentUser.role !== 'manager')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Role
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    disabled={Boolean(editing && currentUser.role !== 'manager')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    disabled={Boolean(editing && currentUser.role !== 'manager')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Stage
                  </label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as PipelineStage)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Source
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    disabled={Boolean(editing && currentUser.role !== 'manager')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Date
                  </label>
                  <input
                    type="date"
                    required
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Recruiter
                  </label>
                  <select
                    value={recruiterUid}
                    onChange={(e) => setRecruiterUid(e.target.value)}
                    disabled={Boolean(editing && currentUser.role !== 'manager')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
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
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Interview &amp; Pipeline Notes
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Save Candidate' : 'Add Candidate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
