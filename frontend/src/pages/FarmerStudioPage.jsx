import React, { useEffect, useState } from 'react';
import {
  Truck, Wallet, Package, Tractor, FileSpreadsheet, ShieldCheck, PauseCircle,
  PlayCircle, Trash2, Download, Plus
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { apiFetch, downloadBlobWithAuth } from '../api/client';
import { getCropImage } from '../data/fallbackListings';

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

export default function FarmerStudioPage({ onOpenListHarvest, onNotify, onReloadListings }) {
  const [subTab, setSubTab] = useState('orders');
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
    try {
      const [ordD, lstD, ledD, poolD, rfqD, gearD, profD] = await Promise.all([
        apiFetch('/api/farmer/orders'),
        apiFetch('/api/farmer/listings'),
        apiFetch('/api/farmer/ledger'),
        apiFetch('/api/farmer/pooling'),
        apiFetch('/api/rfqs'),
        apiFetch('/api/gear-rentals'),
        apiFetch('/api/user/profile'),
      ]);
      setOrders(ordD.orders || []);
      setMyListings(lstD.listings || []);
      setLedger(ledD);
      setClusters(poolD.clusters || []);
      setRfqs(rfqD.rfqs || []);
      setGearList(gearD.gear || []);
      if (profD?.profile) {
        setFpoForm({
          farm_location: profD.profile.farm_location || '',
          fpo_name: profD.profile.fpo_name || '',
          upi_payout_id: profD.profile.upi_payout_id || '',
          organic_cert_id: profD.profile.organic_cert_id || '',
        });
      }
    } catch (err) {
      onNotify('error', err.message || 'Could not load Farmer Studio.');
    }
  };

  useEffect(() => {
    loadStudio();
  }, []);

  const handleUpdateStage = async (orderId, stage) => {
    try {
      const d = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ stage }),
      });
      setOrders((prev) => prev.map((o) => (o.order_id === orderId ? d.order : o)));
      if (d.email_notified && d.recipient) {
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

  const handleBookGear = async (gearId) => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const d = await apiFetch(`/api/gear-rentals/${gearId}/book`, {
        method: 'POST',
        body: JSON.stringify({ start_date: today, days: 1 }),
      });
      onNotify('success', `Equipment booked! Total: ₹${d.booking.total_cost}`);
    } catch (err) {
      onNotify('error', err.message);
    }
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
          <button type="button" onClick={onOpenListHarvest} className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#D95D24] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5">
            <Plus className="w-4 h-4" /> List New Harvest
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto sm:flex-wrap no-scrollbar pb-1 text-xs font-bold">
          {[
            ['orders', 'Incoming Orders & Escrow', Truck],
            ['inventory', 'Inventory Manager', Package],
            ['ledger', 'Khata Ledger & Pooling', Wallet],
            ['rfqs', 'B2B Bulk RFQs', FileSpreadsheet],
            ['gear', 'Kisan Gear Share', Tractor],
            ['kyc', 'FPO & Organic KYC', ShieldCheck],
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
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

        {subTab === 'inventory' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {myListings.map((item) => (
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
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-white p-2 rounded-xl border border-[#E8E4DC]">Price: <b>₹{item.price_per_kg}/kg</b></div>
                    <div className="bg-white p-2 rounded-xl border border-[#E8E4DC]">Stock: <b>{item.quantity_kg} kg</b></div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <button type="button" onClick={() => handlePatchListing(item.id, { quantity_kg: Number(item.quantity_kg) + 25 })} className="px-2.5 py-1.5 rounded-lg bg-white border border-[#DCD7CD] font-bold">+25 kg Restock</button>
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

        {subTab === 'ledger' && ledger && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5]">
                <div className="text-[11px] font-bold text-[#1B6B3A] uppercase">Gross Sales</div>
                <div className="text-2xl font-extrabold mt-1">₹{ledger.gross_earnings.toFixed(0)}</div>
              </div>
              <div className="p-4 rounded-2xl bg-white border border-[#E8E4DC]">
                <div className="text-[11px] font-bold text-[#5B645F] uppercase">Settled Payouts</div>
                <div className="text-2xl font-extrabold text-[#1B6B3A] mt-1">₹{ledger.settled_payout.toFixed(0)}</div>
              </div>
              <div className="p-4 rounded-2xl bg-[#FFF7ED] border border-[#FED7AA]">
                <div className="text-[11px] font-bold text-[#9A3412] uppercase">In Escrow</div>
                <div className="text-2xl font-extrabold text-[#D95D24] mt-1">₹{ledger.escrow_held.toFixed(0)}</div>
              </div>
              <div className="p-4 rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE]">
                <div className="text-[11px] font-bold text-[#4338CA] uppercase">Broker Fees Saved</div>
                <div className="text-2xl font-extrabold text-[#4338CA] mt-1">₹{ledger.commission_saved.toFixed(0)}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 bg-[#FAF8F5] rounded-2xl border border-[#E8E4DC] p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <div className="font-extrabold text-sm">Direct Payout vs Middleman Savings Chart</div>
                  <button type="button" onClick={handleDownloadLoanPdf} className="px-3.5 py-1.5 rounded-full bg-[#1B6B3A] text-white text-xs font-bold inline-flex items-center gap-1">
                    <Download className="w-3.5 h-3.5" /> KCC Loan Income PDF
                  </button>
                </div>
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
              </div>
              <div className="lg:col-span-5 bg-[#FAF8F5] rounded-2xl border border-[#E8E4DC] p-5 space-y-3">
                <div className="font-extrabold text-sm">Shared Village Vehicle Pooling (Porter Mini-Tempo)</div>
                <div className="space-y-2">
                  {clusters.slice(0, 5).map((c) => (
                    <div key={c.district} className="p-3 rounded-xl bg-white border border-[#E8E4DC] flex justify-between items-center text-xs">
                      <div>
                        <div className="font-extrabold">{c.district}</div>
                        <div className="text-[#5B645F]">{c.partner_farmers} farmers &bull; {c.pooled_kg} kg pooled</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] font-extrabold">-{c.freight_saving_pct}% Freight</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {subTab === 'rfqs' && (
          <div className="space-y-3">
            {rfqs.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#5B645F]">No institutional B2B bulk RFQs open right now.</div>
            ) : (
              rfqs.map((r) => (
                <div key={r.id} className="p-4 rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs space-y-1">
                    <div className="font-extrabold text-sm">{r.crop} — {r.quantity_kg} kg ({r.delivery_city})</div>
                    <div className="text-[#5B645F]">Buyer: {r.buyer_name} &bull; Max Target: ₹{r.max_price_per_kg}/kg &bull; Existing Bids: {r.bids?.length || 0}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      placeholder="Your ₹/kg"
                      value={bidPrices[r.id] || ''}
                      onChange={(e) => setBidPrices((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      className="w-28 px-3 py-1.5 rounded-lg border border-[#DCD7CD] bg-white text-xs"
                    />
                    <button type="button" onClick={() => handleSubmitBid(r.id)} className="px-4 py-1.5 rounded-lg bg-[#1B6B3A] text-white text-xs font-bold">Submit Quote</button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {subTab === 'gear' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {gearList.map((g) => (
              <div key={g.id} className="rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] overflow-hidden flex flex-col justify-between group hover:border-[#1B6B3A] transition">
                <div className="relative h-44 w-full bg-[#EFECE4] overflow-hidden">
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
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-extrabold text-sm text-[#1A1F1C]">{g.title}</div>
                    <div className="text-xs text-[#5B645F]">{g.owner_name} &bull; {g.location}</div>
                    <div className="text-xs text-[#5B645F]">{g.specs}</div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-[#E8E4DC]">
                    <span className="text-base font-extrabold text-[#1B6B3A]">₹{g.rate_per_day}/day</span>
                    <button type="button" onClick={() => handleBookGear(g.id)} className="px-4 py-2 rounded-full bg-[#D95D24] hover:bg-[#B84A19] text-white text-xs font-bold transition">Book Today</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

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
