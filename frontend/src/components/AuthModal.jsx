import React from 'react';
import {
  X, Eye, EyeOff, Mail, Lock, Sprout, Sparkles, ShieldCheck,
  ShoppingBag, ArrowRight, CheckCircle2, Globe, ArrowLeft
} from 'lucide-react';
import { FACEBOOK_APP_ID } from '../api/client';
import { INDIAN_LANGUAGES } from '../data/languages';

function GoogleColorIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

const ROLE_HIGHLIGHTS = {
  customer: {
    eyebrow: 'FARM-TO-KITCHEN MARKETPLACE',
    headline: 'Fresh morning harvests delivered without middlemen.',
    points: [
      'Save ~25% directly at verified farm-gate prices',
      'Escrow protection + 4-digit Delivery OTP security',
      'Earn ₹5–₹15 Krishi Cash on every organic order',
    ],
  },
  farmer: {
    eyebrow: 'KISAN PARTNER STUDIO',
    headline: 'Keep 100% of your harvest price with instant UPI payouts.',
    points: [
      '0% APMC broker or mandi commission cuts',
      'Voice Mandi Advisor, Bulk B2B RFQs & Kisan Gear Share',
      'Direct Khata income PDF for KCC bank loans',
    ],
  },
  admin: {
    eyebrow: 'GOVERNANCE & TRUST CONSOLE',
    headline: 'Manage FPO organic KYC, buyer tickets & impact logs.',
    points: [
      'Approve PGS-India organic farmer verifications',
      'Resolve customer support tickets with instant emails',
      'Monitor middleman savings & food miles saved',
    ],
  },
};

