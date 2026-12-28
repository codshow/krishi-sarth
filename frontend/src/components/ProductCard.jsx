import React from 'react';
import { Leaf, MapPin, ShoppingBag, Heart, ShoppingCart, Star, Clock } from 'lucide-react';
import { getCropImage, makeCropSvgFallback } from '../data/fallbackListings';

const ProductCard = React.memo(function ProductCard({
  item,
  displayCrop,
  locStatus,
  t,
  groupInfo = null,
  isWishlisted = false,
  onToggleWishlist,
  onAddToCart,
  onSelectDetail,
  onBuyAttempt,
}) {
  const marketBenchmark = Math.round(Number(item.price_per_kg || 0) * 1.25);
  const isOutOfStock = Number(item.quantity_kg || 0) <= 0;
  const ratingVal = Number(item.rating_avg || 4.8).toFixed(1);
  const multiCount = groupInfo?.sellerCount || 1;
  const totalQty = groupInfo?.totalQtyKg ?? item.quantity_kg;
  const minPrice = groupInfo?.minPrice ?? item.price_per_kg;
  const maxPrice = groupInfo?.maxPrice ?? item.price_per_kg;

  return (
    <div
      onClick={() => onSelectDetail(item)}
      className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] overflow-hidden shadow-sm hover:shadow-md cursor-pointer group transition flex flex-col justify-between min-w-0"
    >
      <div className="min-w-0">
        <div className="relative h-28 sm:h-36 lg:h-40 bg-[#EFECE4] overflow-hidden">
          <img
            loading="lazy"
            width={400}
            height={300}
            src={getCropImage(item)}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = makeCropSvgFallback(displayCrop);
            }}
            alt={displayCrop}
            className={`w-full h-full object-cover transition duration-300 ${
              isOutOfStock ? 'grayscale opacity-70' : 'group-hover:scale-105'
            }`}
          />
          <span
            className={`absolute top-2 left-2 sm:top-3 sm:left-3 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-white text-[9px] sm:text-[11px] font-semibold inline-flex items-center gap-1 ${
              item.organic ? 'bg-[#1B6B3A]/95' : 'bg-[#1F2421]/85'
            }`}
          >
            <Leaf className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
            <span className="truncate max-w-[70px] sm:max-w-none">{item.organic ? t.organicTag : t.farmDirectTag}</span>
          </span>
          {onToggleWishlist && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleWishlist(item);
              }}
              aria-label="Save to Wishlist"
              className={`absolute top-2 right-2 sm:top-3 sm:right-3 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-sm transition ${
                isWishlisted ? 'bg-red-500 text-white' : 'bg-white/90 text-[#5B645F] hover:text-red-500'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isWishlisted ? 'fill-current' : ''}`} />
            </button>
          )}
          <span
            className={`hidden sm:inline-block absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
              locStatus.noAddressSelected
                ? 'bg-white/95 text-[#1A1F1C]'
                : locStatus.ok
                ? 'bg-[#EAF5EE] text-[#1B6B3A]'
                : 'bg-amber-100 text-amber-900'
            }`}
          >
            {locStatus.noAddressSelected
              ? 'Pan-India Direct'
              : locStatus.ok
              ? t.nearbyDeliverable
              : t.addLocalAddr}
          </span>
          <span className="absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 px-1.5 sm:px-2 py-0.5 rounded-full bg-white/95 text-[#1A1F1C] text-[9px] sm:text-[10px] font-extrabold inline-flex items-center gap-0.5 shadow-sm">
            <Star className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#F59E0B] fill-current" /> {ratingVal}
          </span>
          {isOutOfStock && (
            <span className="absolute top-10 right-2 px-2 py-0.5 rounded-full bg-red-600 text-white text-[9px] sm:text-[11px] font-bold uppercase">
              {t.outOfStock}
            </span>
          )}
        </div>
        <div className="p-2.5 sm:p-4 space-y-1 sm:space-y-1.5">
          <h3 className="text-xs sm:text-sm lg:text-base font-extrabold text-[#1A1F1C] leading-snug line-clamp-2 min-h-[2rem] sm:min-h-[2.5rem]">
            {displayCrop}
          </h3>
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-sm sm:text-lg font-extrabold text-[#1B6B3A]">
              &#8377;{minPrice === maxPrice ? minPrice : `${minPrice}–${maxPrice}`}
              <span className="text-[10px] sm:text-xs font-normal text-[#6B726E]">{t.perKg}</span>
            </span>
            <span className="text-[10px] sm:text-[11px] text-[#8A928D] line-through">
              &#8377;{marketBenchmark}{t.perKg}
            </span>
          </div>
          <div className="space-y-0.5 text-[10px] sm:text-xs text-[#5B645F]">
            <div className={`truncate ${isOutOfStock ? 'text-red-600 font-bold' : ''}`}>
              {multiCount > 1 ? (
                <>
                  <b className="text-[#1B6B3A]">{multiCount} Farms</b> &bull; {Math.round(totalQty)} kg
                </>
              ) : (
                <>
                  {item.farmer} &bull; {isOutOfStock ? '0 kg' : `${item.quantity_kg} kg`}
                </>
              )}
            </div>
            <div className="flex items-center gap-1 text-[#B85422] min-w-0">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {multiCount > 1
                  ? `${item.location} (+${multiCount - 1})`
                  : item.location}
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-1 text-[10px] text-[#1B6B3A] font-semibold truncate">
              <Clock className="w-3 h-3 shrink-0" />
              <span className="truncate">{item.harvested_at || 'Harvested Today • Fresh Lot'}</span>
            </div>
            {item.bio_inputs && (
              <div className="hidden md:block text-[10px] text-[#5B645F] truncate" title={item.bio_inputs}>
                {item.bio_inputs}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="px-2.5 pb-2.5 sm:px-4 sm:pb-4 flex gap-1.5 sm:gap-2">
        {onAddToCart && !isOutOfStock && locStatus.ok && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToCart(item);
            }}
            aria-label="Add to Cart"
            className="px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-full border border-[#1B6B3A] text-[#1B6B3A] hover:bg-[#EAF5EE] font-bold text-[11px] sm:text-xs inline-flex items-center justify-center gap-1 shrink-0 transition"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">+Cart</span>
          </button>
        )}
        <button
          type="button"
          disabled={isOutOfStock}
          onClick={(e) => {
            e.stopPropagation();
            if (!isOutOfStock) onBuyAttempt(item);
          }}
          className={`flex-1 min-w-0 py-2 sm:py-2.5 px-2.5 rounded-full font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
            isOutOfStock
              ? 'bg-[#D6D3CB] text-[#6B726E] cursor-not-allowed'
              : locStatus.ok
              ? 'bg-[#D95D24] hover:bg-[#B84A19] text-white'
              : 'bg-[#FAF8F5] border border-[#D95D24] text-[#D95D24] hover:bg-[#FFF0E8]'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {isOutOfStock ? t.outOfStock : locStatus.ok ? t.buy : t.addAddrToBuy}
          </span>
        </button>
      </div>
    </div>
  );
});

export default ProductCard;
