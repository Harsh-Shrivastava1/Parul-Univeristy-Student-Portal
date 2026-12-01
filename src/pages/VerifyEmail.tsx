import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { authService } from '../services/authService';
import { resolveNext, rememberNext, withNext } from '../lib/returnTo';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Loader2, CheckCircle2, AlertCircle, MailCheck, ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';

type State = 'working' | 'done' | 'failed' | 'resend';

/**
 * Consumes the emailed verification link.
 *
 * Runs once on mount — React 18 StrictMode double-invokes effects in
 * development, and the token is single-use, so a second call would report
 * "already used" on a link that had just succeeded.
 */
const VerifyEmail: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  // From the verification link (the server adds it when the student signed up
  // from an internship), or remembered in this browser.
  const next = resolveNext(window.location.search);
  const applying = /^\/internships\/[^/]+\/apply$/.test(next);

  // Opened without a token (the "Resend activation link" on sign-in / signup):
  // there is nothing to verify, just offer a new link.
  const [state, setState] = useState<State>(token ? 'working' : 'resend');
  const [error, setError] = useState<string | null>(null);
  const [resendTo, setResendTo] = useState('');
  const [resent, setResent] = useState(false);
  // One request per click: a double click mailed two links, and only the
  // newer one works, so students opened the first and got "invalid".
  const [sending, setSending] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    authService
      .verifyEmail(token)
      .then(() => {
        if (next) rememberNext(next);
        setState('done');
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : 'Could not verify this link.');
        setState('failed');
      });
  }, [token]);

  const resend = async () => {
    if (sending) return;
    setSending(true);
    try {
      await authService.resendVerification(resendTo.trim(), next || undefined);
    } catch {
      // deliberately indistinguishable from success
    } finally {
      setResent(true);
      setSending(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 text-center">
      {state === 'working' && (
        <>
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#1e5bce]" />
          <p className="text-sm text-slate-500">Verifying your email…</p>
        </>
      )}

      {state === 'done' && (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Email verified</h1>
          <p className="text-sm text-slate-500">
            Your account is ready. Sign in to continue{applying ? ' to your application form' : ''}.
          </p>
          <Link to={withNext('/login', next)}>
            <Button className="h-11 w-full rounded-xl bg-[#1e5bce] text-sm font-semibold hover:bg-blue-700">
              Go to sign in
            </Button>
          </Link>
        </>
      )}

      {(state === 'failed' || state === 'resend') && (
        <>
          {state === 'failed' ? (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
                <AlertCircle className="h-6 w-6 text-red-500" />
              </div>
              <h1 className="text-xl font-semibold text-slate-900">Could not verify</h1>
              <p className="text-sm text-slate-500">{error}</p>
            </>
          ) : (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50">
                <MailCheck className="h-6 w-6 text-[#1e5bce]" />
              </div>
              <h1 className="text-xl font-semibold text-slate-900">Resend activation link</h1>
              <p className="text-sm text-slate-500">
                Enter the college email you signed up with and we will send a new activation link.
              </p>
            </>
          )}

          {resent ? (
            <p className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
              <MailCheck className="h-4 w-4 shrink-0" /> If that account needs verification, a new link is on its way. Use the newest email: older links stop working. Didn't get it? You can ask again after 2 minutes.
            </p>
          ) : (
            <div className="space-y-2 text-left">
              <label htmlFor="resend" className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Send a new link
              </label>
              <Input
                id="resend"
                type="email"
                value={resendTo}
                onChange={(e) => setResendTo(e.target.value)}
                placeholder="your.name@paruluniversity.ac.in"
                className="h-11 rounded-xl border-slate-200 bg-slate-50/50 text-sm focus-visible:bg-white"
              />
              <Button
                onClick={resend}
                disabled={!resendTo.includes('@') || sending}
                className="h-11 w-full rounded-xl bg-[#1e5bce] text-sm font-semibold hover:bg-blue-700"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Resend verification link'}
              </Button>
            </div>
          )}
        </>
      )}

      <Link to={withNext('/login', next)} className="flex items-center justify-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-700">
        <ArrowLeft className="h-4 w-4" /> Back to sign in
      </Link>
    </motion.div>
  );
};

export default VerifyEmail;
