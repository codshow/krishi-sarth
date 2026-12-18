import React, { useState } from 'react';
import {
  PackageCheck, QrCode, RotateCcw, Star, XCircle, Heart, CalendarClock,
  ShoppingBag, FileSpreadsheet, ShieldCheck, CheckCircle2, Plus
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { getLocalizedCrop } from '../data/languages';
import { getCropImage } from '../data/fallbackListings';
import { downloadOfficialBillPdf } from '../utils/invoicePdf';

const TRACK_STAGES = [
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'packed', label: 'Packed' },
  { key: 'picked_up', label: 'Picked Up' },
  { key: 'out_for_delivery', label: 'On Way' },
  { key: 'delivered', label: 'Delivered' },
];

export default function OrdersPage({
  myOrders,
  setMyOrders,
  wishlistItems,
  subscriptions,
  setSubscriptions,
  rfqs,
  setRfqs,
  lang,
  t,
  onBrowse,
  onReorder,
  onOpenTrace,
  onToggleWishlist,
  onBuyFromWishlist,
  onNotify,
  onReloadListings,
}) {
  const [subTab, setSubTab] = useState('orders');
  const [reviewOrder, setReviewOrder] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [rfqCrop, setRfqCrop] = useState('');
  const [rfqQty, setRfqQty] = useState('');
  const [rfqCity, setRfqCity] = useState('');
  const [rfqPrice, setRfqPrice] = useState('');

  const handleCancelOrder = async (orderId) => {
    try {
      const data = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' });
      setMyOrders((prev) => prev.map((o) => (o.order_id === orderId ? data.order : o)));
      onReloadListings?.();
      onNotify('info', `Order ${orderId} cancelled & harvest stock restored.`);
    } catch (err) {
      onNotify('error', err.message || 'Could not cancel order.');
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewOrder) return;
    try {
      await apiFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          order_id: reviewOrder.order_id,
          listing_id: reviewOrder.listing_id,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      onNotify('success', 'Thank you! Your harvest freshness rating is published.');
      setReviewOrder(null);
      setReviewComment('');
      onReloadListings?.();
    } catch (err) {
      onNotify('error', err.message || 'Could not submit review.');
    }
  };

  const handleToggleSubscription = async (subId) => {
    try {
      const data = await apiFetch(`/api/subscriptions/${subId}/toggle`, { method: 'POST' });
      setSubscriptions((prev) => prev.map((s) => (s.id === subId ? data.subscription : s)));
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleCreateRfq = async (e) => {
    e.preventDefault();
    if (!rfqCrop.trim() || !rfqCity.trim()) return;
    try {
      const data = await apiFetch('/api/rfqs', {
        method: 'POST',
        body: JSON.stringify({
          crop: rfqCrop.trim(),
          quantity_kg: Number(rfqQty || 100),
          frequency: 'weekly',
          delivery_city: rfqCity.trim(),
          max_price_per_kg: Number(rfqPrice || 35),
          notes: 'Direct bulk farm procurement',
        }),
      });
      setRfqs((prev) => [data.rfq, ...prev]);
      setRfqCrop('');
      onNotify('success', 'Bulk RFQ posted to verified local farmers!');
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleAcceptBid = async (rfqId, bidId) => {
    try {
      const data = await apiFetch(`/api/rfqs/${rfqId}/accept/${bidId}`, { method: 'POST' });
      setRfqs((prev) => prev.map((r) => (r.id === rfqId ? data.rfq : r)));
      onNotify('success', 'Farmer bid accepted!');
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  return (
    <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-8 shadow-sm space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0ECE4] pb-3.5">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <PackageCheck className="w-6 h-6 sm:w-7 sm:h-7 text-[#1B6B3A] shrink-0" />
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold">{t.orders}</h2>
              <p className="text-xs text-[#5B645F]">Live tracking, Escrow OTP, saved farms, boxes &amp; bulk buying</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto sm:flex-wrap no-scrollbar max-w-full pb-0.5 text-xs font-bold">
            {[
              ['orders', `Orders (${myOrders.length})`],
              ['wishlist', `Saved (${wishlistItems.length})`],
              ['subs', `Boxes (${subscriptions.length})`],
              ['rfq', `Bulk RFQs (${rfqs.length})`],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`px-3.5 py-1.5 sm:py-2 rounded-full transition shrink-0 whitespace-nowrap ${
                  subTab === id ? 'bg-[#1B6B3A] text-white' : 'bg-[#FAF8F5] border border-[#DCD7CD] text-[#1A1F1C]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {subTab === 'orders' && (
          myOrders.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <div className="text-sm font-bold text-[#5B645F]">{t.noOrdersYet}</div>
              <button type="button" onClick={onBrowse} className="px-6 py-2.5 rounded-full bg-[#1B6B3A] text-white text-xs font-bold">
                {t.navMarket} &rarr;
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {myOrders.map((ord) => {
                const curStage = ord.tracking_stage || 'confirmed';
                const stageIdx = TRACK_STAGES.findIndex((s) => s.key === curStage);
                const isCancelled = curStage === 'cancelled';
                const canCancel = !isCancelled && ['confirmed', 'packed'].includes(curStage);
                return (
                  <div key={ord.order_id} className="p-5 rounded-3xl border border-[#E8E4DC] bg-[#FAF8F5] space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-extrabold text-[#1A1F1C]">{getLocalizedCrop(ord.crop, lang)} ({ord.quantity_kg} kg)</span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#DCD7CD] text-[11px] font-bold">{ord.order_id}</span>
                          {ord.delivery_otp && !isCancelled && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#1B6B3A] text-white text-[11px] font-extrabold inline-flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" /> Delivery OTP: {ord.delivery_otp}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#5B645F] mt-1">
                          {ord.farmer} ({ord.farm_location}) &bull; {t.deliveredTo} {ord.delivery_address || ord.buyer_address}
                        </div>
                        <div className="text-[11px] text-[#1B6B3A] font-semibold mt-0.5">
                          {ord.delivery_slot || 'Dawn Harvest'} &bull; Escrow: <b>{ord.escrow_status || 'HELD'}</b> &bull; {ord.food_miles_saved_km || 18} km Food Miles Saved
                        </div>
                        <div className="text-[11px] text-[#5B645F] mt-0.5">
                          Logistics: <b>{ord.logistics_partner || 'Hyperlocal Partner'}</b> ({ord.tracking_id})
                          {ord.driver_name ? ` • Rider: ${ord.driver_name}${ord.driver_phone ? ` (${ord.driver_phone})` : ''}` : ''}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-extrabold text-[#1B6B3A]">&#8377;{Number(ord.grand_total).toFixed(2)}</div>
                        <div className="text-[11px] text-[#6B726E]">{ord.payment_method} &bull; {ord.payment_status}</div>
                      </div>
                    </div>

                    {isCancelled ? (
                      <div className="px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                        {ord.order_status || 'Cancelled & Stock Restored'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                        {TRACK_STAGES.map((st, idx) => {
                          const done = stageIdx >= idx;
                          return (
                            <div key={st.key} className="text-center space-y-1">
                              <div className={`h-2 rounded-full ${done ? 'bg-[#1B6B3A]' : 'bg-[#E5E0D5]'}`} />
                              <div className={`text-[10px] font-bold ${done ? 'text-[#1B6B3A]' : 'text-[#8A928D]'}`}>{st.label}</div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (!downloadOfficialBillPdf(ord)) onNotify('error', 'Allow popups to download PDF Bill.');
                        }}
                        className="px-3.5 py-2 rounded-full bg-[#1B6B3A] text-white text-xs font-bold"
                      >
                        &#128196; PDF Invoice
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenTrace(ord.order_id)}
                        className="px-3.5 py-2 rounded-full bg-white border border-[#4338CA] text-[#4338CA] text-xs font-bold inline-flex items-center gap-1"
                      >
                        <QrCode className="w-3.5 h-3.5" /> Origin Trace
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorder(ord)}
                        className="px-3.5 py-2 rounded-full bg-white border border-[#1B6B3A] text-[#1B6B3A] text-xs font-bold inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reorder
                      </button>
                      {!isCancelled && ord.tracking_url && (
                        <a
                          href={ord.tracking_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3.5 py-2 rounded-full bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          Track Live &#8599;
                        </a>
                      )}
                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => setReviewOrder(ord)}
                          className="px-3.5 py-2 rounded-full bg-white border border-[#F59E0B] text-[#B45309] text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Star className="w-3.5 h-3.5" /> Rate Harvest
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(ord.order_id)}
                          className="px-3.5 py-2 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {subTab === 'wishlist' && (
          wishlistItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#5B645F]">
              Tap the Heart icon on any produce card in Siddha-Vyapar to save your favorite farms here.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {wishlistItems.map((it) => (
                <div key={it.id} className="rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] overflow-hidden flex flex-col justify-between">
                  <div className="relative h-36 w-full bg-[#EFECE4] overflow-hidden">
                    <img
                      src={getCropImage(it)}
                      onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }}
                      alt={it.crop}
                      className="w-full h-full object-cover"
                    />
                    <button type="button" onClick={() => onToggleWishlist(it)} className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-white/90 text-red-500 shadow-sm">
                      <Heart className="w-4 h-4 fill-current" />
                    </button>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="font-extrabold text-sm">{getLocalizedCrop(it.crop, lang)}</div>
                      <div className="text-xs text-[#5B645F]">{it.farmer} &bull; {it.location}</div>
                      <div className="text-base font-extrabold text-[#1B6B3A] mt-1">₹{it.price_per_kg}/kg</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onBuyFromWishlist(it)}
                      className="w-full py-2.5 rounded-full bg-[#D95D24] text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" /> {t.buy}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {subTab === 'subs' && (
          subscriptions.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#5B645F] space-y-2">
              <CalendarClock className="w-8 h-8 text-[#1B6B3A] mx-auto" />
              <div>No weekly Organic Kitchen Boxes yet. Add harvests to Cart and tap &ldquo;Save as Weekly Organic Box&rdquo;.</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {subscriptions.map((sub) => (
                <div key={sub.id} className="rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] overflow-hidden flex flex-col sm:flex-row">
                  <div className="sm:w-40 h-36 sm:h-auto shrink-0 bg-[#EFECE4] overflow-hidden">
                    <img
                      src="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80"
                      onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }}
                      alt={sub.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 flex-1 space-y-2">
                    <div className="flex justify-between items-center gap-2">
                      <div className="font-extrabold text-sm">{sub.title}</div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${sub.status === 'active' ? 'bg-[#EAF5EE] text-[#1B6B3A]' : 'bg-amber-100 text-amber-800'}`}>
                        {sub.status}
                      </span>
                    </div>
                    <div className="text-xs text-[#5B645F]">Every {sub.frequency} &bull; {sub.delivery_slot} &bull; Next: {sub.next_delivery_date}</div>
                    <div className="text-base font-extrabold text-[#1B6B3A]">₹{Number(sub.total_per_cycle).toFixed(2)} / cycle</div>
                    <button
                      type="button"
                      onClick={() => handleToggleSubscription(sub.id)}
                      className="px-4 py-1.5 rounded-full border border-[#1B6B3A] text-[#1B6B3A] text-xs font-bold"
                    >
                      {sub.status === 'active' ? 'Pause Box' : 'Resume Box'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {subTab === 'rfq' && (
          <div className="space-y-5">
            <form onSubmit={handleCreateRfq} className="p-3 sm:p-4 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC] grid grid-cols-2 sm:grid-cols-5 gap-2">
              <input required value={rfqCrop} onChange={(e) => setRfqCrop(e.target.value)} placeholder="Bulk Crop (Tomato)" className="px-2.5 py-1.5 sm:py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
              <input required value={rfqCity} onChange={(e) => setRfqCity(e.target.value)} placeholder="Delivery City" className="px-2.5 py-1.5 sm:py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
              <input required type="number" value={rfqQty} onChange={(e) => setRfqQty(e.target.value)} placeholder="Qty (kg)" className="px-2.5 py-1.5 sm:py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
              <input required type="number" value={rfqPrice} onChange={(e) => setRfqPrice(e.target.value)} placeholder="Max ₹/kg" className="px-2.5 py-1.5 sm:py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
              <button type="submit" className="col-span-2 sm:col-span-1 px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-bold inline-flex items-center justify-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Post RFQ
              </button>
            </form>
            <div className="space-y-3">
              {rfqs.map((r) => (
                <div key={r.id} className="p-4 rounded-2xl border border-[#E8E4DC] bg-white space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-extrabold text-sm inline-flex items-center gap-1.5"><FileSpreadsheet className="w-4 h-4 text-[#1B6B3A]" /> {r.crop} — {r.quantity_kg} kg ({r.delivery_city})</span>
                    <span className={`px-2.5 py-0.5 rounded-full font-bold ${r.status === 'awarded' ? 'bg-[#EAF5EE] text-[#1B6B3A]' : 'bg-amber-100 text-amber-800'}`}>
                      {r.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-xs text-[#5B645F]">Target Price: ₹{r.max_price_per_kg}/kg &bull; Farmer Quotes: {r.bids?.length || 0}</div>
                  {r.bids?.map((b) => (
                    <div key={b.id} className="p-2.5 rounded-xl bg-[#FAF8F5] flex items-center justify-between text-xs">
                      <span><b>{b.farmer_name}</b> quoted <b>₹{b.price_per_kg}/kg</b> (Dispatch in {b.delivery_days}d)</span>
                      {r.status === 'open' ? (
                        <button type="button" onClick={() => handleAcceptBid(r.id, b.id)} className="px-3 py-1 rounded-full bg-[#1B6B3A] text-white font-bold">Accept</button>
                      ) : r.accepted_bid_id === b.id ? (
                        <span className="text-[#1B6B3A] font-extrabold inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Awarded</span>
                      ) : null}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {reviewOrder && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitReview} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-[#E8E4DC] shadow-2xl">
            <h3 className="text-lg font-extrabold">Rate {reviewOrder.crop}</h3>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setReviewRating(n)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold ${reviewRating >= n ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#B45309]' : 'border-[#DCD7CD]'}`}
                >
                  {n} ★
                </button>
              ))}
            </div>
            <textarea rows={3} value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="Share freshness, packaging & taste feedback..." className="w-full p-3 rounded-xl border border-[#DCD7CD] text-xs" />
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setReviewOrder(null)} className="px-4 py-2 rounded-full border border-[#DCD7CD] text-xs font-bold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-full bg-[#1B6B3A] text-white text-xs font-bold">Submit Review</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
