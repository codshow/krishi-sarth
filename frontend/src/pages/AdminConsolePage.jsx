import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, HelpCircle, Package, Search, Trash2, PauseCircle, PlayCircle, RefreshCw } from 'lucide-react';
import { apiFetch } from '../api/client';

export default function AdminConsolePage({ onNotify, onReloadListings, onUnauthorized }) {
  const [data, setData] = useState(null);
  const [notesMap, setNotesMap] = useState({});
  const [catalogListings, setCatalogListings] = useState([]);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogStatus, setCatalogStatus] = useState('all');
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [bulkLocInput, setBulkLocInput] = useState('');
  const [bulkExcludeFarmer, setBulkExcludeFarmer] = useState('');
  const [bulkExcludeCrop, setBulkExcludeCrop] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  const loadAdmin = () => {
    apiFetch('/api/admin/overview')
      .then((d) => setData(d))
      .catch((err) => {
        onNotify('error', err.message || 'Admin access required.');
        if (err?.status === 401 || err?.status === 403) {
          onUnauthorized?.();
        }
      });
  };

  const loadCatalog = (q = catalogQuery, st = catalogStatus) => {
    setCatalogLoading(true);
    apiFetch(`/api/admin/listings?q=${encodeURIComponent(q)}&status=${encodeURIComponent(st)}&limit=100`)
      .then((d) => {
        setCatalogListings(d.listings || []);
        setCatalogTotal(d.total_matched ?? (d.listings || []).length);
      })
      .catch(() => {})
      .finally(() => setCatalogLoading(false));
  };

  useEffect(() => {
    loadAdmin();
    loadCatalog('', 'all');
  }, []);

  const handlePatchItem = async (id, patch, msg) => {
    try {
      await apiFetch(`/api/listings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onNotify('success', msg);
      loadCatalog();
      onReloadListings?.();
    } catch (err) {
      onNotify('error', err.message || 'Could not update listing.');
    }
  };

  const handleDeleteItem = async (id, crop) => {
    try {
      await apiFetch(`/api/listings/${id}`, { method: 'DELETE' });
      onNotify('info', `Removed ${crop} (#${id}) from catalog.`);
      loadCatalog();
      onReloadListings?.();
    } catch (err) {
      onNotify('error', err.message || 'Could not remove listing.');
    }
  };

  const handleBulkAction = async (action, overrides = null) => {
    const rawLoc = overrides?.loc ?? bulkLocInput;
    const exFarmer = overrides?.exFarmer ?? bulkExcludeFarmer;
    const exCrop = overrides?.exCrop ?? bulkExcludeCrop;
    const kws = String(rawLoc || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setBulkBusy(true);
    try {
      const res = await apiFetch('/api/admin/listings/bulk-stock', {
        method: 'POST',
        body: JSON.stringify({
          location_keywords: kws,
          exclude_farmer: exFarmer,
          exclude_crop: exCrop,
          action,
          restock_kg: 100,
        }),
      });
      onNotify('success', `Updated ${res.affected} listing(s) (${action.replace(/_/g, ' ')}).`);
      loadCatalog();
      onReloadListings?.();
    } catch (err) {
      onNotify('error', err.message || 'Bulk stock update failed.');
    } finally {
      setBulkBusy(false);
    }
  };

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

        {/* ADMIN CATALOG, OUT-OF-STOCK & REMOVAL CONTROL */}
        <div className="p-4 sm:p-5 rounded-3xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold flex items-center gap-1.5">
                <Package className="w-4 h-4 text-[#1B6B3A]" /> Catalog Stock &amp; Removal Control ({catalogTotal} matched)
              </h3>
              <p className="text-[11px] text-[#5B645F]">Mark any product Out of Stock, restore stock, pause, or permanently remove listings.</p>
            </div>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => {
                const presetLoc = 'vaishali, goraul, muzaffarpur, patna, samastipur, 844118';
                setBulkLocInput(presetLoc);
                setBulkExcludeFarmer('Kundan Kumar');
                setBulkExcludeCrop('Button mushroom');
                handleBulkAction('out_of_stock', {
                  loc: presetLoc,
                  exFarmer: 'Kundan Kumar',
                  exCrop: 'Button mushroom',
                });
              }}
              className="px-3.5 py-2 rounded-full bg-[#D95D24] hover:bg-[#B84A19] text-white text-[11px] font-extrabold transition"
            >
              PIN 844118: Keep Only Kundan&apos;s Button Mushroom
            </button>
          </div>

          {/* Bulk Location / PIN Stock Action */}
          <div className="bg-white p-3.5 rounded-2xl border border-[#E8E4DC] space-y-2.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#5B645F]">Bulk Location / PIN Code Stock Rule</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={bulkLocInput}
                onChange={(e) => setBulkLocInput(e.target.value)}
                placeholder="Locations/PIN (blank = ALL, or vaishali, goraul, patna)"
                className="px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs"
              />
              <input
                value={bulkExcludeFarmer}
                onChange={(e) => setBulkExcludeFarmer(e.target.value)}
                placeholder="Keep Farmer In Stock (e.g. Kundan Kumar)"
                className="px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs"
              />
              <input
                value={bulkExcludeCrop}
                onChange={(e) => setBulkExcludeCrop(e.target.value)}
                placeholder="Keep Crop In Stock (e.g. Button mushroom)"
                className="px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={bulkBusy} onClick={() => handleBulkAction('out_of_stock')} className="px-3.5 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold">
                Mark Others Out of Stock
              </button>
              <button type="button" disabled={bulkBusy} onClick={() => handleBulkAction('restock')} className="px-3.5 py-1.5 rounded-full bg-[#1B6B3A] hover:bg-[#14522C] text-white text-[11px] font-bold">
                Restore Stock (100 kg)
              </button>
              <button type="button" disabled={bulkBusy} onClick={() => handleBulkAction('delete')} className="px-3.5 py-1.5 rounded-full bg-white border border-red-300 text-red-700 text-[11px] font-bold">
                Remove Matching
              </button>
            </div>
          </div>

          {/* Search & Status Filter */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadCatalog(catalogQuery, catalogStatus);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#5B645F] absolute left-3 top-2.5" />
              <input
                type="search"
                value={catalogQuery}
                onChange={(e) => setCatalogQuery(e.target.value)}
                placeholder="Search crop, farmer (Kundan), or location (Vaishali, 844118)..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs"
              />
            </div>
            <select
              value={catalogStatus}
              onChange={(e) => {
                setCatalogStatus(e.target.value);
                loadCatalog(catalogQuery, e.target.value);
              }}
              className="px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs font-bold"
            >
              <option value="all">All Status</option>
              <option value="in_stock">In Stock</option>
              <option value="out_of_stock">Out of Stock</option>
              <option value="paused">Paused</option>
            </select>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-bold inline-flex items-center gap-1">
              <RefreshCw className={`w-3.5 h-3.5 ${catalogLoading ? 'animate-spin' : ''}`} /> Search
            </button>
          </form>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {catalogListings.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#5B645F]">No listings match this filter.</div>
            ) : (
              catalogListings.map((item) => {
                const oos = Number(item.quantity_kg || 0) <= 0;
                return (
                  <div key={item.id} className="p-3 rounded-2xl bg-white border border-[#E8E4DC] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-extrabold text-[#1A1F1C]">#{item.id} {item.crop}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${oos ? 'bg-red-100 text-red-700' : item.paused ? 'bg-amber-100 text-amber-800' : 'bg-[#EAF5EE] text-[#1B6B3A]'}`}>
                          {oos ? 'OUT OF STOCK' : item.paused ? 'PAUSED' : `${item.quantity_kg} kg`}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#5B645F] truncate">{item.farmer} &bull; {item.location} &bull; ₹{item.price_per_kg}/kg</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {oos ? (
                        <button type="button" onClick={() => handlePatchItem(item.id, { quantity_kg: 100, paused: false }, `Restocked ${item.crop} to 100 kg.`)} className="px-2.5 py-1 rounded-lg bg-[#EAF5EE] text-[#1B6B3A] font-bold">
                          Restock 100 kg
                        </button>
                      ) : (
                        <button type="button" onClick={() => handlePatchItem(item.id, { quantity_kg: 0 }, `${item.crop} marked Out of Stock.`)} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold">
                          Out of Stock
                        </button>
                      )}
                      <button type="button" onClick={() => handlePatchItem(item.id, { paused: !item.paused }, item.paused ? `${item.crop} resumed.` : `${item.crop} paused.`)} className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#DCD7CD] font-bold inline-flex items-center gap-1">
                        {item.paused ? <PlayCircle className="w-3 h-3 text-[#1B6B3A]" /> : <PauseCircle className="w-3 h-3 text-[#D95D24]" />}
                        {item.paused ? 'Resume' : 'Pause'}
                      </button>
                      <button type="button" onClick={() => handleDeleteItem(item.id, item.crop)} className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold inline-flex items-center gap-1">
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
