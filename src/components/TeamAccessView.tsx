import React, { useState } from 'react';
import { Plus, Shield, ShieldCheck, User, X } from 'lucide-react';
import {
  GENERATED_ASSETS,
  TeamMemberProfile,
  UserAccount,
  UserRole,
} from '../types/hr';
import {
  addRosterMember,
  toggleMemberActive,
  updateMemberRole,
} from '../services/hrService';
import { TeamAvatar } from './TeamAvatar';

interface TeamAccessViewProps {
  currentUser: UserAccount;
  directory: TeamMemberProfile[];
  userAccounts: UserAccount[];
  onEditProfile: () => void;
}

const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  manager: 'Full workspace access, team task assignment, hiring approvals, PDF reports & role administration.',
  member: 'Assigned HR tasks, owned recruitment candidates, onboarding plans & hiring request submission.',
  requester: 'Submit hiring requisition requests, view personal request status & assigned tasks.',
};

export function TeamAccessView({
  currentUser,
  directory,
  userAccounts,
  onEditProfile,
}: TeamAccessViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('People & HR');
  const [role, setRole] = useState<UserRole>('member');
  const [avatarChoice, setAvatarChoice] = useState<string>(GENERATED_ASSETS.avatarRecruiter);
  const [saving, setSaving] = useState(false);

  const isManager = currentUser.role === 'manager';

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !jobTitle.trim()) return;
    setSaving(true);
    try {
      await addRosterMember({
        displayName,
        jobTitle,
        department,
        role,
        avatarUrl: avatarChoice,
        active: true,
      });
      setDisplayName('');
      setJobTitle('');
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (member: TeamMemberProfile, newRole: UserRole) => {
    const hasUserDoc = userAccounts.some((u) => u.uid === member.uid);
    await updateMemberRole(member.uid, newRole, currentUser.uid, hasUserDoc);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Team &amp; User Access
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage HR team members, role-based access levels, and assignment availability.
          </p>
        </div>

        {isManager && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Team Member</span>
          </button>
        )}
      </div>

      {/* Role Access Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(
          [
            { key: 'manager', title: 'HR Manager', icon: ShieldCheck },
            { key: 'member', title: 'HR Team Member', icon: User },
            { key: 'requester', title: 'Hiring Requester', icon: Shield },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const count = directory.filter((m) => m.role === item.key && m.active).length;
          return (
            <div
              key={item.key}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Icon className="w-4 h-4 text-blue-700" />
                  <span>{item.title}</span>
                </div>
                <span className="text-xs font-mono tabular-nums font-semibold text-slate-500">
                  {count} active
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {ROLE_DESCRIPTIONS[item.key]}
              </p>
            </div>
          );
        })}
      </div>

      {/* Team Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Workspace Directory ({directory.length})
          </h2>
          {!isManager && (
            <span className="text-xs text-slate-500">
              Only HR Managers can modify user roles
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 pr-4">Member</th>
                <th className="py-3 px-3">Department</th>
                <th className="py-3 px-3">Account Email</th>
                <th className="py-3 px-3">Access Role</th>
                <th className="py-3 pl-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {directory.map((member) => {
                const matchedAccount = userAccounts.find((u) => u.uid === member.uid);
                const isSelf = member.uid === currentUser.uid;
                return (
                  <tr key={member.uid} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <TeamAvatar src={member.avatarUrl} name={member.displayName} sizeClass="w-9 h-9" />
                        <div>
                          <p className="font-medium text-slate-900">
                            {member.displayName}
                            {isSelf && (
                              <span className="ml-2 text-xs text-blue-700 font-normal">
                                (You)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">{member.jobTitle}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-xs text-slate-600">
                      {member.department}
                    </td>

                    <td className="py-3.5 px-3 text-xs text-slate-500 font-mono">
                      {matchedAccount?.email || 'Directory assignee'}
                    </td>

                    <td className="py-3.5 px-3">
                      {isManager && !isSelf ? (
                        <select
                          value={member.role}
                          onChange={(e) =>
                            handleRoleChange(member, e.target.value as UserRole)
                          }
                          aria-label={`Role for ${member.displayName}`}
                          className="px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800"
                        >
                          <option value="manager">Manager</option>
                          <option value="member">Team Member</option>
                          <option value="requester">Hiring Requester</option>
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-slate-700 capitalize">
                          {member.role}
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 pl-3 text-right">
                      {isSelf ? (
                        <button
                          type="button"
                          onClick={onEditProfile}
                          className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                        >
                          Edit Profile
                        </button>
                      ) : isManager ? (
                        <button
                          type="button"
                          onClick={() => toggleMemberActive(member.uid, !member.active)}
                          className={`text-xs font-medium cursor-pointer ${
                            member.active
                              ? 'text-emerald-700 hover:text-emerald-800'
                              : 'text-slate-400 hover:text-slate-600'
                          }`}
                        >
                          {member.active ? 'Active' : 'Inactive'}
                        </button>
                      ) : (
                        <span
                          className={`text-xs font-medium ${
                            member.active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {member.active ? 'Active' : 'Inactive'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Team Member Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Add HR Team Member
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddMember} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Priya Nair"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Job Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g., HR Generalist"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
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
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Access Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="member">HR Team Member</option>
                  <option value="manager">HR Manager</option>
                  <option value="requester">Hiring Requester</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Profile Portrait
                </label>
                <div className="flex items-center gap-3">
                  {[
                    GENERATED_ASSETS.avatarManager,
                    GENERATED_ASSETS.avatarRecruiter,
                    GENERATED_ASSETS.avatarOnboarding,
                  ].map((url) => (
                    <button
                      key={url}
                      type="button"
                      onClick={() => setAvatarChoice(url)}
                      className={`p-0.5 rounded-full border-2 cursor-pointer ${
                        avatarChoice === url ? 'border-blue-700' : 'border-transparent'
                      }`}
                    >
                      <img
                        src={url}
                        alt="Team portrait choice"
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover"
                      />
                    </button>
                  ))}
                </div>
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
                  {saving ? 'Adding...' : 'Add to Directory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
