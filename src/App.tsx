import { useEffect, useRef, useState } from 'react';
import { getRedirectResult, GoogleAuthProvider, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Bell,
  BellOff,
  BellRing,
  Briefcase,
  CalendarCheck2,
  ClipboardList,
  FileDown,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Pencil,
  Plus,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  clearSheetsAccessToken,
  db,
  handleFirestoreError,
  OperationType,
  setSheetsAccessToken,
} from './firebase';
import {
  CandidateRecord,
  ChatChannel,
  GENERATED_ASSETS,
  HiringRequest,
  HrTask,
  OnboardingPlan,
  TeamMemberProfile,
  UserAccount,
} from './types/hr';
import {
  checkWorkspaceSeeded,
  ensureDefaultChatChannels,
  ensureUserProvisioned,
  seedInitialWorkspace,
} from './services/hrService';
import { computeActiveReminders } from './utils/reminders';
import {
  ChatSoundSettings,
  getChatSoundSettings,
  playChatChime,
  saveChatSoundSettings,
  unlockChatAudio,
} from './utils/sound';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView, WorkspaceTab } from './components/DashboardView';
import { TaskPlannerView } from './components/TaskPlannerView';
import { RecruitmentView } from './components/RecruitmentView';
import { OnboardingView } from './components/OnboardingView';
import { HiringRequestsView } from './components/HiringRequestsView';
import { TeamAccessView } from './components/TeamAccessView';
import { PendingChatAlert, TeamChatView } from './components/TeamChatView';
import { RemindersDrawer } from './components/RemindersDrawer';
import { PdfExportModal } from './components/PdfExportModal';
import { ProfileModal } from './components/ProfileModal';
import { TeamAvatar } from './components/TeamAvatar';
import { GoogleSheetSyncModal, SheetSyncMode } from './components/GoogleSheetSyncModal';

const NAV_ITEMS: {
  id: WorkspaceTab;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'planner', label: 'Work Planner', icon: CalendarCheck2 },
  { id: 'recruitment', label: 'Recruitment', icon: Briefcase },
  { id: 'onboarding', label: 'Onboarding', icon: UserCheck },
  { id: 'hiring_requests', label: 'Hiring Requests', icon: ClipboardList },
  { id: 'team', label: 'Team & Access', icon: Users },
  { id: 'chat', label: 'Team Chat', icon: MessageSquare },
];

