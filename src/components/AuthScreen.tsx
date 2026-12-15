import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, CheckCircle2, ShieldCheck, Users } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { GENERATED_ASSETS } from '../types/hr';

export function AuthScreen() {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete sign-in.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display">
            CadenceHR
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#planner-overview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Work Planner
            </a>
            <a href="#pipeline-overview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Recruitment
            </a>
            <a href="#onboarding-overview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Onboarding
            </a>
            <a href="#access-overview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Role Access
            </a>
          </nav>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center py-12 px-6">
        <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-blue-700 tracking-wide mb-3">
              HR Operations · Talent Pipelines · Onboarding
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] text-balance mb-5">
              Plan daily HR work, hiring pipelines, and onboarding in one workspace
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-8">
              Coordinate daily, weekly, and monthly HR checklists with automated due-date
              reminders, role-based team permissions, hiring requisition approvals, and
              one-click PDF progress reports.
            </p>

            <div className="flex flex-wrap items-center gap-4 mb-10">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                <span>{loading ? 'Connecting account...' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500">
                Role-based access enforced per user account
              </span>
            </div>

            {errorMsg && (
              <div className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-slate-200">
              <div id="planner-overview">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>Cadence Planner</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Daily, weekly, and monthly tasks with lead-time reminders.
                </p>
              </div>
              <div id="pipeline-overview">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                  <Users className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>Hiring &amp; Onboarding</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Requisition approvals connected straight to candidate stages.
                </p>
              </div>
              <div id="access-overview">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-1">
                  <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>Manager &amp; Team Roles</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Scoped dashboards, task assignments, and PDF summary exports.
                </p>
              </div>
            </div>
          </div>

          <div id="onboarding-overview" className="lg:col-span-6 flex">
            <div className="w-full bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="flex-1 min-h-[300px] bg-slate-100 relative">
                {!imgFailed ? (
                  <img
                    src={GENERATED_ASSETS.heroWorkspace}
                    alt="HR team planner workspace showing candidate dossiers and monthly calendar"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-slate-100">
                    <Users className="w-10 h-10 text-slate-400 mb-3" />
                    <p className="text-sm font-medium text-slate-700">
                      CadenceHR Operations Studio
                    </p>
                  </div>
                )}
              </div>
              <div className="px-6 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
                <span>Daily · Weekly · Monthly Planning</span>
                <span>Automated Due Alerts · PDF Reporting</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
