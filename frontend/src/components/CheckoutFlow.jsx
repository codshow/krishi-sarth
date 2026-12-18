import React, { useState } from 'react';
import { X, ArrowLeft, Lock, CheckCircle2, ShieldCheck, Recycle, Truck, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { getLocalizedCrop } from '../data/languages';
import { downloadOfficialBillPdf } from '../utils/invoicePdf';
import { checkDeliveryAddressUnder50Km, lookupIndianPinCode } from '../utils/location';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export default function CheckoutFlow({
  buyItem,
  cartCheckoutItems = [],
  activeAddress = null,
  buyQty,
  setBuyQty,
  deliveryMode,
  setDeliveryMode,
  deliverySlot,
  setDeliverySlot,
  useHaritCredits,
  setUseHaritCredits,
  crateReturn,
  setCrateReturn,
  haritCredits = 0,
  buyerName,
  setBuyerName,
  buyerPhone,
  setBuyerPhone,
  buyerAddress,
  setBuyerAddress,
  paymentPageOpen,
  setPaymentPageOpen,
  paymentMethod,
  setPaymentMethod,
  upiId,
  setUpiId,
  cardDetails,
  setCardDetails,
  selectedBank,
  setSelectedBank,
  orderLoading,
  confirmedOrder,
  modalGrandTotal,
  lang,
  t,
  onCloseAll,
  onPlaceOrder,
  onGoOrders,
  onOpenTrace,
  onNotify,
}) {
  const [checkoutPin, setCheckoutPin] = useState('');
  const [checkoutPinStatus, setCheckoutPinStatus] = useState('');
  const isCartMode = !buyItem && cartCheckoutItems.length > 0;
  const activeTarget = buyItem || cartCheckoutItems[0] || null;
  if (!activeTarget && !confirmedOrder) return null;

  const handleCheckoutPinChange = async (rawVal) => {
    const clean = rawVal.replace(/\D/g, '').slice(0, 6);
    setCheckoutPin(clean);
    setCheckoutPinStatus('');
    if (clean.length < 6) return;
    setCheckoutPinStatus('Looking up PIN...');
    try {
      const info = await lookupIndianPinCode(clean);
      const areaParts = [info.city, info.district, info.state].filter(Boolean);
      const areaSuffix = `${areaParts.join(', ')} - ${clean}`;
      const current = String(buyerAddress || '').trim();
      if (!current) {
        setBuyerAddress(areaSuffix);
      } else if (!current.includes(clean)) {
        const cleanedPrefix = current.replace(/,\s*$/, '');
        setBuyerAddress(`${cleanedPrefix}, ${areaSuffix}`);
      }
      setCheckoutPinStatus(`✓ ${areaParts.join(', ')}`);
    } catch {
      setCheckoutPinStatus('PIN not found — enter full address');
    }
  };

  const safeQty = buyItem
    ? buyQty === '' || buyQty === null || buyQty === undefined
      ? 0
      : Math.min(Number(buyItem.quantity_kg || 1), Math.max(1, Number(buyQty || 0)))
    : 1;
  const cropSubtotal = isCartMode
    ? round2(cartCheckoutItems.reduce((acc, it) => acc + Number(it.cart_qty_kg || 1) * Number(it.price_per_kg || 0), 0))
    : buyItem
      ? round2(safeQty * Number(buyItem.price_per_kg || 0))
      : 0;
  const maxDist = isCartMode
    ? Math.max(...cartCheckoutItems.map((i) => Number(i.distance_km || 10)), 10)
    : Number(buyItem?.distance_km || 10);
  const deliveryCharge = deliveryMode === 'delivery' ? round2(45 + maxDist * 4.5) : 0;
  const creditDiscount = useHaritCredits ? round2(Math.min(Number(haritCredits || 0), cropSubtotal * 0.2)) : 0;
  const computedGrand = round2(Math.max(0, cropSubtotal + deliveryCharge - creditDiscount));
  const displayGrandTotal = !isCartMode && modalGrandTotal > 0 && !useHaritCredits ? modalGrandTotal : computedGrand;

  const summaryLabel = isCartMode
    ? `${cartCheckoutItems.length} Farm Lots (${cartCheckoutItems.map((i) => getLocalizedCrop(i.crop, lang)).slice(0, 2).join(', ')}${cartCheckoutItems.length > 2 ? '...' : ''})`
    : buyItem
      ? `${getLocalizedCrop(buyItem.crop, lang)} (${safeQty} kg × ₹${buyItem.price_per_kg}${t.perKg})`
      : '';

  const radiusLock = deliveryMode === 'delivery'
    ? checkDeliveryAddressUnder50Km(isCartMode ? cartCheckoutItems : buyItem, buyerAddress, activeAddress)
    : { ok: true, reason: '' };

  const upiPayload = activeTarget
    ? `upi://pay?pa=6203295300@upi&pn=Krishi-Sarthi&am=${displayGrandTotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent(activeTarget.crop)}`
    : '';

  return (
    <>
      {activeTarget && !paymentPageOpen && !confirmedOrder && (
        <div
          onClick={onCloseAll}
          className="fixed inset-0 bg-black/55 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-2xl border border-[#E8E4DC] space-y-2.5 sm:space-y-3 max-h-[92vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-[#DCD7CD] mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base sm:text-lg font-extrabold truncate pr-2">
                {isCartMode ? `Checkout (${cartCheckoutItems.length} items)` : `${t.buy} ${getLocalizedCrop(buyItem.crop, lang)}`}
              </h3>
              <button type="button" onClick={onCloseAll} aria-label="Close Checkout" className="p-1.5 rounded-full hover:bg-[#FAF8F5]"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-2.5">
              {activeAddress && (
                <div className="px-2.5 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#E8E4DC] flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#5B645F] truncate">Saved: <b>{activeAddress.label}</b></span>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeAddress.recipientName) setBuyerName(activeAddress.recipientName);
                      if (activeAddress.recipientPhone) setBuyerPhone(activeAddress.recipientPhone);
                      if (activeAddress.pincode) setCheckoutPin(activeAddress.pincode);
                      if (activeAddress.fullAddress) {
                        const suffix = [activeAddress.city, activeAddress.district, activeAddress.state]
                          .filter(Boolean)
                          .join(', ');
                        const pinPart = activeAddress.pincode ? ` - ${activeAddress.pincode}` : '';
                        const base = activeAddress.fullAddress.trim();
                        const combined =
                          suffix && !base.toLowerCase().includes((activeAddress.city || '').toLowerCase())
                            ? `${base}, ${suffix}${pinPart}`
                            : `${base}${pinPart && !base.includes(activeAddress.pincode) ? pinPart : ''}`;
                        setBuyerAddress(combined);
                      }
                    }}
                    className="px-2.5 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] font-extrabold shrink-0"
                  >
                    Fill Saved
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <input value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder="Recipient Name *" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
                <input value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} inputMode="tel" placeholder="10-Digit Mobile *" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setDeliveryMode('delivery')} className={`py-2 px-2.5 rounded-xl border text-[11px] sm:text-xs font-bold ${deliveryMode === 'delivery' ? 'border-[#1B6B3A] bg-[#EAF5EE] text-[#1B6B3A]' : 'border-[#DCD7CD]'}`}>
                  Delivery (+&#8377;{round2(45 + maxDist * 4.5)})
                </button>
                <button type="button" onClick={() => setDeliveryMode('pickup')} className={`py-2 px-2.5 rounded-xl border text-[11px] sm:text-xs font-bold ${deliveryMode === 'pickup' ? 'border-[#D95D24] bg-[#FFF0E8] text-[#B85422]' : 'border-[#DCD7CD]'}`}>
                  Self-Pickup (&#8377;0)
                </button>
              </div>

              {deliveryMode === 'delivery' && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      value={checkoutPin}
                      onChange={(e) => handleCheckoutPinChange(e.target.value)}
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="PIN Code (6 digits to auto-fill)"
                      className="w-44 sm:w-52 px-3 py-1.5 rounded-xl border border-[#1B6B3A]/60 bg-[#FAF8F5] text-xs font-bold tracking-wider"
                    />
                    {checkoutPinStatus && (
                      <span className="text-[11px] font-semibold text-[#1B6B3A] truncate">{checkoutPinStatus}</span>
                    )}
                  </div>
                  <input value={buyerAddress} onChange={(e) => setBuyerAddress(e.target.value)} placeholder="Complete Delivery Address *" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
                </div>
              )}

              <div className={`grid ${!isCartMode && buyItem ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#6B726E] mb-0.5 truncate">Delivery Slot</label>
                  <select value={deliverySlot} onChange={(e) => setDeliverySlot(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs font-semibold">
                    <option value="">Select slot...</option>
                    <option>Dawn (6 AM - 9 AM)</option>
                    <option>Afternoon (12 - 3 PM)</option>
                    <option>Evening (5 - 8 PM)</option>
                  </select>
                </div>

                {!isCartMode && buyItem && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#6B726E] mb-0.5 truncate">QTY (MAX {buyItem.quantity_kg} KG)</label>
                    <input
                      type="number"
                      min={1}
                      max={buyItem.quantity_kg}
                      value={buyQty}
                      placeholder="Qty (kg)"
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') { setBuyQty(''); return; }
                        const maxAvail = Math.max(1, Number(buyItem.quantity_kg || 1));
                        const parsed = Math.floor(Number(raw));
                        if (!Number.isNaN(parsed)) setBuyQty(Math.min(maxAvail, Math.max(1, parsed)));
                      }}
                      className="w-full px-2.5 py-2 rounded-xl border-2 border-[#1B6B3A] text-xs sm:text-sm font-bold"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5 bg-[#FAF8F5] p-3 rounded-2xl border border-[#ECE7DD] text-xs">
                {Number(haritCredits) > 0 && (
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="font-semibold text-[#1B6B3A]">Redeem Krishi Cash (₹{Number(haritCredits).toFixed(0)} bal)</span>
                    <input type="checkbox" checked={useHaritCredits} onChange={(e) => setUseHaritCredits(e.target.checked)} className="w-4 h-4 accent-[#1B6B3A]" />
                  </label>
                )}
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="font-semibold text-[#5B645F] inline-flex items-center gap-1"><Recycle className="w-3.5 h-3.5 text-[#1B6B3A]" /> Return Reusable Crate (+₹10 Bonus Krishi Cash)</span>
                  <input type="checkbox" checked={crateReturn} onChange={(e) => setCrateReturn(e.target.checked)} className="w-4 h-4 accent-[#1B6B3A]" />
                </label>
              </div>

              {!radiusLock.ok && (
                <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold">
                  {radiusLock.reason}
                </div>
              )}

              <div className="flex justify-between items-center pt-2 border-t border-[#E8E4DC]">
                <span className="font-bold text-sm">{t.totalPayable}</span>
                <span className="text-xl font-extrabold text-[#1B6B3A]">&#8377;{displayGrandTotal.toFixed(2)}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const cleanDigits = buyerPhone.replace(/\D/g, '');
                  if (!buyerName.trim() || cleanDigits.length < 10) {
                    onNotify('error', 'Please enter Recipient Full Name and a valid 10-digit Mobile Number.');
                    return;
                  }
                  if (deliveryMode === 'delivery' && !buyerAddress.trim()) {
                    onNotify('error', 'Please enter Complete Delivery Address.');
                    return;
                  }
                  if (deliveryMode === 'delivery' && !radiusLock.ok) {
                    onNotify('error', radiusLock.reason);
                    return;
                  }
                  if (!deliverySlot) {
                    onNotify('error', 'Please select a preferred delivery slot.');
                    return;
                  }
                  if (!isCartMode && (!buyQty || Number(buyQty) < 1)) {
                    onNotify('error', 'Please enter Quantity (kg).');
                    return;
                  }
                  if (!isCartMode) setBuyQty(safeQty);
                  setPaymentPageOpen(true);
                }}
                className="w-full py-3.5 rounded-full bg-[#1B6B3A] text-white font-extrabold text-sm"
              >
                {t.proceedPayment}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTarget && paymentPageOpen && !confirmedOrder && (
        <div className="fixed inset-0 bg-[#F7F5F0] z-50 overflow-y-auto">
          <div className="bg-white/95 backdrop-blur-md border-b border-[#E8E4DC] sticky top-0 z-10 shadow-sm">
            <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-8 h-12 sm:h-16 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPaymentPageOpen(false)}
                className="px-2.5 sm:px-3 py-1.5 rounded-full bg-[#FAF8F5] border border-[#E8E4DC] hover:bg-[#EFECE4] inline-flex items-center gap-1 text-xs sm:text-sm font-bold shrink-0 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Back
              </button>
              <span className="font-extrabold text-xs sm:text-sm text-[#1A1F1C] truncate">
                <span className="sm:hidden">Secure Checkout</span>
                <span className="hidden sm:inline">Krishi-Sarthi Secure Checkout</span>
              </span>
              <span className="px-2 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] sm:text-xs font-extrabold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span className="sm:hidden">Escrow</span>
                <span className="hidden sm:inline">Escrow Protected</span>
              </span>
            </div>
          </div>
          <div className="w-full max-w-5xl mx-auto px-2.5 sm:px-8 py-3 sm:py-7 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-7">
            <div className="lg:col-span-5 bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-3.5 sm:p-6 space-y-2.5 sm:space-y-3 h-fit shadow-sm">
              <div className="flex items-center justify-between gap-2 border-b border-[#F0ECE4] pb-2 sm:pb-3">
                <h3 className="font-extrabold text-sm sm:text-base text-[#1A1F1C]">{t.orderSummary}</h3>
                <span className="lg:hidden px-2.5 py-0.5 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-xs font-extrabold">
                  &#8377;{displayGrandTotal.toFixed(2)}
                </span>
              </div>
              <div className="text-xs sm:text-sm font-bold text-[#1A1F1C] leading-snug">{summaryLabel}</div>
              <div className="text-[11px] sm:text-xs text-[#5B645F] leading-snug">
                Delivering to: <b className="text-[#1A1F1C]">{buyerName}</b> ({deliveryMode === 'delivery' ? buyerAddress : activeTarget.location})
              </div>
              <div className="text-[11px] sm:text-xs text-[#1B6B3A] font-semibold inline-flex items-center gap-1">
                <Truck className="w-3.5 h-3.5 shrink-0" /> {deliverySlot}
              </div>
              <div className="pt-2 border-t border-[#F0ECE4] space-y-1 text-[11px] sm:text-xs text-[#5B645F]">
                <div className="flex justify-between">
                  <span>Produce Subtotal</span>
                  <span className="font-semibold text-[#1A1F1C]">&#8377;{cropSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{deliveryMode === 'delivery' ? 'Porter / Rapido Delivery' : 'Self-Pickup at Farm Gate'}</span>
                  <span className="font-semibold text-[#1A1F1C]">{deliveryCharge > 0 ? `₹${deliveryCharge.toFixed(2)}` : 'FREE'}</span>
                </div>
                {creditDiscount > 0 && (
                  <div className="flex justify-between text-[#1B6B3A] font-bold">
                    <span>Krishi Cash Redeemed</span>
                    <span>-&#8377;{creditDiscount.toFixed(2)}</span>
                  </div>
                )}
              </div>
              <div className="flex justify-between pt-2.5 border-t border-[#E8E4DC] font-extrabold text-base sm:text-lg text-[#1B6B3A]">
                <span>{t.totalPayable}</span>
                <span>&#8377;{displayGrandTotal.toFixed(2)}</span>
              </div>
              <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-[#EAF5EE] text-[10px] sm:text-[11px] font-semibold text-[#1B6B3A] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Payment stays in Escrow until you share your 4-digit Delivery OTP upon fresh receipt.</span>
              </div>
            </div>
            <form onSubmit={onPlaceOrder} className="lg:col-span-7 bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-3.5 sm:p-7 space-y-3.5 sm:space-y-5 shadow-sm">
              <h2 className="text-base sm:text-xl font-extrabold text-[#1A1F1C]">{t.choosePayment}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                {['UPI', 'Card', 'NetBanking', 'COD'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`py-2 sm:py-2.5 rounded-xl border text-xs font-extrabold transition ${
                      paymentMethod === m ? 'bg-[#1F2421] text-white border-[#1F2421]' : 'bg-[#FAF8F5] border-[#DCD7CD] text-[#1A1F1C]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              {paymentMethod === 'UPI' && (
                <div className="p-3 sm:p-4 rounded-2xl bg-[#FAF8F5] border border-[#ECE7DD] flex flex-col sm:flex-row items-center gap-3 sm:gap-4">
                  <div className="bg-white p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border border-[#E8E4DC] shrink-0">
                    <QRCodeSVG value={upiPayload} size={104} level="M" />
                  </div>
                  <div className="flex-1 space-y-2 w-full min-w-0 text-center sm:text-left">
                    <div className="text-xs font-extrabold text-[#1B6B3A]">Scan with GPay / PhonePe / Paytm</div>
                    <input
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="Enter UPI ID (name@ybl)"
                      className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm"
                    />
                    <a
                      href={upiPayload}
                      className="inline-flex items-center justify-center sm:justify-start gap-1 text-[11px] font-extrabold text-[#1B6B3A] hover:underline"
                    >
                      Open UPI App Directly &rarr;
                    </a>
                  </div>
                </div>
              )}
              {paymentMethod === 'Card' && (
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <input required inputMode="numeric" maxLength={19} value={cardDetails.number} onChange={(e) => setCardDetails({ ...cardDetails, number: e.target.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim() })} placeholder="16-Digit Card Number" className="col-span-2 px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
                  <input required value={cardDetails.name} onChange={(e) => setCardDetails({ ...cardDetails, name: e.target.value })} placeholder="Name on Card" className="col-span-2 px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
                  <input
                    required
                    inputMode="numeric"
                    maxLength={5}
                    value={cardDetails.expiry}
                    onChange={(e) => {
                      const d = e.target.value.replace(/\D/g, '').slice(0, 4);
                      const formatted = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
                      setCardDetails({ ...cardDetails, expiry: formatted });
                    }}
                    placeholder="MM/YY"
                    className="px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm"
                  />
                  <input
                    required
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={cardDetails.cvv}
                    onChange={(e) => setCardDetails({ ...cardDetails, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                    placeholder="CVV"
                    className="px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm"
                  />
                </div>
              )}
              {paymentMethod === 'NetBanking' && (
                <select required value={selectedBank} onChange={(e) => setSelectedBank(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm bg-white">
                  <option value="">Select Bank...</option>
                  <option>State Bank of India (SBI)</option>
                  <option>HDFC Bank</option>
                  <option>ICICI Bank</option>
                  <option>Punjab National Bank (PNB)</option>
                </select>
              )}
              {paymentMethod === 'COD' && (
                <div className="p-3 sm:p-4 rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] text-xs font-semibold text-[#9A3412]">
                  Pay ₹{displayGrandTotal.toFixed(2)} directly via cash or UPI upon {deliveryMode === 'delivery' ? 'doorstep delivery' : 'farm-gate pickup'}.
                </div>
              )}
              <button type="submit" disabled={orderLoading} className="w-full py-3 sm:py-3.5 rounded-full bg-[#1B6B3A] hover:bg-[#14522C] text-white font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-1.5 disabled:opacity-60 shadow-sm transition">
                <Lock className="w-4 h-4 shrink-0" />
                {orderLoading ? 'Verifying & Placing Order...' : `${t.confirmPay} ₹${displayGrandTotal.toFixed(2)}`}
              </button>
            </form>
          </div>
        </div>
      )}

      {confirmedOrder && (
        <div
          onClick={onCloseAll}
          className="fixed inset-0 bg-black/55 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-7 shadow-2xl border border-[#E8E4DC] space-y-3.5 sm:space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-[#DCD7CD] mx-auto sm:hidden" />
            <div className="flex items-center justify-between border-b border-[#F0ECE4] pb-3">
              <h3 className="text-lg sm:text-xl font-extrabold inline-flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6 text-[#1B6B3A] shrink-0" /> {t.orderConfirmed}
              </h3>
              <button type="button" onClick={onCloseAll} aria-label="Close confirmation" className="p-1.5 rounded-full hover:bg-[#FAF8F5]"><X className="w-5 h-5" /></button>
            </div>
            <div className="rounded-2xl border-2 border-[#CBE7D5] bg-[#FAFDFB] p-3.5 sm:p-4 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span><b>Order ID:</b> {confirmedOrder.order_id}</span>
                {confirmedOrder.delivery_otp && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#1B6B3A] text-white font-extrabold">OTP: {confirmedOrder.delivery_otp}</span>
                )}
              </div>
              <div><b>Produce:</b> {confirmedOrder.crop} ({confirmedOrder.quantity_kg} kg)</div>
              <div><b>Recipient:</b> {confirmedOrder.buyer_name} ({confirmedOrder.delivery_address || confirmedOrder.buyer_address})</div>
              <div><b>Slot:</b> {confirmedOrder.delivery_slot || 'Dawn Harvest'} &bull; <b>Saved:</b> {confirmedOrder.food_miles_saved_km || 18} km</div>
              <div><b>Total Paid:</b> <span className="text-[#1B6B3A] font-extrabold text-sm">&#8377;{Number(confirmedOrder.grand_total).toFixed(2)}</span></div>
              <div className="text-[#1B6B3A] font-semibold pt-0.5">
                {confirmedOrder.email_sent
                  ? '✓ PDF Tax Invoice has also been emailed to your inbox.'
                  : '✓ Invoice & Harvest QR Traceability ready below.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!downloadOfficialBillPdf(confirmedOrder)) {
                  onNotify('error', 'Please allow popups to download/print the PDF Bill.');
                }
              }}
              className="w-full py-3 rounded-full bg-[#D95D24] hover:bg-[#B84A19] text-white font-extrabold text-xs sm:text-sm"
            >
              &#128196; {t.downloadPdf}
            </button>
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              {onOpenTrace && (
                <button type="button" onClick={() => { onCloseAll(); onOpenTrace(confirmedOrder.order_id); }} className="py-2.5 rounded-full border border-[#4338CA] text-[#4338CA] font-bold text-[11px] sm:text-xs inline-flex items-center justify-center gap-1 whitespace-nowrap">
                  <QrCode className="w-3.5 h-3.5 shrink-0" /> Trace
                </button>
              )}
              <button type="button" onClick={() => { onCloseAll(); onGoOrders(); }} className="py-2.5 rounded-full border border-[#1B6B3A] text-[#1B6B3A] font-bold text-[11px] sm:text-xs whitespace-nowrap">
                {t.orders}
              </button>
              <button type="button" onClick={onCloseAll} className="py-2.5 rounded-full bg-[#1B6B3A] text-white font-bold text-[11px] sm:text-xs whitespace-nowrap">
                {t.doneBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
