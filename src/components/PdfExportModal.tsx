import { useState } from 'react';
import { FileDown, X } from 'lucide-react';
import {
  CandidateRecord,
  HiringRequest,
  HrTask,
  OnboardingPlan,
  UserAccount,
} from '../types/hr';
import { exportHrReportToPdf, PdfReportScope } from '../utils/pdfExport';

interface PdfExportModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  tasks: HrTask[];
  candidates: CandidateRecord[];
  onboardingPlans: OnboardingPlan[];
  hiringRequests: HiringRequest[];
}

export function PdfExportModal({
  open,
  onClose,
  currentUser,
  tasks,
  candidates,
  onboardingPlans,
  hiringRequests,
}: PdfExportModalProps) {
  const [scope, setScope] = useState<PdfReportScope>('all');

  if (!open) return null;

  const handleDownload = () => {
    exportHrReportToPdf({
      scope,
      currentUser,
      tasks,
      candidates,
      onboardingPlans,
      hiringRequests,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Export HR Progress Report (PDF)
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Generate a formatted landscape PDF report containing live summary metrics and
            structured tables for leadership reviews or team standups.
          </p>

          <div className="space-y-2">
            {(
              [
                {
                  id: 'all',
                  label: 'Full Executive Summary',
                  detail: `${tasks.length} tasks · ${candidates.length} candidates · ${onboardingPlans.length} onboarding · ${hiringRequests.length} requests`,
                },
                {
                  id: 'tasks',
                  label: 'HR Work Planner & Due Reminders',
                  detail: `${tasks.length} daily, weekly, and monthly tasks`,
                },
                {
                  id: 'recruitment',
                  label: 'Recruitment Pipeline',
                  detail: `${candidates.length} candidate stage records`,
                },
                {
                  id: 'onboarding_hiring',
                  label: 'Onboarding & Hiring Requests',
                  detail: `${onboardingPlans.length} cohorts · ${hiringRequests.length} requisitions`,
                },
              ] as const
            ).map((option) => (
              <label
                key={option.id}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  scope === option.id
                    ? 'border-blue-700 bg-blue-50/40'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="pdf_scope"
                  checked={scope === option.id}
                  onChange={() => setScope(option.id)}
                  className="mt-0.5 accent-blue-700"
                />
                <div>
                  <p className="text-sm font-medium text-slate-900">{option.label}</p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    {option.detail}
                  </p>
                </div>
              </label>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
