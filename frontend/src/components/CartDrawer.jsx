import React from 'react';
import { X, ShoppingCart, Trash2, Plus, Minus, CalendarClock, Sparkles } from 'lucide-react';
import { getLocalizedCrop } from '../data/languages';
import { getCropImage, makeCropSvgFallback } from '../data/fallbackListings';

export default function CartDrawer({
  open,
  onClose,
  items,
  subtotal,
  haritCredits,
  lang,
  onUpdateQty,
  onRemove,
  onCheckoutCart,
  onSubscribeBox,
}) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/55 backdrop-blur-sm z-50 flex items-end sm:items-stretch justify-end p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full sm:max-w-md max-h-[82vh] sm:max-h-none sm:h-full rounded-t-3xl sm:rounded-none flex flex-col justify-between shadow-2xl border-t sm:border-t-0 sm:border-l border-[#E8E4DC] overflow-hidden"
      >
        <div className="w-10 h-1 rounded-full bg-[#DCD7CD] mx-auto mt-2.5 sm:hidden" />
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[#E8E4DC] flex items-center justify-between bg-[#FAF8F5]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#EAF5EE] text-[#1B6B3A] flex items-center justify-center shrink-0">
              <ShoppingCart className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-[#1A1F1C]">Farm Basket ({items.length})</h3>
              <p className="text-[11px] text-[#5B645F] truncate">Combine harvests across nearby farmers</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Basket"
            className="p-2 rounded-full bg-white border border-[#E8E4DC] hover:bg-[#EFECE4] text-[#5B645F] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {items.length === 0 ? (
            <div className="py-8 sm:py-16 px-4 text-center space-y-3 bg-[#FAF8F5] rounded-2xl border border-dashed border-[#DCD7CD]">
              <div className="w-12 h-12 rounded-2xl bg-[#EAF5EE] text-[#1B6B3A] flex items-center justify-center mx-auto">
                <ShoppingCart className="w-6 h-6" />
              </div>
              <div className="text-sm font-extrabold text-[#1A1F1C]">Your farm basket is empty</div>
              <p className="text-xs text-[#5B645F] max-w-[240px] mx-auto">
                Tap +Cart on any fresh crop to bundle deliveries and save on transport.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                Browse Fresh Crops &rarr;
              </button>
            </div>
          ) : (
            items.map((it) => {
              const title = getLocalizedCrop(it.crop, lang);
              const q = Number(it.cart_qty_kg || 1);
              return (
                <div key={it.id} className="p-3.5 rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] flex gap-3 items-center">
                  <img
                    src={getCropImage(it)}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = makeCropSvgFallback(title);
                    }}
                    alt={title}
                    className="w-16 h-16 rounded-xl object-cover bg-[#EFECE4] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-[#1A1F1C] truncate">{title}</div>
                    <div className="text-[11px] text-[#5B645F] truncate">{it.farmer} &bull; ₹{it.price_per_kg}/kg</div>
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(it.id, Math.max(0, q - 1))}
                        className="w-7 h-7 rounded-full bg-white border border-[#DCD7CD] flex items-center justify-center"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-extrabold px-1">{q} kg</span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(it.id, Math.min(Number(it.quantity_kg || 99), q + 1))}
                        className="w-7 h-7 rounded-full bg-white border border-[#DCD7CD] flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="text-right space-y-2 shrink-0">
                    <div className="text-sm font-extrabold text-[#1B6B3A]">₹{(q * Number(it.price_per_kg)).toFixed(2)}</div>
                    <button
                      type="button"
                      onClick={() => onRemove(it.id)}
                      className="text-red-500 hover:text-red-700 p-1"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 border-t border-[#E8E4DC] bg-[#FAF8F5] space-y-3">
            <div className="flex items-center justify-between text-xs text-[#1B6B3A] font-bold bg-[#EAF5EE] px-3 py-2 rounded-xl">
              <span className="inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> Wallet Krishi Cash</span>
              <span>₹{Number(haritCredits || 0).toFixed(0)} available</span>
            </div>
            <div className="flex justify-between items-center text-base font-extrabold">
              <span>Basket Subtotal</span>
              <span className="text-[#1B6B3A]">₹{Number(subtotal || 0).toFixed(2)}</span>
            </div>
            <button
              type="button"
              onClick={onCheckoutCart}
              className="w-full py-3.5 rounded-full bg-[#1B6B3A] hover:bg-[#14522C] text-white font-extrabold text-sm"
            >
              Proceed to Bundle Checkout &rarr;
            </button>
            <button
              type="button"
              onClick={onSubscribeBox}
              className="w-full py-2.5 rounded-full border border-[#1B6B3A] text-[#1B6B3A] hover:bg-[#EAF5EE] font-bold text-xs inline-flex items-center justify-center gap-1.5"
            >
              <CalendarClock className="w-3.5 h-3.5" /> Save as Weekly Organic Box Subscription
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
