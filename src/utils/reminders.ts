import { HrTask } from '../types/hr';

export type ReminderSeverity = 'overdue' | 'due_today' | 'due_soon';

export interface TaskReminderItem {
  task: HrTask;
  severity: ReminderSeverity;
  daysDiff: number;
  label: string;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return getLocalTodayIso();
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffDaysFromToday(isoDate: string, todayIso = getLocalTodayIso()): number {
  const parse = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
  };
  const msPerDay = 86400000;
  return Math.round((parse(isoDate) - parse(todayIso)) / msPerDay);
}

export function computeActiveReminders(tasks: HrTask[]): TaskReminderItem[] {
  const today = getLocalTodayIso();
  const items: TaskReminderItem[] = [];

  for (const task of tasks) {
    if (task.status === 'done') continue;
    const daysDiff = diffDaysFromToday(task.dueDate, today);

    if (daysDiff < 0) {
      const overdueDays = Math.abs(daysDiff);
      items.push({
        task,
        severity: 'overdue',
        daysDiff,
        label: overdueDays === 1 ? '1 day overdue' : `${overdueDays} days overdue`,
      });
    } else if (daysDiff === 0) {
      items.push({
        task,
        severity: 'due_today',
        daysDiff,
        label: 'Due today',
      });
    } else if (daysDiff <= Math.max(0, task.reminderLeadDays) && !task.reminderDismissed) {
      items.push({
        task,
        severity: 'due_soon',
        daysDiff,
        label: daysDiff === 1 ? 'Due tomorrow' : `Due in ${daysDiff} days`,
      });
    }
  }

  const severityOrder: Record<ReminderSeverity, number> = {
    overdue: 0,
    due_today: 1,
    due_soon: 2,
  };

  return items.sort((a, b) => {
    const sev = severityOrder[a.severity] - severityOrder[b.severity];
    if (sev !== 0) return sev;
    return a.daysDiff - b.daysDiff;
  });
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
