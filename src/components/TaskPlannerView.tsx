import React, { useState } from 'react';
import {
  AlertCircle,
  Bell,
  Calendar,
  Check,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  HrTask,
  PriorityLevel,
  TaskCadence,
  TaskCategory,
  TaskStatus,
  TeamMemberProfile,
  UserAccount,
} from '../types/hr';
import {
  createHrTask,
  deleteHrTask,
  updateHrTask,
  updateTaskStatusOnly,
} from '../services/hrService';
import {
  diffDaysFromToday,
  formatShortDate,
  getLocalTodayIso,
} from '../utils/reminders';

interface TaskPlannerViewProps {
  currentUser: UserAccount;
  tasks: HrTask[];
  directory: TeamMemberProfile[];
  externalModalOpen: boolean;
  onCloseExternalModal: () => void;
  onOpenExternalModal: () => void;
}

const CATEGORIES: TaskCategory[] = [
  'Recruitment',
  'Onboarding',
  'Compliance',
  'Payroll',
  'Employee Relations',
  'Operations',
];

const PRIORITIES: PriorityLevel[] = ['low', 'medium', 'high', 'urgent'];

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  review: 'In Review',
  done: 'Completed',
};

export function TaskPlannerView({
  currentUser,
  tasks,
  directory,
  externalModalOpen,
  onCloseExternalModal,
  onOpenExternalModal,
}: TaskPlannerViewProps) {
  const [cadenceFilter, setCadenceFilter] = useState<'all' | TaskCadence>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [editingTask, setEditingTask] = useState<HrTask | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [cadence, setCadence] = useState<TaskCadence>('daily');
  const [category, setCategory] = useState<TaskCategory>('Operations');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [dueDate, setDueDate] = useState(getLocalTodayIso());
  const [reminderLeadDays, setReminderLeadDays] = useState(1);
  const [assigneeUid, setAssigneeUid] = useState(currentUser.uid);

  const isModalOpen = externalModalOpen || editingTask !== null;

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setCadence(cadenceFilter === 'all' ? 'daily' : cadenceFilter);
    setCategory('Operations');
    setPriority('medium');
    setStatus('todo');
    setDueDate(getLocalTodayIso());
    setReminderLeadDays(1);
    setAssigneeUid(directory[0]?.uid || currentUser.uid);
    onOpenExternalModal();
  };

  const openEditModal = (task: HrTask) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description);
    setCadence(task.cadence);
    setCategory(task.category);
    setPriority(task.priority);
    setStatus(task.status);
    setDueDate(task.dueDate);
    setReminderLeadDays(task.reminderLeadDays);
    setAssigneeUid(task.assigneeUid);
  };

  const closeModal = () => {
    setEditingTask(null);
    onCloseExternalModal();
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    const chosenMember =
      directory.find((m) => m.uid === assigneeUid) || {
        uid: currentUser.uid,
        displayName: currentUser.displayName,
      };

    try {
      if (editingTask) {
        await updateHrTask(editingTask.id, {
          title,
          description,
          cadence,
          category,
          priority,
          status,
          dueDate,
          reminderLeadDays,
          reminderDismissed: false,
          assigneeUid: chosenMember.uid,
          assigneeName: chosenMember.displayName,
        });
      } else {
        await createHrTask({
          title,
          description,
          cadence,
          category,
          priority,
          status,
          dueDate,
          reminderLeadDays,
          reminderDismissed: false,
          assigneeUid: chosenMember.uid,
          assigneeName: chosenMember.displayName,
          createdByUid: currentUser.uid,
          createdByName: currentUser.displayName,
        });
      }
      closeModal();
    } finally {
      setSaving(false);
    }
  };

  const filteredTasks = tasks
    .filter((t) => (cadenceFilter === 'all' ? true : t.cadence === cadenceFilter))
    .filter((t) => (statusFilter === 'all' ? true : t.status === statusFilter))
    .filter((t) => (priorityFilter === 'all' ? true : t.priority === priorityFilter))
    .filter((t) => (assigneeFilter === 'all' ? true : t.assigneeUid === assigneeFilter))
    .filter((t) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.assigneeName.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const countsByCadence = {
    all: tasks.length,
    daily: tasks.filter((t) => t.cadence === 'daily').length,
    weekly: tasks.filter((t) => t.cadence === 'weekly').length,
    monthly: tasks.filter((t) => t.cadence === 'monthly').length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            HR Work Planner
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Schedule daily, weekly, and monthly HR deliverables with priorities, assignees, and automatic reminders.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add HR Task</span>
        </button>
      </div>

      {/* Cadence Segmented Tabs + Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'all', label: `All (${countsByCadence.all})` },
                { id: 'daily', label: `Daily (${countsByCadence.daily})` },
                { id: 'weekly', label: `Weekly (${countsByCadence.weekly})` },
                { id: 'monthly', label: `Monthly (${countsByCadence.monthly})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCadenceFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                  cadenceFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 flex-1 sm:flex-initial justify-end">
            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
              aria-label="Filter by task status"
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">All Statuses</option>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="review">In Review</option>
              <option value="done">Completed</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | PriorityLevel)}
              aria-label="Filter by priority"
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              aria-label="Filter by team member"
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">All Assignees</option>
              {directory.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Tasks Table */}
        {filteredTasks.length === 0 ? (
          <div className="py-12 text-center border-t border-slate-100">
            <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">
              No tasks match the current filter
            </p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Add a daily, weekly, or monthly task or clear filters to see everything.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Task</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-slate-100">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 pr-4">Task &amp; Category</th>
                  <th className="py-3 px-3">Cadence</th>
                  <th className="py-3 px-3">Priority</th>
                  <th className="py-3 px-3">Due &amp; Reminder</th>
                  <th className="py-3 px-3">Assignee</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTasks.map((task) => {
                  const diff = diffDaysFromToday(task.dueDate);
                  const isOverdue = task.status !== 'done' && diff < 0;
                  const isDueToday = task.status !== 'done' && diff === 0;
                  const canEditFull =
                    currentUser.role === 'manager' ||
                    (task.createdByUid === currentUser.uid && task.status !== 'done');
                  const canUpdateStatus =
                    canEditFull ||
                    (task.assigneeUid === currentUser.uid && task.status !== 'done');

                  return (
                    <tr key={task.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 pr-4 max-w-md">
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            disabled={!canUpdateStatus || task.status === 'done'}
                            onClick={() => updateTaskStatusOnly(task.id, 'done', true)}
                            title={task.status === 'done' ? 'Completed' : 'Mark task complete'}
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              task.status === 'done'
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 hover:border-slate-500 cursor-pointer'
                            }`}
                          >
                            {task.status === 'done' && <Check className="w-3 h-3" />}
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`font-medium ${
                                task.status === 'done'
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-900'
                              }`}
                            >
                              {task.title}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {task.category}
                              {task.description ? ` · ${task.description.slice(0, 75)}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-xs text-slate-600 capitalize whitespace-nowrap">
                        {task.cadence}
                      </td>

                      <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                        <span
                          className={`font-semibold capitalize ${
                            task.priority === 'urgent'
                              ? 'text-red-700'
                              : task.priority === 'high'
                              ? 'text-amber-700'
                              : task.priority === 'medium'
                              ? 'text-blue-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {task.priority}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-xs whitespace-nowrap tabular-nums">
                        <div className="flex items-center gap-1.5">
                          {isOverdue ? (
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          ) : isDueToday ? (
                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          ) : (
                            <Bell className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span
                            className={
                              isOverdue
                                ? 'text-red-700 font-semibold'
                                : isDueToday
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-700'
                            }
                          >
                            {formatShortDate(task.dueDate)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {task.reminderLeadDays === 0
                            ? 'Remind same day'
                            : `Remind ${task.reminderLeadDays}d prior`}
                        </p>
                      </td>

                      <td className="py-3.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                        {task.assigneeName}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <select
                          value={task.status}
                          disabled={!canUpdateStatus}
                          onChange={(e) =>
                            updateTaskStatusOnly(
                              task.id,
                              e.target.value as TaskStatus,
                              e.target.value === 'done' ? true : undefined
                            )
                          }
                          aria-label={`Status for ${task.title}`}
                          className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 disabled:opacity-60"
                        >
                          {Object.entries(STATUS_LABELS).map(([val, lbl]) => (
                            <option key={val} value={val}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canEditFull && (
                            <button
                              type="button"
                              onClick={() => openEditModal(task)}
                              title="Edit task"
                              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {(currentUser.role === 'manager' ||
                            (task.createdByUid === currentUser.uid && task.status !== 'done')) && (
                            <button
                              type="button"
                              onClick={() => deleteHrTask(task.id)}
                              title="Delete task"
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Task Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editingTask ? 'Edit HR Task' : 'Create HR Task'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Finalize interview scorecard & send offer letter"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description &amp; Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Context, deliverables, or compliance checklist..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cadence
                  </label>
                  <select
                    value={cadence}
                    onChange={(e) => setCadence(e.target.value as TaskCadence)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TaskCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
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
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white capitalize"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p.charAt(0).toUpperCase() + p.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Auto-Reminder
                  </label>
                  <select
                    value={reminderLeadDays}
                    onChange={(e) => setReminderLeadDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value={0}>Same day</option>
                    <option value={1}>1 day before</option>
                    <option value={2}>2 days before</option>
                    <option value={3}>3 days before</option>
                    <option value={7}>7 days before</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assign To
                  </label>
                  <select
                    value={assigneeUid}
                    onChange={(e) => setAssigneeUid(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {directory.length > 0 ? (
                      directory
                        .filter((m) => m.active)
                        .map((m) => (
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
                  {saving ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
