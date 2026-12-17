import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  AtSign,
  CheckCircle2,
  Film,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  ShieldCheck,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { logOut, registerWithEmail, signInWithEmail, signInWithGoogle } from '../lib/firebase.ts';
import { createCompleteAccount, isUsernameAvailable, sanitizeUsername } from '../lib/socialApi.ts';
import type { Profile } from '../types/social.ts';

interface AuthGateProps {
  firebaseUser: User | null;
  needsVerification: boolean;
  onProfileCreated: (profile: Profile) => void;
}

const PRESET_AVATARS = [
  '/src/assets/images/creator_portrait_maya_1797516589411.jpg',
  '/src/assets/images/creator_portrait_liam_1797516589994.jpg',
];

export function AuthGate({ firebaseUser, needsVerification, onProfileCreated }: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(firebaseUser?.displayName || '');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(firebaseUser?.photoURL || PRESET_AVATARS[0]);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(email.trim(), password, displayName.trim() || email.split('@')[0]);
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'Authentication failed.';
      if (raw.includes('operation-not-allowed')) {
        setError(
          'Email/Password sign-in is not enabled in the Firebase Console yet. Use "Continue with Google" below, or enable Email/Password under Firebase Auth → Sign-in method.',
        );
      } else {
        setError(raw.replace('Firebase: ', ''));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUsernameBlur = async (val: string) => {
    const clean = sanitizeUsername(val);
    setUsername(clean);
    if (clean.length < 3) {
      setUsernameStatus('idle');
      return;
    }
    setUsernameStatus('checking');
    try {
      const ok = await isUsernameAvailable(clean);
      setUsernameStatus(ok ? 'available' : 'taken');
    } catch {
      setUsernameStatus('idle');
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const profile = await createCompleteAccount({
        username,
        displayName: displayName || firebaseUser?.displayName || username,
        bio,
        avatarUrl,
      });
      onProfileCreated(profile);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-100 flex flex-col lg:flex-row">
      {/* Left Brand & Showcase Column */}
      <div className="lg:w-1/2 relative overflow-hidden border-b lg:border-b-0 lg:border-r border-white/10 p-8 lg:p-14 flex flex-col justify-between bg-[#0D1018]">
        <div
          className="absolute inset-0 opacity-30 bg-cover bg-center pointer-events-none"
          style={{
            backgroundImage: 'url(/src/assets/images/socialsphere_cover_banner_1797516590572.jpg)',
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-[#090B10]/75 to-transparent pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between">
          <span className="text-2xl font-bold tracking-tight font-display text-white">
            SocialSphere <span className="text-indigo-400">2.0</span>
          </span>
          <span className="text-xs text-slate-400 font-medium">Connect · Create · Share · Discover</span>
        </div>

        <div className="relative z-10 my-10 space-y-6 max-w-xl">
          <h1 className="text-3xl sm:text-5xl font-bold font-display leading-tight text-white">
            Creator stories, short video, and real-time community in one space.
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            Share rich photography and posts, publish vertical 9:16 short videos, follow creators, and message friends with live presence and instant delivery.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-[#131722]/90 border border-white/10 rounded-xl p-4 space-y-1.5">
              <Users className="w-5 h-5 text-indigo-400" />
              <div className="text-sm font-semibold text-white">Social Feed</div>
              <p className="text-xs text-slate-400">Posts, replies, bookmarks & trending tags</p>
            </div>
            <div className="bg-[#131722]/90 border border-white/10 rounded-xl p-4 space-y-1.5">
              <Film className="w-5 h-5 text-blue-400" />
              <div className="text-sm font-semibold text-white">Short Videos</div>
              <p className="text-xs text-slate-400">Vertical 9:16 reels with view tracking</p>
            </div>
            <div className="bg-[#131722]/90 border border-white/10 rounded-xl p-4 space-y-1.5">
              <MessageCircle className="w-5 h-5 text-indigo-400" />
              <div className="text-sm font-semibold text-white">Live Chat</div>
              <p className="text-xs text-slate-400">Socket.IO presence, typing & read receipts</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-4 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />
          <span>Protected by verified authentication, strict data isolation, and server-side media validation.</span>
        </div>
      </div>

      {/* Right Interactive Auth / Onboarding Column */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-[#11141D] border border-white/10 rounded-2xl p-7 sm:p-8 space-y-6">
          {needsVerification && firebaseUser ? (
            <div className="space-y-4">
              <h2 className="text-xl font-bold font-display text-white">Verify your email</h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                We sent a verification link to <span className="text-white font-medium">{firebaseUser.email}</span>. Open that link, then refresh this page—or continue immediately with Google Sign-In.
              </p>
              <div className="flex flex-col gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  I verified my email — Refresh
                </button>
                <button
                  type="button"
                  onClick={() => logOut()}
                  className="w-full py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-sm font-medium text-slate-300 transition-colors cursor-pointer"
                >
                  Sign out & switch account
                </button>
              </div>
            </div>
          ) : firebaseUser ? (
            <form onSubmit={handleCompleteProfile} className="space-y-5">
              <div>
                <h2 className="text-xl font-bold font-display text-white">Set up your SocialSphere handle</h2>
                <p className="text-sm text-slate-400 mt-1">
                  Claim a unique username to start posting, following creators, and messaging.
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Unique username</label>
                <div className="relative">
                  <AtSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    value={username}
                    onChange={(e) => {
                      const clean = sanitizeUsername(e.target.value);
                      setUsername(clean);
                      setUsernameStatus('idle');
                    }}
                    onBlur={(e) => handleUsernameBlur(e.target.value)}
                    placeholder="maya_lin"
                    className="w-full bg-[#090B10] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                {usernameStatus === 'checking' && (
                  <p className="text-xs text-slate-400">Checking availability...</p>
                )}
                {usernameStatus === 'available' && (
                  <p className="text-xs text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> @{username} is available
                  </p>
                )}
                {usernameStatus === 'taken' && (
                  <p className="text-xs text-rose-400">@{username} is already taken.</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Display name</label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full bg-[#090B10] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Bio (optional)</label>
                <textarea
                  rows={2}
                  maxLength={280}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Visual storyteller, street photography & sound design."
                  className="w-full bg-[#090B10] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-300">Choose starter avatar</label>
                <div className="flex items-center gap-3">
                  {[firebaseUser.photoURL, ...PRESET_AVATARS].filter(Boolean).map((url) => (
                    <button
                      key={url}
                      type="button"
                      onClick={() => setAvatarUrl(url!)}
                      className={`rounded-full p-0.5 border-2 transition-all cursor-pointer ${
                        avatarUrl === url ? 'border-indigo-500 scale-105' : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={url!}
                        alt="Avatar choice"
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={loading || username.length < 3 || usernameStatus === 'taken'}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 text-sm font-semibold text-white transition-all cursor-pointer"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  Launch Profile
                </button>
                <button
                  type="button"
                  onClick={() => logOut()}
                  className="py-2.5 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold font-display text-white">
                  {mode === 'login' ? 'Sign in to SocialSphere' : 'Create your account'}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  {mode === 'login'
                    ? 'Access your feed, short videos, and live messages.'
                    : 'Join creators sharing posts and vertical stories.'}
                </p>
              </div>

              {error && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 leading-relaxed">
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-white text-slate-900 hover:bg-slate-100 font-semibold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Continue with Google
              </button>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-white/10" />
                <span className="text-xs text-slate-500">or with email</span>
                <div className="h-px flex-1 bg-white/10" />
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-4">
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Display Name</label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Alex Rivera"
                        className="w-full bg-[#090B10] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-[#090B10] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full bg-[#090B10] border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-sm font-semibold text-white transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {mode === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              </form>

              <p className="text-center text-xs text-slate-400">
                {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'login' ? 'register' : 'login');
                    setError('');
                  }}
                  className="text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
                >
                  {mode === 'login' ? 'Register' : 'Sign In'}
                </button>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
