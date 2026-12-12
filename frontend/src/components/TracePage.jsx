import React, { useEffect, useState } from 'react';
import { ArrowLeft, ShieldCheck, Leaf, Truck, MapPin, Sprout } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiFetch } from '../api/client';

export default function TracePage({ orderId, onBack }) {
  const [trace, setTrace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!orderId) return;
    setLoading(true);
    setErr('');
    apiFetch(`/api/trace/${encodeURIComponent(orderId)}`)
      .then((d) => setTrace(d.trace))
      .catch((e) => setErr(e.message || 'Provenance record not found'))
      .finally(() => setLoading(false));
  }, [orderId]);

  const traceUrl = typeof window !== 'undefined' ? `${window.location.origin}/#trace/${orderId}` : `#trace/${orderId}`;

  return (
    <section className="w-full max-w-4xl mx-auto px-4 sm:px-8 pt-8 space-y-6">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm font-bold text-[#1B6B3A] hover:underline">
        <ArrowLeft className="w-4 h-4" /> Back to Marketplace
      </button>

      {loading && (
        <div className="bg-white rounded-3xl border border-[#E8E4DC] p-8 space-y-4 animate-pulse">
          <div className="h-6 bg-[#EFECE4] rounded w-1/3" />
          <div className="h-24 bg-[#EFECE4] rounded-2xl" />
        </div>
      )}

      {err && !loading && (
        <div className="bg-red-50 border border-red-200 rounded-3xl p-6 text-sm font-bold text-red-700">{err}</div>
      )}

      {trace && !loading && (
        <div className="bg-white rounded-3xl border-2 border-[#1B6B3A] p-6 sm:p-8 shadow-md space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E8E4DC] pb-5">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-xs font-extrabold uppercase">
                <ShieldCheck className="w-3.5 h-3.5" /> Verified Farm Origin Certificate
              </span>
              <h2 className="text-2xl font-extrabold text-[#1A1F1C] mt-2">{trace.crop}</h2>
              <p className="text-xs text-[#5B645F]">Order ID: <b>{trace.order_id}</b> &bull; {trace.ordered_at}</p>
            </div>
            <div className="bg-[#FAF8F5] p-3 rounded-2xl border border-[#E8E4DC] flex flex-col items-center shrink-0">
              <QRCodeSVG value={traceUrl} size={96} level="M" />
              <span className="text-[10px] font-bold text-[#5B645F] mt-1">Scan to Verify Harvest</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#ECE7DD] space-y-1.5">
              <div className="font-extrabold text-[#1B6B3A] inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> Farm & Grower</div>
              <div><b>Farmer:</b> {trace.farmer}</div>
              <div><b>Village Origin:</b> {trace.farm_location}</div>
              <div><b>Harvested:</b> {trace.harvested_at}</div>
            </div>
            <div className="p-4 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5] space-y-1.5">
              <div className="font-extrabold text-[#1B6B3A] inline-flex items-center gap-1"><Sprout className="w-3.5 h-3.5" /> Cultivation & Sustainability</div>
              <div><b>Grade:</b> {trace.organic ? '100% Organic / Zero Synthetic Urea' : 'Farm-Gate Verified Harvest'}</div>
              <div><b>Bio-Inputs:</b> {trace.bio_inputs}</div>
              <div><b>Food Miles Saved:</b> {trace.food_miles_saved_km} km vs cold-chain retail</div>
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-[#E8E4DC] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold"><Truck className="w-4 h-4 text-[#D95D24]" /> {trace.logistics_partner} ({trace.delivery_slot})</span>
            <span className="px-3 py-1 rounded-full bg-[#1B6B3A] text-white font-extrabold">{trace.order_status}</span>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase text-[#5B645F]">Traceable Harvest Lots</div>
            {trace.items?.map((it, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-[#FAF8F5] border border-[#ECE7DD] flex justify-between text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5"><Leaf className="w-3.5 h-3.5 text-[#1B6B3A]" /> {it.crop} ({it.quantity_kg} kg) &bull; {it.farmer}</span>
                <span className="text-[#1B6B3A] font-extrabold">₹{Number(it.subtotal).toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
