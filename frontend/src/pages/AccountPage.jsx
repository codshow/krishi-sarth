import React, { useEffect, useState } from 'react';
import {
  UserCheck, MapPin, ShieldCheck, Moon, Sun, LogOut, PackageCheck,
  Heart, CalendarClock, Sparkles, Plus, Trash2, CheckCircle2, Globe, Gift, Copy, Share2
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { INDIAN_LANGUAGES } from '../data/languages';

export default function AccountPage({
  userSession,
  onUpdateSession,
  myOrders,
  wishlistItems,
  subscriptions,
  haritCredits,
  savedAddresses,
  activeAddressId,
  setActiveAddressId,
  setSavedAddresses,
  onOpenAddAddress,
  darkMode,
  setDarkMode,
  lang,
  setLang,
  onSwitchRole,
  onGoTab,
  onSignOut,
  onNotify,
}) {
  const [form, setForm] = useState({
    name: userSession?.name || '',
    phone: userSession?.phone || '',
    farm_location: userSession?.farmLocation || '',
    fpo_name: '',
    upi_payout_id: '',
    organic_cert_id: '',
  });
  const [kycStatus, setKycStatus] = useState('unverified');
  const [referralCode, setReferralCode] = useState(userSession?.referral_code || '');
  const [referralCount, setReferralCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [showSellerDetails, setShowSellerDetails] = useState(userSession?.role === 'farmer');

  useEffect(() => {
    if (!userSession?.token) return;
    apiFetch('/api/user/profile')
      .then((d) => {
        const p = d?.profile || {};
        setForm({
          name: p.name || userSession?.name || '',
          phone: p.phone || userSession?.phone || '',
          farm_location: p.farm_location || '',
          fpo_name: p.fpo_name || '',
          upi_payout_id: p.upi_payout_id || '',
          organic_cert_id: p.organic_cert_id || '',
        });
        setKycStatus(p.kyc_status || 'unverified');
        if (p.referral_code) setReferralCode(p.referral_code);
        if (typeof p.referral_count === 'number') setReferralCount(p.referral_count);
      })
      .catch(() => {});
  }, [userSession?.token, userSession?.email]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const d = await apiFetch('/api/user/profile', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      const p = d.profile;
      setKycStatus(p.kyc_status || kycStatus);
      onUpdateSession({
        ...userSession,
        name: p.name || form.name,
        phone: p.phone || form.phone,
        farmLocation: p.farm_location || form.farm_location,
      });
      onNotify('success', 'Account & profile settings saved!');
    } catch (err) {
      onNotify('error', err.message || 'Could not save account details.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAddress = (addrId) => {
    const next = savedAddresses.filter((a) => a.id !== addrId);
    setSavedAddresses(next);
    if (activeAddressId === addrId) {
      setActiveAddressId(next[0]?.id || '');
    }
  };

  return (
    <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-8 shadow-sm space-y-5 sm:space-y-6">
        {/* Identity Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F0ECE4] pb-5">
          <div className="flex items-center gap-4">
            {userSession?.picture ? (
              <img src={userSession.picture} alt={userSession.name} className="w-16 h-16 rounded-2xl object-cover border-2 border-[#1B6B3A]" />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[#1B6B3A] text-white flex items-center justify-center text-2xl font-extrabold">
                {(userSession?.name || 'K')[0].toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-extrabold text-[#1A1F1C]">{userSession?.name || 'My Account'}</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#EEF2FF] text-[#4338CA] text-xs font-extrabold uppercase">
                  {userSession?.role || 'customer'}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1 ${
                  kycStatus === 'verified' ? 'bg-[#EAF5EE] text-[#1B6B3A]' : 'bg-[#FFF0E8] text-[#B85422]'
                }`}>
                  <ShieldCheck className="w-3.5 h-3.5" /> KYC: {kycStatus}
                </span>
              </div>
              <div className="text-xs text-[#5B645F] mt-1">
                {userSession?.email} &bull; Signed in via {(userSession?.provider || 'email').toUpperCase()}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {onSwitchRole ? (
              <button
                type="button"
                onClick={onSwitchRole}
                className="px-4 py-2 rounded-full bg-[#FFF0E8] border border-[#F5C5A8] text-[#B85422] text-xs font-extrabold"
              >
                Switch Role ({userSession?.role === 'farmer' ? 'Customer' : 'Farmer'})
              </button>
            ) : (
              <span className="px-4 py-2 rounded-full bg-[#1F2421] text-white text-xs font-extrabold inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" /> Owner Admin &bull; Full Access
              </span>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>

        {/* Account Summary Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button type="button" onClick={() => onGoTab('orders')} className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC] text-left hover:border-[#1B6B3A] transition">
            <div className="text-[11px] font-bold text-[#5B645F] inline-flex items-center gap-1"><PackageCheck className="w-3.5 h-3.5 text-[#1B6B3A]" /> Total Orders</div>
            <div className="text-2xl font-extrabold mt-1">{myOrders.length}</div>
          </button>
          <button type="button" onClick={() => onGoTab('orders')} className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC] text-left hover:border-[#1B6B3A] transition">
            <div className="text-[11px] font-bold text-[#5B645F] inline-flex items-center gap-1"><Heart className="w-3.5 h-3.5 text-red-500" /> Saved Farms</div>
            <div className="text-2xl font-extrabold mt-1">{wishlistItems.length}</div>
          </button>
          <button type="button" onClick={() => onGoTab('orders')} className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC] text-left hover:border-[#1B6B3A] transition">
            <div className="text-[11px] font-bold text-[#5B645F] inline-flex items-center gap-1"><CalendarClock className="w-3.5 h-3.5 text-[#4338CA]" /> Weekly Boxes</div>
            <div className="text-2xl font-extrabold mt-1">{subscriptions.length}</div>
          </button>
          <div className="p-4 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A]">
            <div className="text-[11px] font-bold text-[#B45309] inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> Krishi Cash Wallet</div>
            <div className="text-2xl font-extrabold text-[#B45309] mt-1">₹{Number(haritCredits || 0).toFixed(0)}</div>
          </div>
        </div>

        {/* Profile Form + Preferences & Address Book */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          <form onSubmit={handleSaveProfile} className="lg:col-span-6 p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-2.5 sm:space-y-3">
            <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-1.5"><UserCheck className="w-4 h-4 text-[#1B6B3A]" /> Personal &amp; Payout Details</h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="min-w-0">
                <label className="block text-[10px] font-bold text-[#5B645F] mb-0.5 truncate">Full Name</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full name" className="w-full px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm" />
              </div>
              <div className="min-w-0">
                <label className="block text-[10px] font-bold text-[#5B645F] mb-0.5 truncate">Mobile Number</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="10-digit mobile" className="w-full px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm" />
              </div>
              <div className="col-span-2 min-w-0">
                <label className="block text-[10px] font-bold text-[#5B645F] mb-0.5 truncate">City / Village Location</label>
                <input value={form.farm_location} onChange={(e) => setForm({ ...form, farm_location: e.target.value })} placeholder="Village, District, State" className="w-full px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm" />
              </div>
            </div>

            {userSession?.role !== 'farmer' && (
              <button
                type="button"
                onClick={() => setShowSellerDetails((v) => !v)}
                className="text-[11px] font-extrabold text-[#1B6B3A] hover:underline"
              >
                {showSellerDetails ? 'Hide Seller Payout & Organic ID ▲' : '+ Add Seller UPI & Organic Cert ID (Optional) ▼'}
              </button>
            )}

            {(showSellerDetails || userSession?.role === 'farmer') && (
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <div className="min-w-0">
                  <label className="block text-[10px] font-bold text-[#5B645F] mb-0.5 truncate">Payout UPI ID</label>
                  <input value={form.upi_payout_id} onChange={(e) => setForm({ ...form, upi_payout_id: e.target.value })} placeholder="name@ybl" className="w-full px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm" />
                </div>
                <div className="min-w-0">
                  <label className="block text-[10px] font-bold text-[#5B645F] mb-0.5 truncate">FPO / Co-op</label>
                  <input value={form.fpo_name} onChange={(e) => setForm({ ...form, fpo_name: e.target.value })} placeholder="Optional" className="w-full px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm" />
                </div>
                <div className="col-span-2 min-w-0">
                  <label className="block text-[10px] font-bold text-[#5B645F] mb-0.5 truncate">Organic / Kisan Cert ID</label>
                  <input value={form.organic_cert_id} onChange={(e) => setForm({ ...form, organic_cert_id: e.target.value })} placeholder="Optional PGS-India ID" className="w-full px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm" />
                </div>
              </div>
            )}

            <button type="submit" disabled={saving} className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Account Profile'}
            </button>
          </form>

          <div className="lg:col-span-6 space-y-5">
            {/* Refer & Earn Krishi Cash Card */}
            <div className="p-5 rounded-3xl bg-gradient-to-br from-[#14532D] to-[#1B6B3A] text-[#FFFFFF] border border-[#1B6B3A] space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-extrabold uppercase">
                    <Gift className="w-3 h-3" /> Refer &amp; Earn
                  </span>
                  <h3 className="text-base font-extrabold text-[#FFFFFF] mt-1">Invite Friends, Earn ₹25 Each</h3>
                </div>
                <div className="text-right text-xs">
                  <div className="font-extrabold text-[#FDE68A]">{referralCount} Joined</div>
                  <div className="text-[11px] text-[#CDE8D8]">₹{referralCount * 25} Earned</div>
                </div>
              </div>
              <p className="text-xs text-[#E2F3E9]">
                Your friend gets <b>₹40 Krishi Cash</b> (₹25 + ₹15 bonus) on sign-up, and you earn <b>₹25 Krishi Cash</b> instantly!
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[140px] px-3.5 py-2.5 rounded-xl bg-black/25 border border-white/20 font-mono text-sm font-extrabold tracking-widest text-[#FDE68A]">
                  {referralCode || 'KS-KISAN'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(referralCode || '');
                    onNotify('success', 'Referral code copied!');
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = `${window.location.origin}/?ref=${encodeURIComponent(referralCode || '')}`;
                    navigator.clipboard?.writeText(url);
                    onNotify('success', 'Referral invite link copied!');
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-[#1ED760] hover:bg-[#3BE477] text-[#08150E] text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Share2 className="w-3.5 h-3.5" /> Copy Link
                </button>
              </div>
            </div>

            {/* Appearance & Language Settings */}
            <div className="p-5 rounded-3xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-3">
              <h3 className="text-base font-extrabold">App Appearance & Language</h3>
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#E8E4DC]">
                <div className="text-xs">
                  <div className="font-extrabold">Color Theme</div>
                  <div className="text-[#5B645F]">Switch between Organic Light & Dark Night theme</div>
                </div>
                <button
                  type="button"
                  onClick={() => setDarkMode((d) => !d)}
                  className="px-4 py-2 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  {darkMode ? 'Light Mode' : 'Dark Mode'}
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#E8E4DC]">
                <div className="text-xs">
                  <div className="font-extrabold inline-flex items-center gap-1"><Globe className="w-3.5 h-3.5 text-[#1B6B3A]" /> App Language</div>
                  <div className="text-[#5B645F]">Applies across UI, Voice AI, Invoices & Letters</div>
                </div>
                <select data-no-translate="true" value={lang} onChange={(e) => setLang(e.target.value)} className="px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs font-bold">
                  {INDIAN_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.native} ({l.label})</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Saved Addresses */}
            <div className="p-5 rounded-3xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold inline-flex items-center gap-1.5"><MapPin className="w-4 h-4 text-[#D95D24]" /> Saved Delivery Addresses ({savedAddresses.length})</h3>
                <button type="button" onClick={onOpenAddAddress} className="px-3 py-1.5 rounded-full bg-[#1B6B3A] text-white text-xs font-bold inline-flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Add Address
                </button>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {savedAddresses.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-white border border-dashed border-[#DCD7CD] text-xs text-[#5B645F] text-center">
                    No saved delivery addresses yet. Tap <b>+ Add Address</b> to add your own location.
                  </div>
                ) : (
                  savedAddresses.map((addr) => {
                    const isActive = addr.id === activeAddressId;
                    return (
                      <div key={addr.id} className={`p-3 rounded-2xl border flex items-center justify-between gap-2 text-xs ${isActive ? 'bg-[#EAF5EE] border-[#1B6B3A]' : 'bg-white border-[#E8E4DC]'}`}>
                        <div onClick={() => setActiveAddressId(addr.id)} className="cursor-pointer flex-1">
                          <div className="font-extrabold">{addr.label} {isActive && <span className="text-[#1B6B3A]">(Active)</span>}</div>
                          <div className="text-[#5B645F]">{addr.fullAddress}</div>
                        </div>
                        <button type="button" onClick={() => handleDeleteAddress(addr.id)} className="text-red-500 p-1.5" aria-label="Remove address">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
