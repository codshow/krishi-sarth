import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, HelpCircle } from 'lucide-react';
import { apiFetch } from '../api/client';

export default function AdminConsolePage({ onNotify }) {
  const [data, setData] = useState(null);
  const [notesMap, setNotesMap] = useState({});

  const loadAdmin = () => {
    apiFetch('/api/admin/overview')
      .then((d) => setData(d))
      .catch((err) => onNotify('error', err.message || 'Admin access required.'));
  };

  useEffect(() => {
    loadAdmin();
  }, []);

  const handleVerifyUser = async (email, status) => {
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(email)}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ kyc_status: status }),
      });
      onNotify('success', `KYC status updated to ${status}`);
      loadAdmin();
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleTicketStatus = async (ticketId, status) => {
    try {
      const res = await apiFetch(`/api/admin/tickets/${encodeURIComponent(ticketId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, admin_note: notesMap[ticketId] || '' }),
      });
      if (res.email_notified && res.recipient) {
        onNotify('success', `Ticket ${ticketId} marked ${status} & email sent to ${res.recipient}`);
      } else if (res.recipient) {
        onNotify('info', `Ticket ${ticketId} marked ${status} (SMTP disabled; saved note for ${res.recipient}).`);
      } else {
        onNotify('info', `Ticket ${ticketId} marked ${status} (no email on ticket — phone/text contact).`);
      }
      loadAdmin();
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  if (!data) {
    return (
      <section className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 pt-8">
        <div className="bg-white rounded-3xl border border-[#E8E4DC] p-8 animate-pulse space-y-4">
          <div className="h-6 bg-[#EFECE4] rounded w-1/4" />
          <div className="h-32 bg-[#EFECE4] rounded-2xl" />
        </div>
      </section>
    );
  }

  return (
    <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-8 shadow-sm space-y-5">
        <div className="border-b border-[#F0ECE4] pb-3.5">
          <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#1F2421] text-white text-[10px] sm:text-[11px] font-extrabold uppercase">Governance &amp; Trust</span>
          <h2 className="text-xl sm:text-3xl font-extrabold mt-1 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 sm:w-7 sm:h-7 text-[#1B6B3A] shrink-0" /> Admin KYC, Tickets &amp; Impact Console
          </h2>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5]">
            <div className="text-[11px] font-bold text-[#1B6B3A] uppercase">Protected Farmer Revenue</div>
            <div className="text-2xl font-extrabold mt-1">₹{Number(data.impact?.farmer_revenue_inr || 0).toLocaleString('en-IN')}</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#FFF7ED] border border-[#FED7AA]">
            <div className="text-[11px] font-bold text-[#9A3412] uppercase">Middleman Fees Saved</div>
            <div className="text-2xl font-extrabold text-[#D95D24] mt-1">₹{Number(data.impact?.middleman_saved_inr || 0).toLocaleString('en-IN')}</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC]">
            <div className="text-[11px] font-bold text-[#5B645F] uppercase">Clean Organic Delivered</div>
            <div className="text-2xl font-extrabold mt-1">{data.impact?.organic_kg_delivered} kg</div>
          </div>
          <div className="p-4 rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE]">
            <div className="text-[11px] font-bold text-[#4338CA] uppercase">Food Miles Saved</div>
            <div className="text-2xl font-extrabold text-[#4338CA] mt-1">{data.impact?.food_miles_saved_km} km</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-3xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-3">
            <h3 className="text-base font-extrabold">Farmer / User KYC & Organic Verification</h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {data.users?.map((u) => (
                <div key={u.email} className="p-3 rounded-2xl bg-white border border-[#E8E4DC] flex flex-wrap justify-between items-center gap-2 text-xs">
                  <div>
                    <div className="font-extrabold">{u.name} <span className="text-[#5B645F] font-normal">({u.role})</span></div>
                    <div className="text-[#5B645F]">{u.email} &bull; Cert: {u.organic_cert_id || 'N/A'}</div>
                    <div className="font-bold text-[#1B6B3A]">Status: {u.kyc_status || 'unverified'}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleVerifyUser(u.email, 'verified')} className="px-2.5 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] font-bold inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Verify</button>
                    <button type="button" onClick={() => handleVerifyUser(u.email, 'rejected')} className="px-2.5 py-1 rounded-full bg-red-50 text-red-700 font-bold inline-flex items-center gap-1"><XCircle className="w-3 h-3" /> Reject</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-3xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-3">
            <h3 className="text-base font-extrabold flex items-center gap-1.5"><HelpCircle className="w-4 h-4 text-[#D95D24]" /> Support Tickets Resolution</h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {data.tickets?.length === 0 ? (
                <div className="text-xs text-[#5B645F] py-6 text-center">No support tickets submitted yet.</div>
              ) : (
                data.tickets?.map((tk) => (
                  <div key={tk.ticket_id} className="p-3 rounded-2xl bg-white border border-[#E8E4DC] space-y-2 text-xs">
                    <div className="flex justify-between font-bold">
                      <span>{tk.ticket_id} &bull; {tk.name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FFF0E8] text-[#B85422]">{tk.status || 'Open'}</span>
                    </div>
                    <div className="text-[11px] font-semibold text-[#1B6B3A]">Contact: {tk.contact}</div>
                    <div className="text-[#5B645F]">{tk.subject || tk.category}: {tk.description}</div>
                    {tk.admin_note && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-[#EAF5EE] text-[11px] text-[#1B6B3A] font-semibold">
                        Resolution Note: {tk.admin_note}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5 items-center">
                      <input
                        value={notesMap[tk.ticket_id] || ''}
                        onChange={(e) => setNotesMap((prev) => ({ ...prev, [tk.ticket_id]: e.target.value }))}
                        placeholder="Resolution note..."
                        className="flex-1 min-w-[130px] px-2.5 py-1.5 rounded-lg border border-[#DCD7CD] text-xs"
                      />
                      <button type="button" onClick={() => handleTicketStatus(tk.ticket_id, 'In Progress')} className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold">Working</button>
                      <button type="button" onClick={() => handleTicketStatus(tk.ticket_id, 'Resolved')} className="px-2.5 py-1 rounded-lg bg-[#1B6B3A] text-white font-bold">Resolve</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
