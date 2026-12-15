import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CandidateRecord,
  HiringRequest,
  HrTask,
  OnboardingPlan,
  UserAccount,
} from '../types/hr';
import { computeActiveReminders, formatShortDate, getLocalTodayIso } from './reminders';

export type PdfReportScope = 'all' | 'tasks' | 'recruitment' | 'onboarding_hiring';

interface ExportReportParams {
  scope: PdfReportScope;
  currentUser: UserAccount;
  tasks: HrTask[];
  candidates: CandidateRecord[];
  onboardingPlans: OnboardingPlan[];
  hiringRequests: HiringRequest[];
}

export function exportHrReportToPdf({
  scope,
  currentUser,
  tasks,
  candidates,
  onboardingPlans,
  hiringRequests,
}: ExportReportParams): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const today = getLocalTodayIso();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 68, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('StudyMEDIC HR Planner — Operations Report', 36, 32);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const scopeLabel =
    scope === 'all'
      ? 'Full Executive Summary'
      : scope === 'tasks'
      ? 'HR Work Planner & Reminders'
      : scope === 'recruitment'
      ? 'Recruitment Pipeline'
      : 'Onboarding & Hiring Requests';
  doc.text(
    `${scopeLabel}  |  Prepared by ${currentUser.displayName} (${currentUser.role.toUpperCase()})  |  Generated ${formatShortDate(today)}`,
    36,
    50
  );

  let yPos = 90;

  // Summary Metrics Strip
  const activeReminders = computeActiveReminders(tasks);
  const doneTasks = tasks.filter((t) => t.status === 'done').length;
  const activeCandidates = candidates.filter(
    (c) => c.stage !== 'Hired' && c.stage !== 'Archived'
  ).length;
  const pendingReqs = hiringRequests.filter((r) => r.status === 'Pending').length;
  const avgOnboarding =
    onboardingPlans.length > 0
      ? Math.round(
          onboardingPlans.reduce(
            (acc, p) => acc + (p.totalCount > 0 ? (p.completedCount / p.totalCount) * 100 : 0),
            0
          ) / onboardingPlans.length
        )
      : 0;

  const summaryRows = [
    [
      String(tasks.length),
      `${tasks.length > 0 ? Math.round((doneTasks / tasks.length) * 100) : 0}%`,
      String(activeReminders.filter((r) => r.severity === 'overdue').length),
      String(activeCandidates),
      `${avgOnboarding}%`,
      String(pendingReqs),
    ],
  ];

  autoTable(doc, {
    startY: yPos,
    head: [
      [
        'Total HR Tasks',
        'Task Completion',
        'Overdue Tasks',
        'Active Candidates',
        'Avg Onboarding Progress',
        'Pending Hiring Requests',
      ],
    ],
    body: summaryRows,
    theme: 'grid',
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { textColor: [15, 23, 42], fontSize: 11, fontStyle: 'bold' },
    margin: { left: 36, right: 36 },
  });

  yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;

  const addSectionTitle = (title: string) => {
    if (yPos > doc.internal.pageSize.getHeight() - 100) {
      doc.addPage();
      yPos = 42;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(title, 36, yPos);
    yPos += 10;
  };

  if (scope === 'all' || scope === 'tasks') {
    addSectionTitle(`HR Work Planner (${tasks.length} tasks)`);
    autoTable(doc, {
      startY: yPos,
      head: [['Task', 'Cadence', 'Category', 'Priority', 'Status', 'Due Date', 'Assignee']],
      body:
        tasks.length > 0
          ? tasks.map((t) => [
              t.title,
              t.cadence.toUpperCase(),
              t.category,
              t.priority.toUpperCase(),
              t.status.replace('_', ' ').toUpperCase(),
              formatShortDate(t.dueDate),
              t.assigneeName,
            ])
          : [['No tasks recorded in current scope', '—', '—', '—', '—', '—', '—']],
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
      margin: { left: 36, right: 36 },
    });
    yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  }

  if (scope === 'all' || scope === 'recruitment') {
    addSectionTitle(`Recruitment Pipeline (${candidates.length} candidates)`);
    autoTable(doc, {
      startY: yPos,
      head: [['Candidate', 'Role', 'Department', 'Stage', 'Priority', 'Target Date', 'Recruiter']],
      body:
        candidates.length > 0
          ? candidates.map((c) => [
              c.candidateName,
              c.roleTitle,
              c.department,
              c.stage,
              c.priority.toUpperCase(),
              formatShortDate(c.targetDate),
              c.recruiterName,
            ])
          : [['No candidates in pipeline', '—', '—', '—', '—', '—', '—']],
      theme: 'striped',
      headStyles: { fillColor: [30, 64, 175], textColor: [255, 255, 255], fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
      margin: { left: 36, right: 36 },
    });
    yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  }

  if (scope === 'all' || scope === 'onboarding_hiring') {
    addSectionTitle(`Employee Onboarding (${onboardingPlans.length} cohorts)`);
    autoTable(doc, {
      startY: yPos,
      head: [['New Hire', 'Role', 'Department', 'Start Date', 'Phase', 'Checklist', 'Owner']],
      body:
        onboardingPlans.length > 0
          ? onboardingPlans.map((p) => [
              p.employeeName,
              p.roleTitle,
              p.department,
              formatShortDate(p.startDate),
              p.phase,
              `${p.completedCount}/${p.totalCount}`,
              p.ownerName,
            ])
          : [['No onboarding cohorts recorded', '—', '—', '—', '—', '—', '—']],
      theme: 'striped',
      headStyles: { fillColor: [22, 101, 52], textColor: [255, 255, 255], fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
      margin: { left: 36, right: 36 },
    });
    yPos = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;

    addSectionTitle(`Hiring Requisition Requests (${hiringRequests.length} requests)`);
    autoTable(doc, {
      startY: yPos,
      head: [['Role Title', 'Department', 'Type', 'Headcount', 'Priority', 'Target Start', 'Status', 'Requester']],
      body:
        hiringRequests.length > 0
          ? hiringRequests.map((r) => [
              r.roleTitle,
              r.department,
              r.employmentType,
              String(r.headcount),
              r.priority.toUpperCase(),
              formatShortDate(r.targetStartDate),
              r.status,
              r.requesterName,
            ])
          : [['No hiring requests submitted', '—', '—', '—', '—', '—', '—', '—']],
      theme: 'striped',
      headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
      margin: { left: 36, right: 36 },
    });
  }

  doc.save(`StudyMEDIC_HR_Planner_Report_${today}.pdf`);
}
