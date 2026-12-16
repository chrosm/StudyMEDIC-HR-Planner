import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  RefreshCw,
  SlidersHorizontal,
  Unlink,
  X,
} from 'lucide-react';
import { connectGoogleSheets, getSheetsAccessToken } from '../firebase';
import { CandidateRecord, HiringRequest, UserAccount } from '../types/hr';
import { createCandidate, createHiringRequest } from '../services/hrService';
import {
  autoDetectCandidateMapping,
  autoDetectHiringMapping,
  buildCandidateFromRow,
  buildHiringRequestFromRow,
  CandidateColumnMap,
  clearLinkedSheetConfig,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  fetchSheetTabRows,
  HiringColumnMap,
  LinkedSheetConfig,
  loadLinkedSheetConfig,
  saveLinkedSheetConfig,
  SheetsAuthError,
  SheetTableData,
  SpreadsheetMetadata,
} from '../services/sheetsService';

export type SheetSyncMode = 'recruitment' | 'hiring_requests';

interface GoogleSheetSyncModalProps {
  open: boolean;
  onClose: () => void;
  initialMode: SheetSyncMode;
  currentUser: UserAccount;
  existingCandidates: CandidateRecord[];
  existingRequests: HiringRequest[];
}

export function GoogleSheetSyncModal({
  open,
  onClose,
  initialMode,
  currentUser,
  existingCandidates,
  existingRequests,
}: GoogleSheetSyncModalProps) {
  const [mode, setMode] = useState<SheetSyncMode>(initialMode);
  const [sheetUrlInput, setSheetUrlInput] = useState('');
  const [linkedConfig, setLinkedConfig] = useState<LinkedSheetConfig | null>(null);
  const [metadata, setMetadata] = useState<SpreadsheetMetadata | null>(null);
  const [selectedTab, setSelectedTab] = useState('');
  const [tableData, setTableData] = useState<SheetTableData | null>(null);

  const [candMap, setCandMap] = useState<CandidateColumnMap | null>(null);
  const [hireMap, setHireMap] = useState<HiringColumnMap | null>(null);
  const [showMapper, setShowMapper] = useState(false);

  const [selectedRows, setSelectedRows] = useState<Record<number, boolean>>({});
  const [needsConnect, setNeedsConnect] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setErrorMsg(null);
    setSuccessMsg(null);

    const saved = loadLinkedSheetConfig(currentUser.uid);
    setLinkedConfig(saved);
    if (saved) {
      setSheetUrlInput(saved.spreadsheetUrl);
      const preferredTab =
        initialMode === 'recruitment' ? saved.recruitmentSheetTitle : saved.hiringSheetTitle;
      setSelectedTab(preferredTab || '');
    } else {
      setSheetUrlInput('');
      setSelectedTab('');
    }
    setNeedsConnect(!getSheetsAccessToken());
  }, [open, initialMode, currentUser.uid]);

  const loadTabData = async (
    spreadsheetId: string,
    tabTitle: string,
    token: string,
    targetMode: SheetSyncMode
  ) => {
    const data = await fetchSheetTabRows(spreadsheetId, tabTitle, token);
    setTableData(data);

    if (targetMode === 'recruitment') {
      const detected = autoDetectCandidateMapping(data.headers);
      setCandMap(detected);
      const nextSelected: Record<number, boolean> = {};
      data.rows.forEach((row, idx) => {
        const mapped = buildCandidateFromRow(row, detected);
        const dup = existingCandidates.some(
          (c) =>
            c.candidateName.toLowerCase() === mapped.candidateName.toLowerCase() &&
            c.roleTitle.toLowerCase() === mapped.roleTitle.toLowerCase()
        );
        nextSelected[idx] = !dup;
      });
      setSelectedRows(nextSelected);
    } else {
      const detected = autoDetectHiringMapping(data.headers);
      setHireMap(detected);
      const nextSelected: Record<number, boolean> = {};
      data.rows.forEach((row, idx) => {
        const mapped = buildHiringRequestFromRow(row, detected);
        const dup = existingRequests.some(
          (r) =>
            r.roleTitle.toLowerCase() === mapped.roleTitle.toLowerCase() &&
            r.department.toLowerCase() === mapped.department.toLowerCase()
        );
        nextSelected[idx] = !dup;
      });
      setSelectedRows(nextSelected);
    }
  };

  const fetchWithToken = async (
    rawInput: string,
    token: string,
    targetMode: SheetSyncMode,
    overrideTab?: string
  ) => {
    const spreadsheetId = extractSpreadsheetId(rawInput);
    if (!spreadsheetId) {
      setErrorMsg('Please paste a valid Google Sheets URL or Spreadsheet ID.');
      return;
    }

    setLoadingSheet(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const meta = await fetchSpreadsheetMetadata(spreadsheetId, token);
      setMetadata(meta);
      if (meta.sheets.length === 0) {
        setTableData({ headers: [], rows: [] });
        setErrorMsg('This spreadsheet does not contain any readable tabs.');
        return;
      }

      const tabNames = meta.sheets.map((s) => s.title);
      const saved = loadLinkedSheetConfig(currentUser.uid);
      const savedTab =
        targetMode === 'recruitment'
          ? saved?.recruitmentSheetTitle
          : saved?.hiringSheetTitle;

      let chosenTab = overrideTab && tabNames.includes(overrideTab) ? overrideTab : '';
      if (!chosenTab && savedTab && tabNames.includes(savedTab)) {
        chosenTab = savedTab;
      }
      if (!chosenTab) {
        const guess = tabNames.find((name) => {
          const lower = name.toLowerCase();
          return targetMode === 'recruitment'
            ? lower.includes('recruit') || lower.includes('candidate') || lower.includes('pipeline')
            : lower.includes('hiring') || lower.includes('req') || lower.includes('opening');
        });
        chosenTab = guess || tabNames[0];
      }

      setSelectedTab(chosenTab);
      await loadTabData(spreadsheetId, chosenTab, token, targetMode);

      const nextConfig: LinkedSheetConfig = {
        spreadsheetUrl: rawInput.trim(),
        spreadsheetId,
        spreadsheetTitle: meta.title,
        recruitmentSheetTitle:
          targetMode === 'recruitment'
            ? chosenTab
            : saved?.recruitmentSheetTitle || tabNames[0],
        hiringSheetTitle:
          targetMode === 'hiring_requests'
            ? chosenTab
            : saved?.hiringSheetTitle || tabNames[0],
        lastSyncedAt: new Date().toISOString(),
      };
      saveLinkedSheetConfig(currentUser.uid, nextConfig);
      setLinkedConfig(nextConfig);
      setNeedsConnect(false);
    } catch (err) {
      if (err instanceof SheetsAuthError) {
        setNeedsConnect(true);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch Google Sheet.');
    } finally {
      setLoadingSheet(false);
    }
  };

  // Auto-load saved sheet when modal opens if token is already in memory
  useEffect(() => {
    if (!open) return;
    const saved = loadLinkedSheetConfig(currentUser.uid);
    const token = getSheetsAccessToken();
    if (saved && token) {
      void fetchWithToken(saved.spreadsheetUrl, token, initialMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleConnectAndFetch = async () => {
    setConnecting(true);
    setErrorMsg(null);
    try {
      const token = await connectGoogleSheets();
      setNeedsConnect(false);
      const targetUrl = sheetUrlInput.trim() || linkedConfig?.spreadsheetUrl || '';
      if (targetUrl) {
        await fetchWithToken(targetUrl, token, mode, selectedTab || undefined);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Google Sheets permission was cancelled or blocked.'
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleFetchClick = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const token = getSheetsAccessToken();
    if (!token) {
      setNeedsConnect(true);
      await handleConnectAndFetch();
      return;
    }
    await fetchWithToken(sheetUrlInput, token, mode);
  };

  const handleTabChange = async (newTab: string) => {
    setSelectedTab(newTab);
    const token = getSheetsAccessToken();
    if (!token || !metadata) {
      setNeedsConnect(true);
      return;
    }
    setLoadingSheet(true);
    setErrorMsg(null);
    try {
      await loadTabData(metadata.spreadsheetId, newTab, token, mode);
      if (linkedConfig) {
        const updated: LinkedSheetConfig = {
          ...linkedConfig,
          recruitmentSheetTitle:
            mode === 'recruitment' ? newTab : linkedConfig.recruitmentSheetTitle,
          hiringSheetTitle:
            mode === 'hiring_requests' ? newTab : linkedConfig.hiringSheetTitle,
        };
        saveLinkedSheetConfig(currentUser.uid, updated);
        setLinkedConfig(updated);
      }
    } catch (err) {
      if (err instanceof SheetsAuthError) setNeedsConnect(true);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to switch sheet tab.');
    } finally {
      setLoadingSheet(false);
    }
  };

  const handleModeSwitch = async (nextMode: SheetSyncMode) => {
    setMode(nextMode);
    setSuccessMsg(null);
    setErrorMsg(null);
    const token = getSheetsAccessToken();
    if (metadata && token) {
      const preferred =
        nextMode === 'recruitment'
          ? linkedConfig?.recruitmentSheetTitle
          : linkedConfig?.hiringSheetTitle;
      const tabToLoad =
        preferred && metadata.sheets.some((s) => s.title === preferred)
          ? preferred
          : selectedTab || metadata.sheets[0]?.title;
      if (tabToLoad) {
        setSelectedTab(tabToLoad);
        setLoadingSheet(true);
        try {
          await loadTabData(metadata.spreadsheetId, tabToLoad, token, nextMode);
        } catch (err) {
          if (err instanceof SheetsAuthError) setNeedsConnect(true);
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load tab.');
        } finally {
          setLoadingSheet(false);
        }
      }
    }
  };

  const handleUnlink = () => {
    clearLinkedSheetConfig(currentUser.uid);
    setLinkedConfig(null);
    setMetadata(null);
    setTableData(null);
    setSheetUrlInput('');
    setSelectedTab('');
    setSelectedRows({});
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const previewItems = useMemo(() => {
    if (!tableData) return [];
    if (mode === 'recruitment' && candMap) {
      return tableData.rows.map((row, idx) => {
        const mapped = buildCandidateFromRow(row, candMap);
        const isDuplicate = existingCandidates.some(
          (c) =>
            c.candidateName.toLowerCase() === mapped.candidateName.toLowerCase() &&
            c.roleTitle.toLowerCase() === mapped.roleTitle.toLowerCase()
        );
        return { idx, kind: 'recruitment' as const, mapped, isDuplicate };
      });
    }
    if (mode === 'hiring_requests' && hireMap) {
      return tableData.rows.map((row, idx) => {
        const mapped = buildHiringRequestFromRow(row, hireMap);
        const isDuplicate = existingRequests.some(
          (r) =>
            r.roleTitle.toLowerCase() === mapped.roleTitle.toLowerCase() &&
            r.department.toLowerCase() === mapped.department.toLowerCase()
        );
        return { idx, kind: 'hiring_requests' as const, mapped, isDuplicate };
      });
    }
    return [];
  }, [tableData, mode, candMap, hireMap, existingCandidates, existingRequests]);

  const selectedCount = previewItems.filter((item) => selectedRows[item.idx]).length;

  const handleImportSelected = async () => {
    const toImport = previewItems.filter((item) => selectedRows[item.idx]);
    if (toImport.length === 0 || importing) return;
    setImporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    let imported = 0;
    try {
      for (const item of toImport) {
        if (item.kind === 'recruitment') {
          await createCandidate({
            candidateName: item.mapped.candidateName,
            roleTitle: item.mapped.roleTitle,
            department: item.mapped.department,
            stage: item.mapped.stage,
            priority: item.mapped.priority,
            source: item.mapped.source,
            targetDate: item.mapped.targetDate,
            notes: item.mapped.notes,
            recruiterUid: currentUser.uid,
            recruiterName: currentUser.displayName,
            requisitionId: '',
            createdByUid: currentUser.uid,
          });
        } else {
          await createHiringRequest({
            roleTitle: item.mapped.roleTitle,
            department: item.mapped.department,
            employmentType: item.mapped.employmentType,
            headcount: item.mapped.headcount,
            priority: item.mapped.priority,
            targetStartDate: item.mapped.targetStartDate,
            locationMode: item.mapped.locationMode,
            budgetRange: item.mapped.budgetRange,
            justification: item.mapped.justification,
            requesterUid: currentUser.uid,
            requesterName: currentUser.displayName,
          });
        }
        imported += 1;
      }

      if (linkedConfig) {
        const updated = { ...linkedConfig, lastSyncedAt: new Date().toISOString() };
        saveLinkedSheetConfig(currentUser.uid, updated);
        setLinkedConfig(updated);
      }

      setSelectedRows({});
      setSuccessMsg(
        `Imported ${imported} ${
          mode === 'recruitment' ? 'candidate' : 'hiring request'
        }${imported === 1 ? '' : 's'} from "${selectedTab}" into your workspace.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed partway through.');
    } finally {
      setImporting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[90vh] shadow-lg flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 truncate">
                Link Google Sheet · Recruitment &amp; Hiring Requests
              </h2>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {metadata
                  ? `Connected to "${metadata.title}" · Read-only sync`
                  : 'Connect your recruitment or requirements spreadsheet to preview and import live rows.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Mode Switcher + Link Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
              <button
                type="button"
                onClick={() => handleModeSwitch('recruitment')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'recruitment'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Recruitment Pipeline
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('hiring_requests')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'hiring_requests'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hiring Requests
              </button>
            </div>

            {linkedConfig && (
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <a
                  href={`https://docs.google.com/spreadsheets/d/${linkedConfig.spreadsheetId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-800 font-medium whitespace-nowrap"
                >
                  <span>Open in Sheets</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={handleUnlink}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700 cursor-pointer whitespace-nowrap"
                >
                  <Unlink className="w-3 h-3" />
                  <span>Unlink Sheet</span>
                </button>
              </div>
            )}
          </div>

          {/* Authorization Notice if needed */}
          {needsConnect && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Authorize Google Sheets Read Access
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Grant read-only permission to fetch tabs and rows from your Google Sheet. Nothing in your sheet is ever modified.
                </p>
              </div>
              <button
                type="button"
                disabled={connecting}
                onClick={handleConnectAndFetch}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{connecting ? 'Connecting...' : 'Connect Google Sheets'}</span>
              </button>
            </div>
          )}

          {/* Sheet URL Form */}
          <form onSubmit={handleFetchClick} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                placeholder="Paste Google Sheet link (https://docs.google.com/spreadsheets/d/...) or Spreadsheet ID"
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={loadingSheet || connecting}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSheet ? 'animate-spin' : ''}`} />
              <span>{loadingSheet ? 'Fetching...' : metadata ? 'Refresh Sheet' : 'Link & Fetch'}</span>
            </button>
          </form>

          {errorMsg && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Tab Selector & Column Mapping Controls */}
          {metadata && metadata.sheets.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-xs font-semibold text-slate-700">
                    Sheet Tab:
                  </label>
                  <select
                    value={selectedTab}
                    onChange={(e) => handleTabChange(e.target.value)}
                    disabled={loadingSheet}
                    className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 font-medium"
                  >
                    {metadata.sheets.map((tab) => (
                      <option key={tab.sheetId} value={tab.title}>
                        {tab.title}
                      </option>
                    ))}
                  </select>
                  {tableData && (
                    <span className="text-xs text-slate-500 tabular-nums">
                      {tableData.rows.length} rows · {tableData.headers.length} columns
                    </span>
                  )}
                </div>

                {tableData && tableData.headers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowMapper((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{showMapper ? 'Hide Column Mapping' : 'Adjust Column Mapping'}</span>
                  </button>
                )}
              </div>

              {showMapper && tableData && tableData.headers.length > 0 && (
                <div className="pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {mode === 'recruitment' && candMap
                    ? (
                        [
                          ['candidateName', 'Candidate Name'],
                          ['roleTitle', 'Target Role'],
                          ['department', 'Department'],
                          ['stage', 'Pipeline Stage'],
                          ['priority', 'Priority'],
                          ['source', 'Source'],
                          ['targetDate', 'Target Date'],
                          ['notes', 'Notes'],
                        ] as [keyof CandidateColumnMap, string][]
                      ).map(([key, label]) => (
                        <div key={key}>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {label}
                          </label>
                          <select
                            value={candMap[key]}
                            onChange={(e) =>
                              setCandMap((prev) =>
                                prev ? { ...prev, [key]: Number(e.target.value) } : prev
                              )
                            }
                            className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                          >
                            <option value={-1}>Not mapped</option>
                            {tableData.headers.map((h, i) => (
                              <option key={`${h}_${i}`} value={i}>
                                {h || `Column ${i + 1}`}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))
                    : hireMap
                    ? (
                        [
                          ['roleTitle', 'Role Title'],
                          ['department', 'Department'],
                          ['employmentType', 'Employment Type'],
                          ['headcount', 'Headcount'],
                          ['priority', 'Priority'],
                          ['locationMode', 'Work Mode'],
                          ['targetStartDate', 'Target Start Date'],
                          ['budgetRange', 'Compensation Band'],
                          ['justification', 'Justification / Skills'],
                        ] as [keyof HiringColumnMap, string][]
                      ).map(([key, label]) => (
                        <div key={key}>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {label}
                          </label>
                          <select
                            value={hireMap[key]}
                            onChange={(e) =>
                              setHireMap((prev) =>
                                prev ? { ...prev, [key]: Number(e.target.value) } : prev
                              )
                            }
                            className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                          >
                            <option value={-1}>Not mapped</option>
                            {tableData.headers.map((h, i) => (
                              <option key={`${h}_${i}`} value={i}>
                                {h || `Column ${i + 1}`}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))
                    : null}
                </div>
              )}
            </div>
          )}

          {/* Fetched Preview Table */}
          {loadingSheet ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-6 h-6 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin mx-auto" />
              <p className="text-xs text-slate-500">Reading rows from Google Sheets...</p>
            </div>
          ) : tableData && previewItems.length === 0 ? (
            <div className="py-10 text-center border border-slate-200 rounded-xl">
              <p className="text-sm font-medium text-slate-700">
                No data rows found in &ldquo;{selectedTab}&rdquo;
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Make sure row 1 has column headers and rows 2+ contain your recruitment or hiring entries.
              </p>
            </div>
          ) : previewItems.length > 0 ? (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const all: Record<number, boolean> = {};
                      previewItems.forEach((it) => {
                        all[it.idx] = true;
                      });
                      setSelectedRows(all);
                    }}
                    className="font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                  >
                    Select All ({previewItems.length})
                  </button>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      const nonDup: Record<number, boolean> = {};
                      previewItems.forEach((it) => {
                        nonDup[it.idx] = !it.isDuplicate;
                      });
                      setSelectedRows(nonDup);
                    }}
                    className="font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Select New Only
                  </button>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={() => setSelectedRows({})}
                    className="font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {selectedCount} selected for import
                </span>
              </div>

              <div className="overflow-x-auto max-h-72">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-white border-b border-slate-200 text-slate-500">
                    {mode === 'recruitment' ? (
                      <tr>
                        <th className="py-2.5 px-3 w-8" />
                        <th className="py-2.5 px-3">Candidate</th>
                        <th className="py-2.5 px-3">Role</th>
                        <th className="py-2.5 px-3">Department</th>
                        <th className="py-2.5 px-3">Stage</th>
                        <th className="py-2.5 px-3">Target Date</th>
                        <th className="py-2.5 px-3 text-right">Sync Status</th>
                      </tr>
                    ) : (
                      <tr>
                        <th className="py-2.5 px-3 w-8" />
                        <th className="py-2.5 px-3">Role Title</th>
                        <th className="py-2.5 px-3">Department</th>
                        <th className="py-2.5 px-3">Type · Mode</th>
                        <th className="py-2.5 px-3">Headcount</th>
                        <th className="py-2.5 px-3">Target Start</th>
                        <th className="py-2.5 px-3 text-right">Sync Status</th>
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewItems.map((item) => (
                      <tr
                        key={item.idx}
                        onClick={() =>
                          setSelectedRows((prev) => ({
                            ...prev,
                            [item.idx]: !prev[item.idx],
                          }))
                        }
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedRows[item.idx])}
                            onChange={() => {}}
                            className="rounded border-slate-300"
                          />
                        </td>
                        {item.kind === 'recruitment' ? (
                          <>
                            <td className="py-2.5 px-3 font-medium text-slate-900">
                              {item.mapped.candidateName}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              {item.mapped.roleTitle}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              {item.mapped.department}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 font-medium">
                              {item.mapped.stage}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                              {item.mapped.targetDate}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="py-2.5 px-3 font-medium text-slate-900">
                              {item.mapped.roleTitle}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              {item.mapped.department}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              {item.mapped.employmentType} · {item.mapped.locationMode}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                              {item.mapped.headcount}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500">
                              {item.mapped.targetStartDate}
                            </td>
                          </>
                        )}
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {item.isDuplicate ? (
                            <span className="text-slate-400">Already in workspace</span>
                          ) : (
                            <span className="text-emerald-700 font-medium">Ready to import</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            {mode === 'recruitment'
              ? 'Selected rows are added to your Recruitment Pipeline.'
              : 'Selected rows are submitted as Hiring Requests (Pending Manager review).'}
          </p>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
            <button
              type="button"
              disabled={importing || selectedCount === 0}
              onClick={handleImportSelected}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {importing
                ? 'Importing...'
                : `Import Selected (${selectedCount})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