function mergeById<T extends { id: string }>(a: T[], b: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of a) map.set(item.id, item);
  for (const item of b) map.set(item.id, item);
  return Array.from(map.values());
}

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [googlePhotoUrl, setGooglePhotoUrl] = useState<string | null>(null);
  const [authError, setAuthError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [sheetSyncOpen, setSheetSyncOpen] = useState(false);
  const [sheetSyncMode, setSheetSyncMode] = useState<SheetSyncMode>('recruitment');

  const [tasks, setTasks] = useState<HrTask[]>([]);
  const [candidates, setCandidates] = useState<CandidateRecord[]>([]);
  const [onboardingPlans, setOnboardingPlans] = useState<OnboardingPlan[]>([]);
  const [hiringRequests, setHiringRequests] = useState<HiringRequest[]>([]);
  const [directory, setDirectory] = useState<TeamMemberProfile[]>([]);
  const [userAccounts, setUserAccounts] = useState<UserAccount[]>([]);
  const [chatChannels, setChatChannels] = useState<ChatChannel[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string>('hr_team');
  const [unreadByChannel, setUnreadByChannel] = useState<Record<string, number>>({});
  const [soundSettings, setSoundSettings] = useState<ChatSoundSettings>(() =>
    getChatSoundSettings()
  );
  const [pendingAlerts, setPendingAlerts] = useState<Record<string, PendingChatAlert>>({});
  const [instanceSilenced, setInstanceSilenced] = useState(false);

  const activeTabRef = useRef<WorkspaceTab>(activeTab);
  const activeChannelIdRef = useRef<string>(activeChannelId);
  const channelsInitRef = useRef<boolean>(false);
  const channelUpdatedMsRef = useRef<Record<string, number>>({});
  const currentUserNameRef = useRef<string>('');
  const soundSettingsRef = useRef<ChatSoundSettings>(soundSettings);
  const directoryRef = useRef<TeamMemberProfile[]>(directory);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    activeChannelIdRef.current = activeChannelId;
  }, [activeChannelId]);

  useEffect(() => {
    currentUserNameRef.current = currentUser?.displayName || '';
  }, [currentUser?.displayName]);

  useEffect(() => {
    soundSettingsRef.current = soundSettings;
  }, [soundSettings]);

  useEffect(() => {
    directoryRef.current = directory;
  }, [directory]);

  useEffect(() => {
    const unlock = () => {
      void unlockChatAudio();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const [canSeedSample, setCanSeedSample] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [prefillNewHire, setPrefillNewHire] = useState<{
    employeeName: string;
    roleTitle: string;
    department: string;
  } | null>(null);

  if (authError) {
    throw authError;
  }

  // Auth Readiness Gate
  useEffect(() => {
    void getRedirectResult(auth)
      .then((result) => {
        if (result) {
          const cred = GoogleAuthProvider.credentialFromResult(result);
          if (cred?.accessToken) {
            setSheetsAccessToken(cred.accessToken);
          }
        }
      })
      .catch((err) => {
        console.error('Redirect sign-in error:', err);
      });
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        clearSheetsAccessToken();
        setCurrentUser(null);
        setGooglePhotoUrl(null);
        channelsInitRef.current = false;
        channelUpdatedMsRef.current = {};
        setPendingAlerts({});
        setInstanceSilenced(false);
        setAuthReady(true);
        return;
      }
      try {
        setGooglePhotoUrl(fbUser.photoURL || null);
        const profile = await ensureUserProvisioned(fbUser);
        setCurrentUser(profile);
        await ensureDefaultChatChannels(profile);
        if (profile.role === 'manager') {
          const seeded = await checkWorkspaceSeeded();
          setCanSeedSample(!seeded);
        } else {
          setCanSeedSample(false);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const uid = currentUser?.uid;
  const role = currentUser?.role;

  useEffect(() => {
    if (currentUser && currentUser.role !== 'manager') {
      setUserAccounts([currentUser]);
    }
  }, [currentUser]);

  // Scoped Firestore listeners (only after authReady & valid user)
  useEffect(() => {
    if (!authReady || !uid || !role) return;

    const unsubscribers: (() => void)[] = [];
    const isManager = role === 'manager';

    // 1. Directory
    const dirQuery = isManager
      ? query(collection(db, 'directory'), limit(100))
      : query(collection(db, 'directory'), where('active', '==', true), limit(100));
    unsubscribers.push(
      onSnapshot(
        dirQuery,
        (snap) => {
          setDirectory(snap.docs.map((d) => d.data() as TeamMemberProfile));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'directory');
          } catch (wrapped) {
            setAuthError(wrapped as Error);
          }
        }
      )
    );

    // 2. Users (managers list all)
    if (isManager) {
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'users'), limit(100)),
          (snap) => {
            setUserAccounts(snap.docs.map((d) => d.data() as UserAccount));
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'users');
            } catch (wrapped) {
              setAuthError(wrapped as Error);
            }
          }
        )
      );
    }

    // 3. HR Tasks
    if (isManager) {
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'hr_tasks'), limit(150)),
          (snap) => {
            setTasks(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HrTask, 'id'>) }))
            );
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'hr_tasks');
            } catch (wrapped) {
              setAuthError(wrapped as Error);
            }
          }
        )
      );
    } else {
      let assignedList: HrTask[] = [];
      let createdList: HrTask[] = [];
      unsubscribers.push(
        onSnapshot(
          query(
            collection(db, 'hr_tasks'),
            where('assigneeUid', '==', uid),
            limit(100)
          ),
          (snap) => {
            assignedList = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<HrTask, 'id'>),
            }));
            setTasks(mergeById(assignedList, createdList));
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'hr_tasks');
            } catch (wrapped) {
              setAuthError(wrapped as Error);
            }
          }
        )
      );
      unsubscribers.push(
        onSnapshot(
          query(
            collection(db, 'hr_tasks'),
            where('createdByUid', '==', uid),
            limit(100)
          ),
          (snap) => {
            createdList = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<HrTask, 'id'>),
            }));
            setTasks(mergeById(assignedList, createdList));
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'hr_tasks');
            } catch (wrapped) {
              setAuthError(wrapped as Error);
            }
          }
        )
      );
    }

    // 4. Candidates
    if (isManager) {
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'candidates'), limit(150)),
          (snap) => {
            setCandidates(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<CandidateRecord, 'id'>),
              }))
            );
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'candidates');
            } catch (wrapped) {
              setAuthError(wrapped as Error);
            }
          }
        )
      );
    } else {
      let recList: CandidateRecord[] = [];
      let ownList: CandidateRecord[] = [];
      unsubscribers.push(
        onSnapshot(
          query(
            collection(db, 'candidates'),
            where('recruiterUid', '==', uid),
            limit(100)
          ),
          (snap) => {
            recList = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CandidateRecord, 'id'>),
            }));
            setCandidates(mergeById(recList, ownList));
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'candidates');
            } catch (wrapped) {
              setAuthError(wrapped as Error);
            }
          }
        )
      );
      unsubscribers.push(
        onSnapshot(
          query(
            collection(db, 'candidates'),
            where('createdByUid', '==', uid),
            limit(100)
          ),
          (snap) => {
            ownList = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CandidateRecord, 'id'>),
            }));
            setCandidates(mergeById(recList, ownList));
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'candidates');
            } catch (wrapped) {
              setAuthError(wrapped as Error);
            }
          }
        )
      );
    }

    // 5. Onboarding Plans
    if (isManager) {
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'onboarding_plans'), limit(100)),
          (snap) => {
            setOnboardingPlans(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<OnboardingPlan, 'id'>),
              }))
            );
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'onboarding_plans');
            } catch (wrapped) {
              setAuthError(wrapped as Error);
            }
          }
        )
      );
    } else {
      let ownedPlans: OnboardingPlan[] = [];
      let createdPlans: OnboardingPlan[] = [];
      unsubscribers.push(
        onSnapshot(
          query(
            collection(db, 'onboarding_plans'),
            where('ownerUid', '==', uid),
            limit(100)
          ),
          (snap) => {
            ownedPlans = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<OnboardingPlan, 'id'>),
            }));
            setOnboardingPlans(mergeById(ownedPlans, createdPlans));
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'onboarding_plans');
            } catch (wrapped) {
              setAuthError(wrapped as Error);
            }
          }
        )
      );
      unsubscribers.push(
        onSnapshot(
          query(
            collection(db, 'onboarding_plans'),
            where('createdByUid', '==', uid),
            limit(100)
          ),
          (snap) => {
            createdPlans = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<OnboardingPlan, 'id'>),
            }));
            setOnboardingPlans(mergeById(ownedPlans, createdPlans));
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'onboarding_plans');
            } catch (wrapped) {
              setAuthError(wrapped as Error);
            }
          }
        )
      );
    }

    // 6. Hiring Requests
    const reqQuery = isManager
      ? query(collection(db, 'hiring_requests'), limit(100))
      : query(
          collection(db, 'hiring_requests'),
          where('requesterUid', '==', uid),
          limit(100)
        );
    unsubscribers.push(
      onSnapshot(
        reqQuery,
        (snap) => {
          setHiringRequests(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<HiringRequest, 'id'>),
            }))
          );
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'hiring_requests');
          } catch (wrapped) {
            setAuthError(wrapped as Error);
          }
        }
      )
    );

    // 7. Team Chat Channels & Real-Time Sound Alerts
    let teamChannelsList: ChatChannel[] = [];
    let dmChannelsList: ChatChannel[] = [];

    const handleChannelSnapshots = (merged: ChatChannel[]) => {
      setChatChannels(merged);

      const getUpdatedMs = (ch: ChatChannel) => {
        const ts = ch.updatedAt as { toMillis?: () => number } | undefined;
        return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
      };

      if (!channelsInitRef.current) {
        if (merged.length > 0) {
          for (const ch of merged) {
            channelUpdatedMsRef.current[ch.channelId] = getUpdatedMs(ch);
          }
          channelsInitRef.current = true;
        }
        return;
      }

      const newAlerts: PendingChatAlert[] = [];
      const newUnreads: string[] = [];

      for (const ch of merged) {
        const nextMs = getUpdatedMs(ch);
        const prevMs = channelUpdatedMsRef.current[ch.channelId] || 0;
        if (nextMs > prevMs && ch.lastMessagePreview) {
          channelUpdatedMsRef.current[ch.channelId] = nextMs;
          if (ch.lastSenderName && ch.lastSenderName !== currentUserNameRef.current) {
            let channelTitle = ch.title;
            if (ch.type === 'dm') {
              const peerUid = ch.participantUids.find((p) => p !== uid);
              const peer = directoryRef.current.find((m) => m.uid === peerUid);
              if (peer) channelTitle = peer.displayName;
            }
            newAlerts.push({
              channelId: ch.channelId,
              channelTitle,
              senderName: ch.lastSenderName,
              preview: ch.lastMessagePreview,
            });
            if (
              activeTabRef.current !== 'chat' ||
              activeChannelIdRef.current !== ch.channelId
            ) {
              newUnreads.push(ch.channelId);
            }
          }
        }
      }

      if (newAlerts.length > 0) {
        if (soundSettingsRef.current.enabled) {
          void playChatChime();
        }
        if (soundSettingsRef.current.alertMode === 'repeat_until_reply') {
          setPendingAlerts((prev) => {
            const next = { ...prev };
            for (const alert of newAlerts) {
              next[alert.channelId] = alert;
            }
            return next;
          });
          setInstanceSilenced(false);
        }
      }
      if (newUnreads.length > 0) {
        setUnreadByChannel((prev) => {
          const next = { ...prev };
          for (const id of newUnreads) {
            next[id] = (next[id] || 0) + 1;
          }
          return next;
        });
      }
    };

    const mergeChannels = (a: ChatChannel[], b: ChatChannel[]) => {
      const map = new Map<string, ChatChannel>();
      for (const ch of a) map.set(ch.channelId, ch);
      for (const ch of b) map.set(ch.channelId, ch);
      return Array.from(map.values());
    };

    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'chat_channels'), where('type', '==', 'team'), limit(20)),
        (snap) => {
          teamChannelsList = snap.docs.map((d) => d.data() as ChatChannel);
          handleChannelSnapshots(mergeChannels(teamChannelsList, dmChannelsList));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'chat_channels');
          } catch (wrapped) {
            setAuthError(wrapped as Error);
          }
        }
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(
          collection(db, 'chat_channels'),
          where('participantUids', 'array-contains', uid),
          limit(50)
        ),
        (snap) => {
          dmChannelsList = snap.docs.map((d) => d.data() as ChatChannel);
          handleChannelSnapshots(mergeChannels(teamChannelsList, dmChannelsList));
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'chat_channels');
          } catch (wrapped) {
            setAuthError(wrapped as Error);
          }
        }
      )
    );

    return () => {
      for (const unsub of unsubscribers) unsub();
    };
  }, [authReady, uid, role]);

  const pendingAlertList = Object.values(pendingAlerts);
  const isRinging =
    Boolean(currentUser) &&
    soundSettings.enabled &&
    soundSettings.alertMode === 'repeat_until_reply' &&
    pendingAlertList.length > 0 &&
    !instanceSilenced;

  useEffect(() => {
    if (!isRinging) return;
    const timer = window.setInterval(() => {
      void playChatChime();
    }, soundSettings.repeatIntervalMs);
    return () => window.clearInterval(timer);
  }, [isRinging, soundSettings.repeatIntervalMs]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="space-y-3 text-center">
          <div className="w-8 h-8 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">
            Loading StudyMEDIC HR Planner workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthScreen />;
  }

  const activeReminders = computeActiveReminders(tasks);
  const totalUnreadChat = Object.values(unreadByChannel).reduce((a, b) => a + b, 0);
  const currentNavLabel =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label || 'Dashboard';

  const myDirectoryEntry = directory.find((m) => m.uid === currentUser.uid);
  const currentAvatarUrl =
    myDirectoryEntry?.avatarUrl ||
    (currentUser.role === 'manager'
      ? GENERATED_ASSETS.avatarManager
      : GENERATED_ASSETS.avatarOnboarding);

  const handleUpdateSoundSettings = (next: ChatSoundSettings) => {
    setSoundSettings(next);
    saveChatSoundSettings(next);
    if (!next.enabled || next.alertMode === 'single') {
      setInstanceSilenced(true);
    }
  };

  const handleSilenceInstance = () => {
    setInstanceSilenced(true);
  };

  const handleReplySent = (channelId: string) => {
    setPendingAlerts((prev) => {
      if (!prev[channelId]) return prev;
      const next = { ...prev };
      delete next[channelId];
      return next;
    });
  };

  const handleSelectChatChannel = (channelId: string) => {
    setActiveChannelId(channelId);
    setUnreadByChannel((prev) => {
      if (!prev[channelId]) return prev;
      const next = { ...prev };
      delete next[channelId];
      return next;
    });
  };

  const handleSeedSample = async () => {
    setSeeding(true);
    try {
      await seedInitialWorkspace(currentUser);
      setCanSeedSample(false);
    } finally {
      setSeeding(false);
    }
  };

  const handleOpenNewTask = () => {
    setActiveTab('planner');
    setTaskModalOpen(true);
  };

  const handleStartOnboardingFromCandidate = (cand: CandidateRecord) => {
    setPrefillNewHire({
      employeeName: cand.candidateName,
      roleTitle: cand.roleTitle,
      department: cand.department,
    });
    setActiveTab('onboarding');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between">
        <span className="text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0">
          StudyMEDIC HR Planner
        </span>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                void unlockChatAudio();
                setActiveTab(item.id);
                if (item.id === 'chat') {
                  setUnreadByChannel((prev) => {
                    if (!prev[activeChannelId]) return prev;
                    const next = { ...prev };
                    delete next[activeChannelId];
                    return next;
                  });
                }
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'planner' && activeReminders.length > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    isActive ? 'text-amber-300' : 'text-amber-700 font-semibold'
                  }`}
                >
                  {activeReminders.length}
                </span>
              )}
              {item.id === 'chat' && totalUnreadChat > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    isActive ? 'text-blue-300' : 'text-blue-700 font-semibold'
                  }`}
                >
                  {totalUnreadChat}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          <TeamAvatar
            src={currentAvatarUrl}
            name={currentUser.displayName}
            sizeClass="w-9 h-9"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {currentUser.displayName}
            </p>
            <p className="text-xs text-slate-500 truncate capitalize">
              {currentUser.role === 'manager'
                ? 'HR Manager'
                : currentUser.role === 'requester'
                ? 'Hiring Requester'
                : 'HR Team Member'}{' '}
              · {currentUser.department}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setProfileModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Profile</span>
          </button>

          <button
            type="button"
            onClick={() => signOut(auth)}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-900/40 flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div className="flex-1" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-medium text-slate-700">Workspace</span>
              <span>/</span>
              <span className="font-semibold text-slate-900">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setRemindersOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-amber-600" />
              <span className="hidden sm:inline">Reminders</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {activeReminders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPdfModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>

            <button
              type="button"
              onClick={handleOpenNewTask}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Quick Task</span>
            </button>
          </div>
        </header>

        {isRinging && pendingAlertList.length > 0 && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <BellRing className="w-4 h-4 text-amber-700 shrink-0" />
              <p className="text-xs text-amber-950 truncate">
                <span className="font-semibold">{pendingAlertList[0].senderName}</span>
                <span> in </span>
                <span className="font-semibold">{pendingAlertList[0].channelTitle}</span>
                <span>: &ldquo;{pendingAlertList[0].preview}&rdquo;</span>
                {pendingAlertList.length > 1 && (
                  <span className="text-amber-700 font-medium">
                    {' '}
                    (+{pendingAlertList.length - 1} more)
                  </span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  void unlockChatAudio();
                  handleSelectChatChannel(pendingAlertList[0].channelId);
                  setActiveTab('chat');
                }}
                className="px-3 py-1 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                Open &amp; Reply
              </button>
              <button
                type="button"
                onClick={handleSilenceInstance}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 transition-colors whitespace-nowrap cursor-pointer"
              >
                <BellOff className="w-3.5 h-3.5" />
                <span>Silence</span>
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              currentUser={currentUser}
              tasks={tasks}
              candidates={candidates}
              onboardingPlans={onboardingPlans}
              hiringRequests={hiringRequests}
              directory={directory}
              canSeedSample={canSeedSample}
              seeding={seeding}
              onSeedSample={handleSeedSample}
              onNavigate={setActiveTab}
              onOpenNewTask={handleOpenNewTask}
              onOpenPdfModal={() => setPdfModalOpen(true)}
              onOpenReminders={() => setRemindersOpen(true)}
            />
          )}

          {activeTab === 'planner' && (
            <TaskPlannerView
              currentUser={currentUser}
              tasks={tasks}
              directory={directory}
              externalModalOpen={taskModalOpen}
              onCloseExternalModal={() => setTaskModalOpen(false)}
              onOpenExternalModal={() => setTaskModalOpen(true)}
            />
          )}

          {activeTab === 'recruitment' && (
            <RecruitmentView
              currentUser={currentUser}
              candidates={candidates}
              directory={directory}
              onStartOnboardingFromCandidate={handleStartOnboardingFromCandidate}
              onOpenSheetSync={() => {
                setSheetSyncMode('recruitment');
                setSheetSyncOpen(true);
              }}
            />
          )}

          {activeTab === 'onboarding' && (
            <OnboardingView
              currentUser={currentUser}
              plans={onboardingPlans}
              directory={directory}
              prefillNewHire={prefillNewHire}
              onClearPrefill={() => setPrefillNewHire(null)}
            />
          )}

          {activeTab === 'hiring_requests' && (
            <HiringRequestsView
              currentUser={currentUser}
              requests={hiringRequests}
              onNavigateToRecruitment={() => setActiveTab('recruitment')}
              onOpenSheetSync={() => {
                setSheetSyncMode('hiring_requests');
                setSheetSyncOpen(true);
              }}
            />
          )}

          {activeTab === 'team' && (
            <TeamAccessView
              currentUser={currentUser}
              directory={directory}
              userAccounts={userAccounts}
              onEditProfile={() => setProfileModalOpen(true)}
            />
          )}

          {activeTab === 'chat' && (
            <TeamChatView
              currentUser={currentUser}
              directory={directory}
              channels={chatChannels}
              activeChannelId={activeChannelId}
              onSelectChannel={handleSelectChatChannel}
              unreadByChannel={unreadByChannel}
              soundSettings={soundSettings}
              onUpdateSoundSettings={handleUpdateSoundSettings}
              pendingAlerts={pendingAlertList}
              isRinging={isRinging}
              onSilenceInstance={handleSilenceInstance}
              onReplySent={handleReplySent}
            />
          )}
        </main>
      </div>

      <RemindersDrawer
        open={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        tasks={tasks}
        currentUser={currentUser}
      />

      <PdfExportModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        currentUser={currentUser}
        tasks={tasks}
        candidates={candidates}
        onboardingPlans={onboardingPlans}
        hiringRequests={hiringRequests}
      />

      <ProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        currentUser={currentUser}
        currentAvatarUrl={currentAvatarUrl}
        googlePhotoUrl={googlePhotoUrl}
        onProfileUpdated={(updated) => {
          setCurrentUser((prev) =>
            prev
              ? {
                  ...prev,
                  displayName: updated.displayName,
                  jobTitle: updated.jobTitle,
                  department: updated.department,
                }
              : prev
          );
        }}
      />

      <GoogleSheetSyncModal
        open={sheetSyncOpen}
        onClose={() => setSheetSyncOpen(false)}
        initialMode={sheetSyncMode}
        currentUser={currentUser}
        existingCandidates={candidates}
        existingRequests={hiringRequests}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
