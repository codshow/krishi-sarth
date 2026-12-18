import React, { useEffect, useState } from 'react';
import {
  Truck, Wallet, Package, Tractor, FileSpreadsheet, ShieldCheck, PauseCircle,
  PlayCircle, Trash2, Download, Plus, Calendar, RefreshCw, Search, X, CheckCircle2, Edit3, Camera
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { apiFetch, downloadBlobWithAuth } from '../api/client';
import { getCropImage } from '../data/fallbackListings';
import { compressImageFile } from '../utils/imageCompress';

const GEAR_IMAGES = [
  { match: ['tractor', 'tillage', 'rotavator'], img: 'https://images.unsplash.com/photo-1530267981375-f0de937f5f13?auto=format&fit=crop&w=900&q=80' },
  { match: ['cold', 'storage', 'crate'], img: 'https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=900&q=80' },
  { match: ['spray', 'knapsack', 'bio-spray'], img: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=900&q=80' },
  { match: ['laser', 'seeder', 'drill', 'precision'], img: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=900&q=80' },
  { match: ['soil', 'npk', 'probe', 'moisture'], img: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=80' },
  { match: ['dryer', 'grain', 'post-harvest', 'solar'], img: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=900&q=80' },
];

const getGearImage = (gear) => {
  if (gear?.image_url) return gear.image_url;
  const hay = `${gear?.title || ''} ${gear?.category || ''} ${gear?.specs || ''}`.toLowerCase();
  for (const rule of GEAR_IMAGES) {
    if (rule.match.some((kw) => hay.includes(kw))) return rule.img;
  }
  return 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=900&q=80';
};

export default function FarmerStudioPage({
  onOpenListHarvest,
  onNotify,
  onReloadListings,
  initialSubTab = 'orders',
  onSubTabChange,
  refreshKey = 0,
}) {
  const [subTab, setSubTab] = useState(initialSubTab || 'orders');
  const [gearBookings, setGearBookings] = useState([]);
  const [bookingSchedule, setBookingSchedule] = useState({});
  const [bookingBusyId, setBookingBusyId] = useState(null);
  const [gearCategoryFilter, setGearCategoryFilter] = useState('All');
  const [gearSearch, setGearSearch] = useState('');
  const [showListGearForm, setShowListGearForm] = useState(false);
  const [newGear, setNewGear] = useState({ title: '', category: 'Tractor & Tillage', location: '', rate_per_day: '', specs: '', image_url: '' });
  const [creatingGear, setCreatingGear] = useState(false);
  const [studioLoading, setStudioLoading] = useState(true);
  const [studioError, setStudioError] = useState('');
  const [editingListingId, setEditingListingId] = useState(null);
  const [editListingForm, setEditListingForm] = useState({ price_per_kg: '', quantity_kg: '' });

  useEffect(() => {
    if (initialSubTab && ['orders', 'inventory', 'ledger', 'rfqs', 'gear', 'kyc'].includes(initialSubTab)) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const switchSubTab = (next) => {
    setSubTab(next);
    onSubTabChange?.(next);
  };
  const [orders, setOrders] = useState([]);
  const [myListings, setMyListings] = useState([]);
  const [ledger, setLedger] = useState(null);
  const [clusters, setClusters] = useState([]);
  const [rfqs, setRfqs] = useState([]);
  const [gearList, setGearList] = useState([]);
  const [otpInputs, setOtpInputs] = useState({});
  const [bidPrices, setBidPrices] = useState({});
  const [fpoForm, setFpoForm] = useState({ farm_location: '', fpo_name: '', upi_payout_id: '', organic_cert_id: '' });

  const loadStudio = async () => {
    setStudioLoading(true);
    setStudioError('');
    try {
      const results = await Promise.allSettled([
        apiFetch('/api/farmer/orders'),
        apiFetch('/api/farmer/listings'),
        apiFetch('/api/farmer/ledger'),
        apiFetch('/api/farmer/pooling'),
        apiFetch('/api/rfqs'),
        apiFetch('/api/gear-rentals'),
        apiFetch('/api/gear-bookings'),
        apiFetch('/api/user/profile'),
      ]);
      const [ordR, lstR, ledR, poolR, rfqR, gearR, bookR, profR] = results;
      if (ordR.status === 'fulfilled') setOrders(ordR.value.orders || []);
      if (lstR.status === 'fulfilled') setMyListings(lstR.value.listings || []);
      if (ledR.status === 'fulfilled') setLedger(ledR.value);
      if (poolR.status === 'fulfilled') setClusters(poolR.value.clusters || []);
      if (rfqR.status === 'fulfilled') setRfqs(rfqR.value.rfqs || []);
      if (gearR.status === 'fulfilled') setGearList(gearR.value.gear || []);
      if (bookR.status === 'fulfilled') setGearBookings(bookR.value.bookings || []);
      if (profR.status === 'fulfilled' && profR.value?.profile) {
        setFpoForm({
          farm_location: profR.value.profile.farm_location || '',
          fpo_name: profR.value.profile.fpo_name || '',
          upi_payout_id: profR.value.profile.upi_payout_id || '',
          organic_cert_id: profR.value.profile.organic_cert_id || '',
        });
      }
      const failedCount = results.filter((r) => r.status === 'rejected').length;
      if (failedCount === results.length) {
        setStudioError('Could not reach Farmer Studio server. Tap Refresh to retry.');
      }
    } catch (err) {
      setStudioError(err.message || 'Could not load Farmer Studio.');
    } finally {
      setStudioLoading(false);
    }
  };

  useEffect(() => {
    loadStudio();
  }, [refreshKey]);

  const handleUpdateStage = async (orderId, stage) => {
    try {
      const d = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ stage }),
      });
      setOrders((prev) => prev.map((o) => (o.order_id === orderId ? d.order : o)));
      if (d.logistics_dispatch?.dispatched) {
        onNotify('success', `Order ${orderId} packed & rider booked via ${d.logistics_dispatch.logistics_partner} (${d.logistics_dispatch.tracking_id}).`);
      } else if (d.email_notified && d.recipient) {
        onNotify('success', `Order ${orderId} updated to ${stage} & Delivery OTP emailed to ${d.recipient}.`);
      } else {
        onNotify('success', `Order ${orderId} updated to ${stage}.`);
      }
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleSendDeliveryOtp = async (orderId) => {
    try {
      const d = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}/send-delivery-otp`, {
        method: 'POST',
      });
      onNotify('success', `4-digit Delivery OTP emailed to ${d.recipient}.`);
    } catch (err) {
      onNotify('error', err.message || 'Could not email Delivery OTP.');
    }
  };

  const handleVerifyOtp = async (orderId) => {
    const otp = (otpInputs[orderId] || '').trim();
    if (!otp) return;
    try {
      const d = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}/verify-delivery`, {
        method: 'POST',
        body: JSON.stringify({ otp }),
      });
      setOrders((prev) => prev.map((o) => (o.order_id === orderId ? d.order : o)));
      onNotify('success', `Delivery OTP verified! Escrow funds released for ${orderId}.`);
      loadStudio();
    } catch (err) {
      onNotify('error', err.message || 'Invalid Delivery OTP');
    }
  };

  const handlePatchListing = async (id, patch) => {
    try {
      const d = await apiFetch(`/api/listings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setMyListings((prev) => prev.map((x) => (x.id === id ? d.listing : x)));
      onReloadListings?.();
      onNotify('success', 'Harvest inventory updated.');
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleDeleteListing = async (id) => {
    try {
      await apiFetch(`/api/listings/${id}`, { method: 'DELETE' });
      setMyListings((prev) => prev.filter((x) => x.id !== id));
      onReloadListings?.();
      onNotify('info', 'Listing removed.');
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleDownloadLoanPdf = async () => {
    try {
      await downloadBlobWithAuth('/api/farmer/ledger/pdf', 'Krishi-Sarthi_Khata_Statement.pdf');
      onNotify('success', 'Downloaded KCC Loan-Proof Khata PDF.');
    } catch (err) {
      onNotify('error', err.message || 'Download failed');
    }
  };

  const handleSubmitBid = async (rfqId) => {
    const p = Number(bidPrices[rfqId] || 0);
    if (!p) return;
    try {
      await apiFetch(`/api/rfqs/${rfqId}/bids`, {
        method: 'POST',
        body: JSON.stringify({ price_per_kg: p, delivery_days: 2, note: 'Direct farm gate quality lot' }),
      });
      onNotify('success', 'Direct farmer quote submitted!');
      loadStudio();
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleBookGear = async (gearId) => {
    const sched = bookingSchedule[gearId] || {};
    const startDate = sched.start_date || todayIso;
    const days = Math.max(1, Math.min(90, Number(sched.days || 1)));
    setBookingBusyId(gearId);
    try {
      const d = await apiFetch(`/api/gear-rentals/${gearId}/book`, {
        method: 'POST',
        body: JSON.stringify({ start_date: startDate, days }),
      });
      if (d?.booking) {
        setGearBookings((prev) => [d.booking, ...prev.filter((b) => b.id !== d.booking.id)]);
      }
      onNotify('success', `Tractor / Gear Booked (#${d.booking.id})! Start: ${startDate}, Total: ₹${d.booking.total_cost}`);
    } catch (err) {
      onNotify('error', err.message || 'Could not complete gear booking.');
    } finally {
      setBookingBusyId(null);
    }
  };

  const handleCancelGearBooking = async (bookingId) => {
    try {
      const d = await apiFetch(`/api/gear-bookings/${bookingId}/cancel`, { method: 'POST' });
      if (d?.booking) {
        setGearBookings((prev) => prev.map((b) => (b.id === bookingId ? d.booking : b)));
      }
      onNotify('info', `Booking #${bookingId} cancelled.`);
    } catch (err) {
      onNotify('error', err.message || 'Could not cancel booking.');
    }
  };

  const handleCreateGear = async (e) => {
    e.preventDefault();
    if (!newGear.title.trim() || !newGear.location.trim() || Number(newGear.rate_per_day) <= 0) {
      onNotify('error', 'Please fill Equipment Title, Location, and Daily Rate.');
      return;
    }
    setCreatingGear(true);
    try {
      const d = await apiFetch('/api/gear-rentals', {
        method: 'POST',
        body: JSON.stringify({
          title: newGear.title.trim(),
          category: newGear.category || 'Tractor & Tillage',
          location: newGear.location.trim(),
          rate_per_day: Number(newGear.rate_per_day),
          specs: newGear.specs.trim(),
          image_url: newGear.image_url || '',
        }),
      });
      if (d?.gear) {
        setGearList((prev) => [d.gear, ...prev]);
      }
      setNewGear({ title: '', category: 'Tractor & Tillage', location: '', rate_per_day: '', specs: '', image_url: '' });
      setShowListGearForm(false);
      onNotify('success', `${d.gear.title} listed on Kisan Gear Share!`);
    } catch (err) {
      onNotify('error', err.message || 'Could not list equipment.');
    } finally {
      setCreatingGear(false);
    }
  };

  const handleToggleGear = async (gearId) => {
    try {
      const d = await apiFetch(`/api/gear-rentals/${gearId}/toggle`, { method: 'POST' });
      if (d?.gear) {
        setGearList((prev) => prev.map((g) => (g.id === gearId ? d.gear : g)));
        onNotify('success', d.gear.available ? 'Equipment marked Available.' : 'Equipment paused.');
      }
    } catch (err) {
      onNotify('error', err.message || 'Could not update equipment status.');
    }
  };

  const handleSaveListingEdit = async (id) => {
    const price = Number(editListingForm.price_per_kg);
    const qty = Number(editListingForm.quantity_kg);
    if (price <= 0 || qty < 0) {
      onNotify('error', 'Enter a valid price and stock quantity.');
      return;
    }
    await handlePatchListing(id, { price_per_kg: price, quantity_kg: qty });
    setEditingListingId(null);
  };

  const handleSaveFpo = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/farmer/profile', { method: 'POST', body: JSON.stringify(fpoForm) });
      onNotify('success', 'FPO & KYC Organic certification details saved for Admin verification.');
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const chartData = (ledger?.transactions || []).slice(0, 6).reverse().map((tx) => ({
    name: tx.order_id.replace('KS-ORD-', '#'),
    payout: tx.net_payout_inr,
    saved: Math.round(tx.gross_inr * 0.28),
  }));

  return (
    <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-8 shadow-sm space-y-4 sm:space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0ECE4] pb-3.5">
          <div>
            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] sm:text-[11px] font-extrabold uppercase">Farmer Seller Operating System</span>
            <h2 className="text-xl sm:text-3xl font-extrabold mt-1">Kisan Studio &amp; Direct Fulfillment</h2>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={loadStudio}
              disabled={studioLoading}
              className="px-3.5 py-2.5 rounded-full bg-[#FAF8F5] border border-[#DCD7CD] hover:border-[#1B6B3A] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${studioLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button type="button" onClick={onOpenListHarvest} className="flex-1 sm:flex-initial px-5 py-2.5 rounded-full bg-[#D95D24] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" /> List New Harvest
            </button>
          </div>
        </div>

        {studioError && (
          <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-center justify-between gap-2">
            <span>{studioError}</span>
            <button type="button" onClick={loadStudio} className="px-3 py-1 rounded-full bg-red-600 text-white text-[11px]">Retry</button>
          </div>
        )}

        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto sm:flex-wrap no-scrollbar pb-1 text-xs font-bold">
          {[
            ['orders', `Orders & Escrow (${orders.length})`, Truck],
            ['inventory', `Inventory (${myListings.filter((x) => x.is_mine !== false).length})`, Package],
            ['ledger', 'Khata Ledger & Pooling', Wallet],
            ['rfqs', `B2B RFQs (${rfqs.length})`, FileSpreadsheet],
            ['gear', `Tractor & Gear (${gearList.length})`, Tractor],
            ['kyc', 'FPO & Organic KYC', ShieldCheck],
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchSubTab(id)}
              className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-full inline-flex items-center gap-1.5 transition shrink-0 whitespace-nowrap ${
                subTab === id ? 'bg-[#1B6B3A] text-white' : 'bg-[#FAF8F5] border border-[#DCD7CD] text-[#1A1F1C]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>

        {subTab === 'orders' && (
          <div className="space-y-3">
            {orders.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#5B645F]">No incoming orders yet.</div>
            ) : (
              orders.map((o) => (
                <div key={o.order_id} className="p-4 rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] space-y-3">
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <div>
                      <div className="text-sm font-extrabold">{o.order_id} &bull; {o.crop} ({o.quantity_kg} kg)</div>
                      <div className="text-[#5B645F]">Buyer: {o.buyer_name} ({o.buyer_phone}) &bull; {o.delivery_address}</div>
                      <div className="text-[11px] text-[#5B645F] mt-0.5">
                        Logistics: <b>{o.logistics_partner || 'Hyperlocal Partner'}</b> ({o.tracking_id})
                        {o.tracking_url && (
                          <>
                            {' • '}
                            <a href={o.tracking_url} target="_blank" rel="noreferrer" className="text-[#0F766E] font-bold underline">
                              Track Live &#8599;
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-base text-[#1B6B3A]">₹{Number(o.crop_subtotal || o.grand_total).toFixed(2)}</div>
                      <div className="text-[11px] font-bold">Escrow: {o.escrow_status || 'HELD'} &bull; Stage: {o.tracking_stage || 'confirmed'}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {['packed', 'picked_up', 'out_for_delivery'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleUpdateStage(o.order_id, st)}
                        className="px-3 py-1.5 rounded-full bg-white border border-[#1B6B3A] text-[#1B6B3A] text-[11px] font-bold hover:bg-[#EAF5EE]"
                      >
                        Mark {st.replace(/_/g, ' ')}
                      </button>
                    ))}
                    {o.escrow_status !== 'RELEASED' && o.tracking_stage !== 'cancelled' && (
                      <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto lg:ml-auto">
                        <button
                          type="button"
                          onClick={() => handleSendDeliveryOtp(o.order_id)}
                          className="px-3 py-1.5 rounded-lg bg-[#FFF0E8] border border-[#F5C5A8] text-[#B85422] text-[11px] font-bold"
                        >
                          Email OTP to Buyer
                        </button>
                        <input
                          value={otpInputs[o.order_id] || ''}
                          onChange={(e) => setOtpInputs((prev) => ({ ...prev, [o.order_id]: e.target.value }))}
                          placeholder="Buyer 4-digit OTP"
                          className="flex-1 sm:flex-none min-w-[110px] sm:w-32 px-2.5 py-1.5 rounded-lg border border-[#DCD7CD] bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleVerifyOtp(o.order_id)}
                          className="px-3 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-xs font-bold"
                        >
                          Verify &amp; Release Escrow
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {subTab === 'inventory' && (() => {
          const ownListings = myListings.filter((x) => x.is_mine !== false);
          const previewListings = myListings.filter((x) => x.is_mine === false);
          return (
            <div className="space-y-5">
              {ownListings.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-[#1B6B3A] bg-[#FAF8F5] text-center space-y-2.5">
                  <div className="text-sm font-extrabold text-[#1A1F1C]">You haven&apos;t published any personal harvest lots yet</div>
                  <p className="text-xs text-[#5B645F]">Publish your farm produce to manage live stock, pause/resume sales, and accept zero-commission orders.</p>
                  <button
                    type="button"
                    onClick={onOpenListHarvest}
                    className="px-5 py-2 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Publish My First Harvest
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {ownListings.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] overflow-hidden flex flex-col">
                      <div className="relative h-36 w-full bg-[#EFECE4] overflow-hidden">
                        <img
                          src={getCropImage(item)}
                          onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }}
                          alt={item.crop}
                          className="w-full h-full object-cover"
                        />
                        <span className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shadow-sm ${item.paused ? 'bg-amber-100 text-amber-800' : 'bg-[#EAF5EE] text-[#1B6B3A]'}`}>
                          {item.paused ? 'Paused' : 'Active'}
                        </span>
                      </div>
                      <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="font-extrabold text-sm">{item.crop}</div>
                          <div className="text-[11px] text-[#5B645F]">{item.farmer} &bull; {item.location}</div>
                        </div>
                        {editingListingId === item.id ? (
                          <div className="space-y-2 bg-white p-2.5 rounded-xl border border-[#CBE7D5]">
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="number"
                                min={1}
                                value={editListingForm.price_per_kg}
                                onChange={(e) => setEditListingForm((p) => ({ ...p, price_per_kg: e.target.value }))}
                                placeholder="₹/kg"
                                className="px-2 py-1.5 rounded-lg border border-[#DCD7CD] text-xs"
                              />
                              <input
                                type="number"
                                min={0}
                                value={editListingForm.quantity_kg}
                                onChange={(e) => setEditListingForm((p) => ({ ...p, quantity_kg: e.target.value }))}
                                placeholder="Qty kg"
                                className="px-2 py-1.5 rounded-lg border border-[#DCD7CD] text-xs"
                              />
                            </div>
                            <div className="flex gap-1.5">
                              <button type="button" onClick={() => handleSaveListingEdit(item.id)} className="flex-1 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-[11px] font-bold">Save</button>
                              <button type="button" onClick={() => setEditingListingId(null)} className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#DCD7CD] text-[11px] font-bold">Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-white p-2 rounded-xl border border-[#E8E4DC]">Price: <b>₹{item.price_per_kg}/kg</b></div>
                            <div className="bg-white p-2 rounded-xl border border-[#E8E4DC]">Stock: <b>{item.quantity_kg} kg</b></div>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingListingId(item.id);
                              setEditListingForm({ price_per_kg: String(item.price_per_kg), quantity_kg: String(item.quantity_kg) });
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-[#DCD7CD] font-bold inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3 text-[#1B6B3A]" /> Edit
                          </button>
                          <button type="button" onClick={() => handlePatchListing(item.id, { quantity_kg: Number(item.quantity_kg) + 25 })} className="px-2.5 py-1.5 rounded-lg bg-white border border-[#DCD7CD] font-bold">+25 kg</button>
                          <button type="button" onClick={() => handlePatchListing(item.id, { paused: !item.paused })} className="px-2.5 py-1.5 rounded-lg bg-white border border-[#DCD7CD] font-bold inline-flex items-center gap-1">
                            {item.paused ? <PlayCircle className="w-3 h-3 text-[#1B6B3A]" /> : <PauseCircle className="w-3 h-3 text-[#D95D24]" />}
                            {item.paused ? 'Resume' : 'Pause'}
                          </button>
                          <button type="button" onClick={() => handleDeleteListing(item.id)} className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 font-bold inline-flex items-center gap-1">
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {previewListings.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-[#F0ECE4]">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-[#5B645F]">
                    Marketplace Rate Benchmark Reference (Partner Farms)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    {previewListings.map((item) => (
                      <div key={item.id} className="rounded-xl border border-[#E8E4DC] bg-white p-3 flex items-center gap-3">
                        <img
                          src={getCropImage(item)}
                          onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }}
                          alt={item.crop}
                          className="w-12 h-12 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0 text-xs">
                          <div className="font-extrabold truncate">{item.crop}</div>
                          <div className="text-[11px] text-[#5B645F] truncate">{item.farmer} &bull; ₹{item.price_per_kg}/kg</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {subTab === 'ledger' && (() => {
          const safeLedger = ledger || { gross_earnings: 0, settled_payout: 0, escrow_held: 0, commission_saved: 0, transactions: [] };
          return (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5]">
                  <div className="text-[11px] font-bold text-[#1B6B3A] uppercase">Gross Sales</div>
                  <div className="text-2xl font-extrabold mt-1">₹{Number(safeLedger.gross_earnings || 0).toFixed(0)}</div>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-[#E8E4DC]">
                  <div className="text-[11px] font-bold text-[#5B645F] uppercase">Settled Payouts</div>
                  <div className="text-2xl font-extrabold text-[#1B6B3A] mt-1">₹{Number(safeLedger.settled_payout || 0).toFixed(0)}</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#FFF7ED] border border-[#FED7AA]">
                  <div className="text-[11px] font-bold text-[#9A3412] uppercase">In Escrow</div>
                  <div className="text-2xl font-extrabold text-[#D95D24] mt-1">₹{Number(safeLedger.escrow_held || 0).toFixed(0)}</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE]">
                  <div className="text-[11px] font-bold text-[#4338CA] uppercase">Broker Fees Saved</div>
                  <div className="text-2xl font-extrabold text-[#4338CA] mt-1">₹{Number(safeLedger.commission_saved || 0).toFixed(0)}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 bg-[#FAF8F5] rounded-2xl border border-[#E8E4DC] p-5 space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div className="font-extrabold text-sm">Direct Payout vs Middleman Savings Chart</div>
                    <button type="button" onClick={handleDownloadLoanPdf} className="px-3.5 py-1.5 rounded-full bg-[#1B6B3A] text-white text-xs font-bold inline-flex items-center gap-1">
                      <Download className="w-3.5 h-3.5" /> KCC Loan Income PDF
                    </button>
                  </div>
                  {chartData.length === 0 ? (
                    <div className="h-44 flex items-center justify-center text-xs text-[#5B645F] bg-white rounded-xl border border-dashed border-[#DCD7CD] px-4 text-center">
                      No settled sales yet. Once customers buy your harvests, payout &amp; commission savings bars appear here.
                    </div>
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData}>
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="payout" name="Direct Payout (₹)" fill="#1B6B3A" radius={[6, 6, 0, 0]} />
                          <Bar dataKey="saved" name="Middleman Saved (₹)" fill="#D95D24" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
                <div className="lg:col-span-5 bg-[#FAF8F5] rounded-2xl border border-[#E8E4DC] p-5 space-y-3">
                  <div className="font-extrabold text-sm">Shared Village Vehicle Pooling (Porter Mini-Tempo)</div>
                  <div className="space-y-2">
                    {clusters.length === 0 ? (
                      <div className="p-3 rounded-xl bg-white border border-[#E8E4DC] text-xs text-[#5B645F]">Pooling clusters will appear as district orders build up.</div>
                    ) : (
                      clusters.slice(0, 5).map((c) => (
                        <div key={c.district} className="p-3 rounded-xl bg-white border border-[#E8E4DC] flex justify-between items-center text-xs">
                          <div>
                            <div className="font-extrabold">{c.district}</div>
                            <div className="text-[#5B645F]">{c.partner_farmers} farmers &bull; {c.pooled_kg} kg pooled</div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] font-extrabold">-{c.freight_saving_pct}% Freight</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {subTab === 'rfqs' && (
          <div className="space-y-3">
            {rfqs.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#5B645F]">No institutional B2B bulk RFQs open right now.</div>
            ) : (
              rfqs.map((r) => (
                <div key={r.id} className="p-4 rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-sm text-[#1A1F1C]">{r.crop} — {r.quantity_kg} kg</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] font-extrabold uppercase">{r.frequency || 'weekly'}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${r.status === 'awarded' ? 'bg-amber-100 text-amber-800' : 'bg-[#EEF2FF] text-[#4338CA]'}`}>
                          {r.status || 'open'}
                        </span>
                      </div>
                      <div className="text-[#5B645F]">Buyer: <b>{r.buyer_name}</b> ({r.delivery_city}) &bull; Max Target: <b>₹{r.max_price_per_kg}/kg</b> &bull; Quotes: <b>{r.bids?.length || 0}</b></div>
                      {r.notes && <div className="text-[11px] text-[#4A524D]">{r.notes}</div>}
                    </div>
                    {r.status !== 'awarded' && (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          placeholder="Your ₹/kg"
                          value={bidPrices[r.id] || ''}
                          onChange={(e) => setBidPrices((prev) => ({ ...prev, [r.id]: e.target.value }))}
                          className="w-28 px-3 py-1.5 rounded-lg border border-[#DCD7CD] bg-white text-xs"
                        />
                        <button type="button" onClick={() => handleSubmitBid(r.id)} className="px-4 py-1.5 rounded-lg bg-[#1B6B3A] hover:bg-[#14522C] text-white text-xs font-bold">Submit Quote</button>
                      </div>
                    )}
                  </div>
                  {Array.isArray(r.bids) && r.bids.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#E8E4DC]">
                      {r.bids.map((b) => (
                        <span key={b.id} className="px-2.5 py-1 rounded-full bg-white border border-[#DCD7CD] text-[11px] font-semibold text-[#1A1F1C]">
                          {b.farmer_name}: <b className="text-[#1B6B3A]">₹{b.price_per_kg}/kg</b> ({b.delivery_days}d)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {subTab === 'gear' && (() => {
          const categories = ['All', ...Array.from(new Set(gearList.map((g) => g.category).filter(Boolean)))];
          const q = gearSearch.trim().toLowerCase();
          const visibleGear = gearList.filter((g) => {
            if (gearCategoryFilter !== 'All' && g.category !== gearCategoryFilter) return false;
            if (q && !`${g.title} ${g.category} ${g.location} ${g.specs}`.toLowerCase().includes(q)) return false;
            return true;
          });
          return (
            <div className="space-y-5">
              {/* Top Controls: Search, Category Pills & List Tractor CTA */}
              <div className="bg-[#FAF8F5] p-3.5 sm:p-4 rounded-2xl border border-[#E8E4DC] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-[#5B645F] absolute left-3 top-2.5" />
                    <input
                      type="search"
                      value={gearSearch}
                      onChange={(e) => setGearSearch(e.target.value)}
                      placeholder="Search tractor, rotavator, sprayer, cold room, location..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowListGearForm((s) => !s)}
                    className="px-4 py-2 rounded-full bg-[#1B6B3A] hover:bg-[#14522C] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    {showListGearForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    {showListGearForm ? 'Close Form' : 'List My Tractor / Gear'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 text-[11px] font-bold">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setGearCategoryFilter(cat)}
                      className={`px-3 py-1 rounded-full shrink-0 transition ${
                        gearCategoryFilter === cat ? 'bg-[#D95D24] text-white' : 'bg-white border border-[#DCD7CD] text-[#4A524D]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {showListGearForm && (
                  <form onSubmit={handleCreateGear} className="bg-white p-4 rounded-2xl border border-[#CBE7D5] space-y-2.5">
                    <div className="text-xs font-extrabold text-[#1B6B3A]">Earn Extra Income — Rent Out Your Tractor / Farm Equipment</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      <input
                        required
                        value={newGear.title}
                        onChange={(e) => setNewGear({ ...newGear, title: e.target.value })}
                        placeholder="e.g. Swaraj 744 Tractor + Trolley"
                        className="px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs"
                      />
                      <select
                        value={newGear.category}
                        onChange={(e) => setNewGear({ ...newGear, category: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs bg-white"
                      >
                        <option>Tractor &amp; Tillage</option>
                        <option>Harvester</option>
                        <option>Bio-Spray Gear</option>
                        <option>Precision Seeder</option>
                        <option>Cold Storage</option>
                        <option>Post-Harvest</option>
                        <option>Soil Testing</option>
                      </select>
                      <input
                        required
                        value={newGear.location}
                        onChange={(e) => setNewGear({ ...newGear, location: e.target.value })}
                        placeholder="Village, District, State"
                        className="px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs"
                      />
                      <input
                        required
                        type="number"
                        min={50}
                        value={newGear.rate_per_day}
                        onChange={(e) => setNewGear({ ...newGear, rate_per_day: e.target.value })}
                        placeholder="Rate ₹/day (e.g. 950)"
                        className="px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={newGear.specs}
                        onChange={(e) => setNewGear({ ...newGear, specs: e.target.value })}
                        placeholder="HP, attachments included, driver included, hrs/day..."
                        className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs"
                      />
                      <label className="px-3.5 py-2 rounded-full bg-[#EAF5EE] hover:bg-[#CBE7D5] text-[#1B6B3A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                        <Camera className="w-3.5 h-3.5" /> {newGear.image_url ? 'Photo Ready' : 'Upload Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            try {
                              const compressed = await compressImageFile(f, 800, 0.78);
                              setNewGear((prev) => ({ ...prev, image_url: compressed }));
                            } catch (err) {
                              onNotify('error', err.message || 'Could not process image.');
                            }
                          }}
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={creatingGear}
                        className="px-5 py-2 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold"
                      >
                        {creatingGear ? 'Publishing...' : 'Publish Gear'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* My Confirmed & Past Gear Bookings */}
              {gearBookings.length > 0 && (
                <div className="bg-[#EAF5EE] border border-[#CBE7D5] rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[#1B6B3A] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> My Tractor &amp; Equipment Bookings ({gearBookings.length})
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {gearBookings.map((b) => (
                      <div key={b.id} className="bg-white rounded-xl border border-[#CBE7D5] p-3 text-xs space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-extrabold text-[#1A1F1C] leading-snug">{b.gear_title || `Gear #${b.gear_id}`}</div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${b.status === 'cancelled' ? 'bg-red-50 text-red-700' : 'bg-[#EAF5EE] text-[#1B6B3A]'}`}>
                            {b.status}
                          </span>
                        </div>
                        <div className="text-[#5B645F]">{b.gear_location}</div>
                        <div className="flex items-center justify-between pt-1 border-t border-[#F0ECE4]">
                          <span>
                            <Calendar className="w-3 h-3 inline mr-1 text-[#1B6B3A]" />
                            <b>{b.start_date}</b> &bull; {b.days} day(s) &bull; <b className="text-[#1B6B3A]">₹{b.total_cost}</b>
                          </span>
                          {b.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => handleCancelGearBooking(b.id)}
                              className="px-2.5 py-1 rounded-full bg-red-50 hover:bg-red-100 text-red-700 text-[10px] font-bold"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Equipment Rental Catalog */}
              {visibleGear.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#5B645F]">No matching tractors or equipment found.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {visibleGear.map((g) => {
                    const sched = bookingSchedule[g.id] || { start_date: todayIso, days: 1 };
                    const daysNum = Math.max(1, Number(sched.days || 1));
                    const estTotal = Math.round(Number(g.rate_per_day || 0) * daysNum);
                    return (
                      <div key={g.id} className="rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] overflow-hidden flex flex-col justify-between group hover:border-[#1B6B3A] transition">
                        <div className="relative h-40 w-full bg-[#EFECE4] overflow-hidden">
                          <img
                            src={getGearImage(g)}
                            onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }}
                            alt={g.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] font-extrabold uppercase shadow-sm">
                            {g.category}
                          </span>
                          <span className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-extrabold shadow-sm ${g.available === 0 ? 'bg-amber-100 text-amber-800' : 'bg-white/95 text-[#1B6B3A]'}`}>
                            {g.available === 0 ? 'Paused' : 'Available'}
                          </span>
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-1">
                            <div className="font-extrabold text-sm text-[#1A1F1C]">{g.title}</div>
                            <div className="text-xs text-[#5B645F]">{g.owner_name} &bull; {g.location}</div>
                            {g.specs && <div className="text-xs text-[#5B645F]">{g.specs}</div>}
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px] bg-white p-2.5 rounded-xl border border-[#E8E4DC]">
                            <div>
                              <label className="block text-[10px] font-bold text-[#5B645F] mb-0.5">Start Date</label>
                              <input
                                type="date"
                                min={todayIso}
                                value={sched.start_date || todayIso}
                                onChange={(e) =>
                                  setBookingSchedule((prev) => ({
                                    ...prev,
                                    [g.id]: { ...sched, start_date: e.target.value },
                                  }))
                                }
                                className="w-full px-2 py-1 rounded-lg border border-[#DCD7CD] text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-[#5B645F] mb-0.5">Days</label>
                              <input
                                type="number"
                                min={1}
                                max={90}
                                value={daysNum}
                                onChange={(e) =>
                                  setBookingSchedule((prev) => ({
                                    ...prev,
                                    [g.id]: { ...sched, days: Math.max(1, Number(e.target.value || 1)) },
                                  }))
                                }
                                className="w-full px-2 py-1 rounded-lg border border-[#DCD7CD] text-xs"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E8E4DC]">
                            <div>
                              <div className="text-sm font-extrabold text-[#1B6B3A]">₹{g.rate_per_day}/day</div>
                              <div className="text-[10px] font-bold text-[#5B645F]">Est. Total: ₹{estTotal}</div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {(() => {
                                try {
                                  const raw = localStorage.getItem('ks_user_session');
                                  const me = raw ? JSON.parse(raw) : null;
                                  if (me && (me.role === 'admin' || me.email?.toLowerCase() === g.owner_email?.toLowerCase())) {
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleGear(g.id)}
                                        className="px-2.5 py-2 rounded-full bg-white border border-[#DCD7CD] text-[11px] font-bold"
                                      >
                                        {g.available === 0 ? 'Enable' : 'Pause'}
                                      </button>
                                    );
                                  }
                                } catch {}
                                return null;
                              })()}
                              <button
                                type="button"
                                disabled={g.available === 0 || bookingBusyId === g.id}
                                onClick={() => handleBookGear(g.id)}
                                className={`px-4 py-2 rounded-full text-white text-xs font-bold transition ${
                                  g.available === 0
                                    ? 'bg-gray-400 cursor-not-allowed'
                                    : 'bg-[#D95D24] hover:bg-[#B84A19]'
                                }`}
                              >
                                {bookingBusyId === g.id ? 'Booking...' : g.available === 0 ? 'Paused' : 'Book Tractor / Gear'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {subTab === 'kyc' && (
          <form onSubmit={handleSaveFpo} className="max-w-xl bg-[#FAF8F5] rounded-2xl border border-[#E8E4DC] p-3.5 sm:p-5 space-y-2.5">
            <h3 className="font-extrabold text-sm sm:text-base">FPO &amp; Organic KYC</h3>
            <div className="grid grid-cols-2 gap-2">
              <input value={fpoForm.farm_location} onChange={(e) => setFpoForm({ ...fpoForm, farm_location: e.target.value })} placeholder="Village, District, State" className="col-span-2 px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
              <input value={fpoForm.fpo_name} onChange={(e) => setFpoForm({ ...fpoForm, fpo_name: e.target.value })} placeholder="FPO Name (opt)" className="px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
              <input value={fpoForm.organic_cert_id} onChange={(e) => setFpoForm({ ...fpoForm, organic_cert_id: e.target.value })} placeholder="Organic / Kisan ID" className="px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
              <input value={fpoForm.upi_payout_id} onChange={(e) => setFpoForm({ ...fpoForm, upi_payout_id: e.target.value })} placeholder="Payout UPI ID (farmer@sbi)" className="col-span-2 px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
            </div>
            <button type="submit" className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold">Save &amp; Verify</button>
          </form>
        )}
      </div>
    </section>
  );
}
