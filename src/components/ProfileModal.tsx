import React, { useEffect, useRef, useState } from 'react';
import { Camera, Upload, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  GENERATED_ASSETS,
  UserAccount,
} from '../types/hr';
import { updateOwnProfile } from '../services/hrService';
import { TeamAvatar } from './TeamAvatar';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  currentAvatarUrl: string;
  googlePhotoUrl: string | null;
  onProfileUpdated: (updated: {
    displayName: string;
    jobTitle: string;
    department: string;
    avatarUrl: string;
  }) => void;
}

async function compressImageFileToDataUrl(file: File, maxChars: number): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image file.'));
      el.src = objectUrl;
    });

    const attempts: { size: number; quality: number }[] = [
      { size: 140, quality: 0.78 },
      { size: 120, quality: 0.72 },
      { size: 96, quality: 0.65 },
      { size: 80, quality: 0.55 },
    ];

    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

    for (const attempt of attempts) {
      const canvas = document.createElement('canvas');
      canvas.width = attempt.size;
      canvas.height = attempt.size;
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, attempt.size, attempt.size);
      const dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      if (dataUrl.length <= maxChars) {
        return dataUrl;
      }
    }

    throw new Error('Selected photo is too complex to fit profile storage limits. Try another photo.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ProfileModal({
  open,
  onClose,
  currentUser,
  currentAvatarUrl,
  googlePhotoUrl,
  onProfileUpdated,
}: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [jobTitle, setJobTitle] = useState(currentUser.jobTitle);
  const [department, setDepartment] = useState(currentUser.department);
  const [avatarUrl, setAvatarUrl] = useState(currentAvatarUrl);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDisplayName(currentUser.displayName);
    setJobTitle(currentUser.jobTitle);
    setDepartment(currentUser.department);
    setAvatarUrl(currentAvatarUrl);
    setCustomUrlInput(
      currentAvatarUrl.startsWith('http') ? currentAvatarUrl : ''
    );
    setErrorMsg(null);
  }, [open, currentUser, currentAvatarUrl]);

  if (!open) return null;

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a PNG, JPG, or WebP image file.');
      return;
    }

    setErrorMsg(null);
    setProcessingPhoto(true);
    try {
      const compressed = await compressImageFileToDataUrl(file, FIELD_LIMITS.AVATAR_MAX - 200);
      setAvatarUrl(compressed);
      setCustomUrlInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleApplyUrl = () => {
    const trimmed = customUrlInput.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://') && !trimmed.startsWith('/')) {
      setErrorMsg('Photo URL must begin with https:// or http://.');
      return;
    }
    if (trimmed.length > FIELD_LIMITS.AVATAR_MAX) {
      setErrorMsg('Photo URL is too long.');
      return;
    }
    setErrorMsg(null);
    setAvatarUrl(trimmed);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !jobTitle.trim() || !department.trim()) {
      setErrorMsg('Full name, job title, and department are required.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      const updated = await updateOwnProfile(currentUser.uid, {
        displayName,
        jobTitle,
        department,
        avatarUrl,
      });
      onProfileUpdated(updated);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const roleLabel =
    currentUser.role === 'manager'
      ? 'HR Manager'
      : currentUser.role === 'requester'
      ? 'Hiring Requester'
      : 'HR Team Member';

  const presets = [
    { label: 'Executive', url: GENERATED_ASSETS.avatarManager },
    { label: 'Recruiter', url: GENERATED_ASSETS.avatarRecruiter },
    { label: 'People Ops', url: GENERATED_ASSETS.avatarOnboarding },
    ...(googlePhotoUrl && googlePhotoUrl.length <= FIELD_LIMITS.AVATAR_MAX
      ? [{ label: 'Google Account', url: googlePhotoUrl }]
      : []),
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Edit Profile &amp; Photo
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {currentUser.email} · {roleLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Photo Picker Section */}
          <div className="space-y-3 pb-4 border-b border-slate-100">
            <label className="block text-xs font-medium text-slate-700">
              Profile Photo
            </label>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="relative shrink-0 self-start sm:self-auto">
                <TeamAvatar
                  src={avatarUrl}
                  name={displayName || currentUser.displayName}
                  sizeClass="w-16 h-16"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload new photo"
                  className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center border-2 border-white hover:bg-slate-800 cursor-pointer"
                >
                  <Camera className="w-3 h-3" />
                </button>
              </div>

              <div className="flex-1 space-y-2.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={processingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{processingPhoto ? 'Processing...' : 'Upload Photo'}</span>
                  </button>

                  {presets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setAvatarUrl(preset.url);
                        setCustomUrlInput(preset.url.startsWith('http') ? preset.url : '');
                      }}
                      title={`Use ${preset.label} portrait`}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        avatarUrl === preset.url
                          ? 'border-blue-600 bg-blue-50 text-blue-800 font-medium'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 rounded-full object-cover"
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={customUrlInput}
                    onChange={(e) => setCustomUrlInput(e.target.value)}
                    placeholder="Or paste an image URL (https://...)"
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={handleApplyUrl}
                    disabled={!customUrlInput.trim()}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Use URL
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Profile Details */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.NAME_MAX}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your full name"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
                  maxLength={FIELD_LIMITS.JOB_TITLE_MAX}
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g., HR Director"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.DEPT_MAX}
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g., People & HR"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || processingPhoto}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
