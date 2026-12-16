import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck, FileSpreadsheet, Plus, Trash2, XCircle } from 'lucide-react';
import {
  EmploymentType,
  HiringRequest,
  HiringRequestStatus,
  LocationMode,
  PriorityLevel,
  UserAccount,
} from '../types/hr';
import {
  createCandidate,
  createHiringRequest,
  deleteHiringRequest,
  reviewHiringRequest,
} from '../services/hrService';
import { addDaysIso, formatShortDate, getLocalTodayIso } from '../utils/reminders';

interface HiringRequestsViewProps {
  currentUser: UserAccount;
  requests: HiringRequest[];
  onNavigateToRecruitment: () => void;
  onOpenSheetSync: () => void;
}

export function HiringRequestsView({
  currentUser,
  requests,
  onNavigateToRecruitment,
  onOpenSheetSync,
}: HiringRequestsViewProps) {
  const [roleTitle, setRoleTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('Full-time');
  const [headcount, setHeadcount] = useState(1);
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [targetStartDate, setTargetStartDate] = useState(addDaysIso(getLocalTodayIso(), 30));
  const [locationMode, setLocationMode] = useState<LocationMode>('Hybrid');
  const [budgetRange, setBudgetRange] = useState('');
  const [justification, setJustification] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewNoteMap, setReviewNoteMap] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleTitle.trim() || !department.trim() || justification.trim().length < 5) return;
    setSubmitting(true);
    try {
      await createHiringRequest({
        roleTitle,
        department,
        employmentType,
        headcount,
        priority,
        targetStartDate,
        locationMode,
        budgetRange,
        justification,
        requesterUid: currentUser.uid,
        requesterName: currentUser.displayName,
      });
      setRoleTitle('');
      setDepartment('');
      setBudgetRange('');
      setJustification('');
      setHeadcount(1);
      setSubmittedNotice(true);
      setTimeout(() => setSubmittedNotice(false), 4000);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (req: HiringRequest, status: HiringRequestStatus) => {
    setReviewingId(req.id);
    try {
      const note = reviewNoteMap[req.id] || '';
      await reviewHiringRequest(req.id, status, note, currentUser.uid);
    } finally {
      setReviewingId(null);
    }
  };

  const handleLaunchPipeline = async (req: HiringRequest) => {
    setReviewingId(req.id);
    try {
      await createCandidate({
        candidateName: `Open Requisition (${req.headcount})`,
        roleTitle: req.roleTitle,
        department: req.department,
        stage: 'Sourcing',
        priority: req.priority,
        source: 'Hiring Request',
        targetDate: req.targetStartDate,
        notes: `Opened from approved hiring request by ${req.requesterName}. Budget: ${req.budgetRange || 'TBD'}.`,
        recruiterUid: currentUser.uid,
        recruiterName: currentUser.displayName,
        requisitionId: req.id,
        createdByUid: currentUser.uid,
      });
      onNavigateToRecruitment();
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Hiring Requisition Requests
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Submit new headcount requests for HR Manager approval and convert approved roles directly into recruitment pipelines.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSheetSync}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
          <span>Link Google Sheet</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Submission Form */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2 pb-4 border-b border-slate-100 mb-4">
            <ClipboardCheck className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Submit Hiring Request
            </h2>
          </div>

          {submittedNotice && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800">
              Hiring request submitted for HR Manager review.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Role Title
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={140}
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g., Senior Curriculum Designer"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g., Medical Education"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Employment Type
                </label>
                <select
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Full-time">Full-time</option>
                  <option value="Part-time">Part-time</option>
                  <option value="Contract">Contract</option>
                  <option value="Intern">Intern</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Headcount
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={headcount}
                  onChange={(e) => setHeadcount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                />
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
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Work Mode
                </label>
                <select
                  value={locationMode}
                  onChange={(e) => setLocationMode(e.target.value as LocationMode)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Onsite">Onsite</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Remote">Remote</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Start Date
                </label>
                <input
                  type="date"
                  required
                  value={targetStartDate}
                  onChange={(e) => setTargetStartDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Compensation Band
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={budgetRange}
                  onChange={(e) => setBudgetRange(e.target.value)}
                  placeholder="e.g., $85k - $105k"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Business Justification &amp; Key Skills
              </label>
              <textarea
                rows={4}
                required
                minLength={5}
                maxLength={1500}
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                placeholder="Describe why this hire is needed, immediate goals, and required background..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{submitting ? 'Submitting...' : 'Submit Hiring Request'}</span>
            </button>
          </form>
        </section>

        {/* Right: Requisitions List & Approval Queue */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              Submitted Requests ({requests.length})
            </h2>
            <span className="text-xs text-slate-500">
              {currentUser.role === 'manager'
                ? 'Manager Approval Access'
                : 'Your Submitted Requisitions'}
            </span>
          </div>

          {requests.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700">
                No hiring requests in queue
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Use the form on the left to request a new team position.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {requests.map((req) => (
                <div key={req.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {req.roleTitle}
                        </h3>
                        <span className="text-xs text-slate-400">·</span>
                        <span
                          className={`text-xs font-semibold ${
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
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {req.department} · {req.employmentType} · {req.locationMode} ·{' '}
                        {req.headcount} open · Priority {req.priority} · Target{' '}
                        {formatShortDate(req.targetStartDate)}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Requested by {req.requesterName}
                        {req.budgetRange ? ` · Band: ${req.budgetRange}` : ''}
                      </p>
                    </div>

                    {(currentUser.role === 'manager' ||
                      (req.requesterUid === currentUser.uid && req.status === 'Pending')) && (
                      <button
                        type="button"
                        onClick={() => deleteHiringRequest(req.id)}
                        title="Delete request"
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 self-start cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 rounded-lg p-3 border border-slate-100">
                    {req.justification}
                  </p>

                  {req.reviewNotes && (
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">Manager Note:</span>{' '}
                      {req.reviewNotes}
                    </p>
                  )}

                  {currentUser.role === 'manager' && (
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      {req.status === 'Pending' || req.status === 'Changes Requested' ? (
                        <>
                          <input
                            type="text"
                            placeholder="Optional review note..."
                            value={reviewNoteMap[req.id] || ''}
                            onChange={(e) =>
                              setReviewNoteMap((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                          />
                          <button
                            type="button"
                            disabled={reviewingId === req.id}
                            onClick={() => handleReview(req, 'Approved')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 cursor-pointer disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={reviewingId === req.id}
                            onClick={() => handleReview(req, 'Declined')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer disabled:opacity-60"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Decline</span>
                          </button>
                        </>
                      ) : req.status === 'Approved' ? (
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => handleLaunchPipeline(req)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Launch Recruitment Role</span>
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
