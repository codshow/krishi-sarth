export const downloadOfficialBillPdf = (ord) => {
  if (!ord) return false;
  const qty = Number(ord.quantity_kg || 1);
  const rate = Number(ord.price_per_kg || 0);
  const cropSub = Number(ord.crop_subtotal ?? ord.crop_total ?? qty * rate).toFixed(2);
  const delFee = Number(ord.delivery_fee ?? 0).toFixed(2);
  const creditsUsed = Number(ord.harit_credits_used ?? 0).toFixed(2);
  const grandTot = Number(ord.grand_total ?? Number(cropSub) + Number(delFee) - Number(creditsUsed)).toFixed(2);
  const addr = ord.delivery_address || ord.buyer_address || 'Self-Pickup at Farm Gate';
  const items = Array.isArray(ord.items) && ord.items.length > 0
    ? ord.items
    : [{
        crop: ord.crop,
        farmer: ord.farmer,
        quantity_kg: qty,
        price_per_kg: rate,
        subtotal: Number(cropSub),
      }];
  const traceUrl = `${window.location.origin}/#trace/${encodeURIComponent(ord.order_id || 'KS-ORD')}`;

  const esc = (v) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const rowsHtml = items.map((it) => {
    const q = Number(it.quantity_kg || 1);
    const r = Number(it.price_per_kg || 0);
    const sub = Number(it.subtotal ?? q * r).toFixed(2);
    return `
      <tr>
        <td><b>${esc(it.crop)}</b><br/><span style="font-size:11px;color:#5b645f;">Farmer: ${esc(it.farmer || ord.farmer)} &bull; 100% Chemical-Free</span></td>
        <td>${q} kg</td>
        <td>&#8377;${r.toFixed(2)} / kg</td>
        <td style="text-align:right;font-weight:700;">&#8377;${sub}</td>
      </tr>`;
  }).join('');

  const win = window.open('', '_blank', 'width=840,height=960');
  if (!win) return false;
  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Krishi-Sarthi_Invoice_${esc(ord.order_id || 'ORDER')}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f4f6f4; margin: 0; padding: 28px; color: #1a1f1c; }
    .sheet { max-width: 740px; margin: 0 auto; background: #fff; border: 2px solid #1b6b3a; border-radius: 16px; padding: 32px; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e8e4dc; padding-bottom: 18px; }
    .brand-wrap { display: flex; align-items: center; gap: 12px; }
    .logo-box { width: 44px; height: 44px; border-radius: 12px; background: #1b6b3a; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .brand { font-size: 24px; font-weight: 800; color: #1b6b3a; line-height: 1.1; }
    .sub { font-size: 12px; color: #5b645f; margin-top: 3px; }
    .badge { background: #eaf5ee; color: #1b6b3a; border: 1px solid #1b6b3a; padding: 6px 12px; border-radius: 999px; font-size: 11px; font-weight: 800; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 20px 0; font-size: 13px; }
    .box { background: #faf8f5; border: 1px solid #ece7dd; border-radius: 12px; padding: 14px; line-height: 1.6; }
    .lbl { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #6b726e; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th { background: #1b6b3a; color: #fff; text-align: left; padding: 10px 12px; font-size: 11px; text-transform: uppercase; }
    td { padding: 12px; border-bottom: 1px solid #ece7dd; }
    .bottom-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; margin-top: 18px; }
    .trace-box { flex: 1; background: #f2f9f5; border: 1px dashed #1b6b3a; border-radius: 12px; padding: 12px; font-size: 11px; line-height: 1.5; }
    .tot { width: 295px; font-size: 13px; }
    .tot-row { display: flex; justify-content: space-between; padding: 5px 0; }
    .grand { border-top: 2px solid #1a1f1c; margin-top: 6px; padding-top: 10px; font-size: 17px; font-weight: 800; color: #1b6b3a; }
    .ftr { margin-top: 24px; padding-top: 14px; border-top: 1px dashed #dcd7cd; font-size: 11px; color: #5b645f; display: flex; justify-content: space-between; }
    @media print { body { background: #fff; padding: 0; } .sheet { border: 1px solid #1b6b3a; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="hdr">
      <div class="brand-wrap">
        <div class="logo-box">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/>
            <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>
          </svg>
        </div>
        <div>
          <div class="brand">Krishi-Sarthi Organic</div>
          <div class="sub">Zero-Middleman Farm-to-Home Tax Invoice &amp; Direct Trade Receipt</div>
          <div class="sub"><b>Support:</b> +91 6203295300 &bull; krishisarthii@gmail.com</div>
        </div>
      </div>
      <div class="badge">${esc(ord.payment_status || 'PAID')} &bull; DIRECT TRADE</div>
    </div>
    <div class="grid">
      <div class="box">
        <div class="lbl">Invoice, Escrow &amp; Tracking</div>
        <div><b>Order ID:</b> ${esc(ord.order_id)}</div>
        <div><b>Tracking ID:</b> ${esc(ord.tracking_id || 'KS-TRK-LIVE')}</div>
        <div><b>Delivery Slot:</b> ${esc(ord.delivery_slot || 'Dawn Harvest (6 AM - 9 AM)')}</div>
        <div><b>Order Date:</b> ${esc(ord.ordered_at || new Date().toLocaleDateString('en-IN'))}</div>
        <div><b>Payment:</b> ${esc(ord.payment_method)} (${esc(ord.payment_detail || 'Verified')})</div>
      </div>
      <div class="box">
        <div class="lbl">Customer &amp; Origin Traceability</div>
        <div><b>Billed To:</b> ${esc(ord.buyer_name || 'Customer')} (${esc(ord.buyer_phone || '')})</div>
        <div><b>Address:</b> ${esc(addr)}</div>
        <div><b>Verified Farmer(s):</b> ${esc(ord.farmer)}</div>
        <div><b>Farm Origin:</b> ${esc(ord.farm_location || 'India')}</div>
        <div><b>Escrow Status:</b> ${esc(ord.escrow_status || 'HELD')}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Organic Produce Description</th>
          <th>Quantity</th>
          <th>Farm-Gate Rate</th>
          <th style="text-align:right;">Amount (INR)</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="bottom-row">
      <div class="trace-box">
        <div class="lbl" style="color:#1b6b3a;">Harvest Provenance &amp; Eco Impact</div>
        <div><b>Origin Trace URL:</b> ${esc(traceUrl)}</div>
        <div><b>Food Miles Saved:</b> ${esc(ord.food_miles_saved_km || 18)} km vs long-haul retail</div>
        <div><b>Krishi Cash Earned:</b> +₹${esc(ord.harit_credits_earned || 5)} ${ord.crate_return ? '(Crate Return Pledge ✓)' : ''}</div>
      </div>
      <div class="tot">
        <div class="tot-row"><span>Produce Subtotal:</span><span>&#8377;${cropSub}</span></div>
        <div class="tot-row"><span>Logistics (${esc(ord.logistics_partner || 'Hyperlocal')}):</span><span>${Number(delFee) === 0 ? 'FREE (&#8377;0.00)' : '&#8377;' + delFee}</span></div>
        ${Number(creditsUsed) > 0 ? `<div class="tot-row" style="color:#1b6b3a;"><span>Krishi Cash Redeemed:</span><span>-&#8377;${creditsUsed}</span></div>` : ''}
        <div class="tot-row"><span>Middleman Commission (0%):</span><span>&#8377;0.00</span></div>
        <div class="tot-row grand"><span>Total Payable / Paid:</span><span>&#8377;${grandTot}</span></div>
      </div>
    </div>
    <div class="ftr">
      <span>Support: +91 6203295300 &bull; krishisarthii@gmail.com</span>
      <span>100% Farmer Payout Guaranteed</span>
    </div>
  </div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 300); };</script>
</body>
</html>`);
  win.document.close();
  return true;
};