export default function AuthModal({
  open,
  onClose,
  t,
  lang = 'en',
  setLang,
  selectedRole,
  setSelectedRole,
  authRolePicked = true,
  setAuthRolePicked,
  adminPortalMode = false,
  authMethod,
  setAuthMethod,
  authName,
  setAuthName,
  authEmail,
  setAuthEmail,
  authPhone,
  setAuthPhone,
  authPassword,
  setAuthPassword,
  showPwd,
  setShowPwd,
  otpSent,
  setOtpSent,
  otpIsNewUser,
  isFirstTimeNotice,
  setIsFirstTimeNotice,
  otpCode,
  setOtpCode,
  devOtpHint,
  authLoading,
  authError,
  setAuthError,
  referralCode,
  setReferralCode,
  onContinueEmail,
  onGoogleLogin,
  onFacebookLogin,
  onSendOtp,
  onVerifyOtp,
  onPasswordSignIn,
  onRegister,
}) {
  if (!open) return null;

  const isRegisterView = authMethod === 'register';
  const showRoleChooser = !adminPortalMode && selectedRole !== 'admin' && !authRolePicked;
  const roleInfo = ROLE_HIGHLIGHTS[selectedRole] || ROLE_HIGHLIGHTS.customer;

  const switchTo = (method) => {
    setAuthError('');
    setIsFirstTimeNotice?.(false);
    if (method !== 'otp') {
      setOtpSent?.(false);
    }
    setAuthMethod(method);
  };

  return (
    <div className="fixed inset-0 bg-[#08150E]/75 backdrop-blur-md z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="relative bg-white rounded-t-3xl sm:rounded-[28px] max-w-[840px] w-full shadow-2xl border border-[#E8E4DC] overflow-y-auto md:overflow-hidden grid grid-cols-1 md:grid-cols-12 max-h-[94vh]">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close login modal"
          className="absolute right-4 top-4 z-20 p-2 rounded-full bg-[#FAF8F5] hover:bg-[#EFECE4] text-[#5B645F] hover:text-[#1A1F1C] transition"
        >
          <X className="w-4 h-4" />
        </button>

        {/* LEFT SIGNATURE EDITORIAL PANEL (Krishi-Sarthi Brand Showcase) */}
        <div className="md:col-span-5 relative bg-gradient-to-br from-[#0B2817] via-[#134728] to-[#0D2E1A] text-[#FFFFFF] p-4 sm:p-5 md:p-7 flex flex-col justify-between overflow-hidden">
          <img
            src="/hero-farmer.jpg"
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none select-none"
          />
          <div className="absolute -bottom-16 -right-16 w-48 h-48 rounded-full bg-[#D95D24]/25 blur-2xl pointer-events-none" />

          <div className="relative z-10 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-[#1ED760] text-[#08150E] flex items-center justify-center shadow-md">
                <Sprout className="w-5 h-5 stroke-[2.4]" />
              </div>
              <div>
                <div className="font-black text-base tracking-tight leading-none text-[#FFFFFF]">Krishi-Sarthi</div>
                <div className="text-[10px] font-bold text-[#A7F3C5] tracking-wider uppercase mt-0.5">Direct Harvest Network</div>
              </div>
            </div>

            <div className="hidden md:block pt-2 space-y-3">
              <span className="inline-block px-2.5 py-1 rounded-full bg-[#FFFFFF]/10 border border-[#FFFFFF]/15 text-[10px] font-extrabold tracking-wider text-[#FDE68A]">
                {roleInfo.eyebrow}
              </span>
              <h4 className="text-xl font-extrabold leading-snug text-[#FFFFFF]">
                {roleInfo.headline}
              </h4>
              <ul className="space-y-2.5 pt-1">
                {roleInfo.points.map((pt, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-[#E2F3E9] leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-[#1ED760] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="hidden md:flex relative z-10 mt-4 md:mt-6 p-3.5 rounded-2xl bg-[#071B10]/70 border border-[#FFFFFF]/15 backdrop-blur-sm items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <div className="font-extrabold text-[#FDE68A]">₹25 Krishi Cash Welcome Gift</div>
              <div className="text-[11px] text-[#CDE8D8]">Unlocked automatically on your first account.</div>
            </div>
          </div>
        </div>

        {/* RIGHT INTERACTIVE WORKSPACE */}
        <div className="md:col-span-7 bg-[#FAFDFB] p-4 sm:p-6 md:p-8 md:overflow-y-auto flex flex-col justify-between space-y-4 sm:space-y-5">
          <div className="space-y-5">
            {/* Heading + Language Selector */}
            <div className="pr-8 flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1B6B3A]">
                  {showRoleChooser
                    ? 'Step 1 • Select Account Type'
                    : isRegisterView
                      ? 'New Account Onboarding'
                      : 'Secure Member Access'}
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-[#1A1F1C] mt-0.5">
                  {showRoleChooser
                    ? (isRegisterView ? 'Join Krishi-Sarthi' : 'Sign In to Krishi-Sarthi')
                    : isRegisterView
                      ? (selectedRole === 'farmer' ? t.createFarmerAcc : t.createCustomerAcc) || 'Create your free account'
                      : (selectedRole === 'farmer' ? t.farmerSignIn : selectedRole === 'admin' ? 'Admin Console Sign In' : t.customerSignIn) || 'Sign in to Krishi-Sarthi'}
                </h3>
              </div>
              {setLang && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#EAF5EE] border border-[#CBE7D5] text-[#1B6B3A]">
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <select
                    data-no-translate="true"
                    aria-label="Select Language"
                    value={lang}
                    onChange={(e) => setLang(e.target.value)}
                    className="bg-transparent text-[11px] font-extrabold text-[#1B6B3A] focus:outline-none cursor-pointer"
                  >
                    {INDIAN_LANGUAGES.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.native} ({item.label})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {showRoleChooser ? (
              <div className="space-y-3 pt-1">
                <p className="text-xs sm:text-sm text-[#5B645F] font-medium">
                  Choose whether you are signing in as a <b>Customer</b> or a <b>Farmer</b>:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('customer');
                      setAuthError('');
                      setAuthRolePicked?.(true);
                    }}
                    className="p-4 rounded-2xl border-2 border-[#E8E4DC] hover:border-[#1B6B3A] bg-white hover:bg-[#EAF5EE]/50 text-left space-y-2 transition group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#EAF5EE] text-[#1B6B3A] flex items-center justify-center group-hover:bg-[#1B6B3A] group-hover:text-white transition">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm sm:text-base font-extrabold text-[#1A1F1C] flex items-center justify-between">
                        <span>{t.customerRole || 'Customer'}</span>
                        <ArrowRight className="w-4 h-4 text-[#1B6B3A]" />
                      </div>
                      <p className="text-[11px] text-[#5B645F] mt-0.5 leading-snug">
                        Buy fresh organic produce directly from nearby farms &amp; earn Krishi Cash.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('farmer');
                      setAuthError('');
                      setAuthRolePicked?.(true);
                    }}
                    className="p-4 rounded-2xl border-2 border-[#E8E4DC] hover:border-[#D95D24] bg-white hover:bg-[#FFF0E8]/50 text-left space-y-2 transition group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#FFF0E8] text-[#D95D24] flex items-center justify-center group-hover:bg-[#D95D24] group-hover:text-white transition">
                      <Sprout className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm sm:text-base font-extrabold text-[#1A1F1C] flex items-center justify-between">
                        <span>{t.farmerRole || 'Farmer'}</span>
                        <ArrowRight className="w-4 h-4 text-[#D95D24]" />
                      </div>
                      <p className="text-[11px] text-[#5B645F] mt-0.5 leading-snug">
                        Sell harvest (0% fee), book tractors, check Mandi rates &amp; use Voice AI.
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            ) : (
              <>
            {/* Role Badge / Change Role */}
            {adminPortalMode || selectedRole === 'admin' ? (
              <div className="p-3 rounded-2xl bg-[#1F2421] text-white flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-extrabold">
                  <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <span>Owner Admin Portal (Restricted)</span>
                </div>
                <span className="text-[10px] text-white/75 font-semibold">Authorized Gmail Only</span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5] text-xs">
                <div className="flex items-center gap-2 font-extrabold text-[#1B6B3A]">
                  {selectedRole === 'farmer' ? <Sprout className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
                  <span>{selectedRole === 'farmer' ? (t.farmerRole || 'Farmer') : (t.customerRole || 'Customer')} Account</span>
                </div>
                {setAuthRolePicked && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setAuthRolePicked(false);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1B6B3A] hover:underline"
                  >
                    <ArrowLeft className="w-3 h-3" /> Change Role
                  </button>
                )}
              </div>
            )}

            {authError && (
              <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                {authError}
              </div>
            )}

            {/* STEP 1: EMAIL CONTINUE + 2-COLUMN QUICK ACCESS */}
            {authMethod === 'email' ? (
              <div className="space-y-4">
                <form onSubmit={onContinueEmail} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#1A1F1C] mb-1.5">
                      Email Address
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        required
                        type="email"
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="flex-1 px-4 py-3 rounded-2xl border border-[#DCD7CD] bg-white focus:border-[#1B6B3A] focus:outline-none text-sm font-medium"
                      />
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="px-6 py-3 rounded-2xl bg-[#1B6B3A] hover:bg-[#14522C] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm transition shrink-0 disabled:opacity-60"
                      >
                        <span>{authLoading ? 'Checking...' : 'Continue'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </form>

                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-[#E8E4DC]" />
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#6B726E]">Or quick access with</span>
                  <div className="flex-1 h-px bg-[#E8E4DC]" />
                </div>

                {/* Creative 2-Column Action Cards instead of generic vertical stack */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={onGoogleLogin}
                    className="py-3 px-4 rounded-2xl border border-[#DCD7CD] hover:border-[#1B6B3A] bg-white hover:bg-[#EAF5EE]/50 text-[#1A1F1C] text-xs font-extrabold flex items-center justify-center gap-2 transition"
                  >
                    <GoogleColorIcon />
                    <span>{t.continueGoogle || 'Google Account'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => {
                      if (authEmail.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail.trim())) {
                        switchTo('otp');
                        onSendOtp();
                      } else {
                        switchTo('otp');
                      }
                    }}
                    className="py-3 px-4 rounded-2xl border border-[#DCD7CD] hover:border-[#1B6B3A] bg-white hover:bg-[#EAF5EE]/50 text-[#1A1F1C] text-xs font-extrabold flex items-center justify-center gap-2 transition"
                  >
                    <Mail className="w-4 h-4 text-[#1B6B3A]" />
                    <span>6-Digit Email OTP</span>
                  </button>
                </div>

                <div className={`grid ${FACEBOOK_APP_ID ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                  {FACEBOOK_APP_ID && (
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={onFacebookLogin}
                      className="py-2.5 px-4 rounded-2xl border border-[#DCD7CD] hover:border-[#1877F2] bg-white text-[#1A1F1C] text-xs font-bold flex items-center justify-center gap-2 transition"
                    >
                      <span className="font-black text-[#1877F2]">f</span> Facebook
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => switchTo('password')}
                    className="py-2.5 px-4 rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] hover:bg-[#EFECE4] text-[#4A524D] text-xs font-bold flex items-center justify-center gap-2 transition"
                  >
                    <Lock className="w-3.5 h-3.5 text-[#5B645F]" />
                    <span>Sign in using Password</span>
                  </button>
                </div>
              </div>
            ) : authMethod === 'otp' ? (
              <form onSubmit={onVerifyOtp} className="space-y-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-[#1A1F1C]">Email Address</label>
                    <button
                      type="button"
                      onClick={() => switchTo('email')}
                      className="text-[11px] font-extrabold text-[#1B6B3A] hover:underline"
                    >
                      &larr; All login options
                    </button>
                  </div>
                  <input
                    required
                    type="email"
                    value={authEmail}
                    onChange={(e) => {
                      setAuthEmail(e.target.value);
                      if (otpSent) setOtpSent?.(false);
                    }}
                    placeholder="you@example.com"
                    className="w-full px-4 py-3 rounded-2xl border border-[#DCD7CD] bg-white focus:border-[#1B6B3A] focus:outline-none text-sm"
                  />
                </div>

                {!otpSent ? (
                  <button
                    type="button"
                    onClick={onSendOtp}
                    disabled={authLoading}
                    className="w-full py-3 rounded-2xl bg-[#1B6B3A] hover:bg-[#14522C] text-white text-sm font-extrabold transition"
                  >
                    {authLoading ? 'Sending OTP...' : 'Send 6-Digit Email OTP →'}
                  </button>
                ) : (
                  <>
                    {otpIsNewUser && (
                      <div className="p-3 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5] text-xs font-bold text-[#1B6B3A]">
                        First time here! Complete your details below to create your account &amp; get ₹25 Krishi Cash.
                      </div>
                    )}
                    <input
                      required={Boolean(otpIsNewUser)}
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder={otpIsNewUser ? 'Full Name (required to create account) *' : 'Your Name (optional)'}
                      className="w-full px-4 py-2.5 rounded-2xl border border-[#DCD7CD] bg-white text-sm"
                    />
                    {otpIsNewUser && (
                      <>
                        <input
                          type="tel"
                          value={authPhone}
                          onChange={(e) => setAuthPhone(e.target.value)}
                          placeholder="Mobile Number (optional)"
                          className="w-full px-4 py-2.5 rounded-2xl border border-[#DCD7CD] bg-white text-sm"
                        />
                        <input
                          value={referralCode || ''}
                          onChange={(e) => setReferralCode?.(e.target.value.toUpperCase())}
                          placeholder="Referral Code (optional, +₹15 Krishi Cash)"
                          className="w-full px-4 py-2.5 rounded-2xl border border-dashed border-[#1B6B3A] bg-[#EAF5EE]/40 text-xs font-bold uppercase tracking-wider"
                        />
                      </>
                    )}
                    <div className="flex gap-2">
                      <input
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="6-Digit OTP"
                        className="flex-1 px-4 py-3 rounded-2xl border-2 border-[#1B6B3A] bg-white text-base font-extrabold tracking-widest text-center focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={onSendOtp}
                        disabled={authLoading}
                        className="px-4 py-3 rounded-2xl border border-[#DCD7CD] bg-white hover:bg-[#FAF8F5] text-xs font-bold text-[#1A1F1C]"
                      >
                        Resend
                      </button>
                    </div>
                    {devOtpHint && (
                      <div className="text-xs font-bold text-[#1B6B3A] text-center">{devOtpHint}</div>
                    )}
                    <button
                      type="submit"
                      disabled={authLoading}
                      className={`w-full py-3.5 rounded-2xl text-white text-sm font-extrabold transition ${
                        otpIsNewUser ? 'bg-[#D95D24] hover:bg-[#B84A19]' : 'bg-[#1B6B3A] hover:bg-[#14522C]'
                      }`}
                    >
                      {authLoading ? 'Verifying...' : otpIsNewUser ? 'Verify OTP & Create Account →' : 'Verify & Sign In →'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => switchTo('password')}
                  className="w-full py-2 text-xs font-bold text-[#5B645F] hover:text-[#1B6B3A]"
                >
                  Use Password instead
                </button>
              </form>
            ) : authMethod === 'password' ? (
              <form onSubmit={onPasswordSignIn} className="space-y-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-[#1A1F1C]">Email Address</label>
                    <button
                      type="button"
                      onClick={() => switchTo('email')}
                      className="text-[11px] font-extrabold text-[#1B6B3A] hover:underline"
                    >
                      &larr; All login options
                    </button>
                  </div>
                  <input
                    required
                    type="email"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-4 py-3 rounded-2xl border border-[#DCD7CD] bg-white focus:border-[#1B6B3A] focus:outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1A1F1C] mb-1.5">Password</label>
                  <div className="relative">
                    <input
                      required
                      type={showPwd ? 'text' : 'password'}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Password (min 4 chars)"
                      className="w-full px-4 py-3 rounded-2xl border border-[#DCD7CD] bg-white focus:border-[#1B6B3A] focus:outline-none text-sm pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-3.5 top-3 text-[#6B726E] hover:text-[#1A1F1C]"
                    >
                      {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3.5 rounded-2xl bg-[#1B6B3A] hover:bg-[#14522C] text-white text-sm font-extrabold transition"
                >
                  {authLoading ? 'Signing in...' : 'Sign In →'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    switchTo('otp');
                    if (authEmail.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail.trim())) {
                      onSendOtp();
                    }
                  }}
                  className="w-full py-2.5 rounded-2xl border border-[#DCD7CD] bg-white hover:border-[#1B6B3A] text-xs font-bold text-[#1A1F1C] transition"
                >
                  Log in with 6-Digit Email OTP instead
                </button>
              </form>
            ) : (
              <div className="space-y-3.5">
                {isFirstTimeNotice && (
                  <div className="p-3 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5] text-xs font-bold text-[#1B6B3A]">
                    First time here! Create your free Krishi-Sarthi account &amp; earn ₹25 Krishi Cash.
                  </div>
                )}
                <form onSubmit={onRegister} className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-[#1A1F1C] mb-0.5">Full Name *</label>
                      <input
                        required
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        placeholder="Full name"
                        className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white focus:border-[#1B6B3A] focus:outline-none text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#1A1F1C] mb-0.5">Mobile (opt)</label>
                      <input
                        type="tel"
                        value={authPhone}
                        onChange={(e) => setAuthPhone(e.target.value)}
                        placeholder="10-digit mobile"
                        className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white focus:border-[#1B6B3A] focus:outline-none text-xs sm:text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-[#1A1F1C] mb-0.5">Email Address *</label>
                      <input
                        required
                        type="email"
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white focus:border-[#1B6B3A] focus:outline-none text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#1A1F1C] mb-0.5">Create Password *</label>
                      <div className="relative">
                        <input
                          required
                          type={showPwd ? 'text' : 'password'}
                          value={authPassword}
                          onChange={(e) => setAuthPassword(e.target.value)}
                          placeholder="Min 4 chars"
                          className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white focus:border-[#1B6B3A] focus:outline-none text-xs sm:text-sm pr-9"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          className="absolute right-2.5 top-2 text-[#6B726E] hover:text-[#1A1F1C]"
                        >
                          {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#1A1F1C] mb-0.5">
                      Referral Code <span className="text-[#1B6B3A]">(+₹15 Cash, opt)</span>
                    </label>
                    <input
                      value={referralCode || ''}
                      onChange={(e) => setReferralCode?.(e.target.value.toUpperCase())}
                      placeholder="Optional code e.g. KS-RISH4F9A"
                      className="w-full px-3 py-1.5 rounded-xl border border-dashed border-[#1B6B3A] bg-[#EAF5EE]/40 focus:border-[#1B6B3A] focus:outline-none text-xs font-extrabold uppercase tracking-wider"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="py-3 rounded-2xl bg-[#D95D24] hover:bg-[#B84A19] text-white text-xs font-extrabold transition"
                    >
                      {authLoading ? 'Creating...' : 'Create Account →'}
                    </button>
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={onGoogleLogin}
                      className="py-3 px-3 rounded-2xl border border-[#DCD7CD] hover:border-[#1B6B3A] bg-white text-[#1A1F1C] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition"
                    >
                      <GoogleColorIcon />
                      <span>Sign up with Google</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
              </>
            )}
          </div>

          {/* Bottom Onboarding Toggle Pill */}
          <div className="p-3.5 rounded-2xl bg-[#EFECE4]/70 border border-[#E8E4DC] flex flex-wrap items-center justify-between gap-2 text-xs">
            {isRegisterView ? (
              <>
                <span className="font-semibold text-[#4A524D]">Already have a Krishi-Sarthi account?</span>
                <button
                  type="button"
                  onClick={() => switchTo('email')}
                  className="px-4 py-1.5 rounded-full bg-white border border-[#DCD7CD] hover:border-[#1B6B3A] font-extrabold text-[#1B6B3A] transition"
                >
                  Sign In Instead
                </button>
              </>
            ) : (
              <>
                <span className="font-semibold text-[#4A524D]">New here? Create an account for ₹25 Krishi Cash</span>
                <button
                  type="button"
                  onClick={() => switchTo('register')}
                  className="px-4 py-1.5 rounded-full bg-[#D95D24] hover:bg-[#B84A19] text-white font-extrabold transition"
                >
                  Create Account
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
