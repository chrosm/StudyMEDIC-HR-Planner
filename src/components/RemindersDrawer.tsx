import { useState } from 'react';
import { AlertCircle, Bell, BellRing, Check, Clock, X } from 'lucide-react';
import { HrTask, UserAccount } from '../types/hr';
import {
  addDaysIso,
  computeActiveReminders,
  formatShortDate,
} from '../utils/reminders';
import { updateHrTask, updateTaskStatusOnly } from '../services/hrService';

interface RemindersDrawerProps {
  open: boolean;
  onClose: () => void;
  tasks: HrTask[];
  currentUser: UserAccount;
}

export function RemindersDrawer({
  open,
  onClose,
  tasks,
  currentUser,
}: RemindersDrawerProps) {
  const [notifStatus, setNotifStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!open) return null;

  const reminders = computeActiveReminders(tasks);

  const handleEnableBrowserAlerts = async () => {
    if (typeof Notification === 'undefined') return;
    const permission = await Notification.requestPermission();
    setNotifStatus(permission);
    if (permission === 'granted' && reminders.length > 0) {
      new Notification('StudyMEDIC HR Planner Reminders', {
        body: `You have ${reminders.length} due or upcoming HR tasks requiring attention.`,
      });
    }
  };

  const handleAcknowledge = async (task: HrTask) => {
    setBusyId(task.id);
    try {
      await updateTaskStatusOnly(task.id, task.status, true);
    } finally {
      setBusyId(null);
    }
  };

  const handleComplete = async (task: HrTask) => {
    setBusyId(task.id);
    try {
      await updateTaskStatusOnly(task.id, 'done', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleSnooze = async (task: HrTask) => {
    setBusyId(task.id);
    try {
      await updateHrTask(task.id, {
        dueDate: addDaysIso(task.dueDate, 2),
        reminderDismissed: false,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
      <div className="bg-white w-full max-w-md h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-amber-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Automated Task Reminders ({reminders.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-600">
            Desktop notifications:{' '}
            <strong className="text-slate-800 capitalize">{notifStatus}</strong>
          </span>
          {notifStatus !== 'granted' && notifStatus !== 'unsupported' && (
            <button
              type="button"
              onClick={handleEnableBrowserAlerts}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 cursor-pointer"
            >
              <Bell className="w-3 h-3" />
              <span>Enable Alerts</span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-6">
          {reminders.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-slate-700">
                All caught up
              </p>
              <p className="text-xs text-slate-500 mt-1">
                No overdue or lead-window tasks need action right now.
              </p>
            </div>
          ) : (
            reminders.map(({ task, severity, label }) => {
              const canSnooze =
                currentUser.role === 'manager' || task.createdByUid === currentUser.uid;
              return (
                <div key={task.id} className="py-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium">
                    {severity === 'overdue' ? (
                      <span className="inline-flex items-center gap-1 text-red-700">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {label}
                      </span>
                    ) : severity === 'due_today' ? (
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <Clock className="w-3.5 h-3.5" />
                        {label}
                      </span>
                    ) : (
                      <span className="text-blue-700">{label}</span>
                    )}
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-500 capitalize">{task.cadence}</span>
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-slate-900">{task.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      Assignee: {task.assigneeName} · Due {formatShortDate(task.dueDate)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === task.id}
                      onClick={() => handleComplete(task)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Complete</span>
                    </button>
                    {canSnooze && (
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => handleSnooze(task)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer disabled:opacity-50"
                      >
                        Snooze +2d
                      </button>
                    )}
                    {severity === 'due_soon' && (
                      <button
                        type="button"
                        disabled={busyId === task.id}
                        onClick={() => handleAcknowledge(task)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer disabled:opacity-50"
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
