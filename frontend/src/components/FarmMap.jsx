import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { resolveHubCoords } from '../utils/location';

export default function FarmMap({ listings = [], activeAddress, onSelectListing }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const userCoords =
      activeAddress?.lat && activeAddress?.lng
        ? [Number(activeAddress.lat), Number(activeAddress.lng)]
        : resolveHubCoords(`${activeAddress?.city || ''} ${activeAddress?.district || ''} ${activeAddress?.state || ''}`) || [25.92, 86.79];

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(containerRef.current, {
      center: userCoords,
      zoom: 6,
      scrollWheelZoom: false,
    });
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    // Buyer GPS delivery radius ring (65 km local fresh radius)
    L.circle(userCoords, {
      color: '#D95D24',
      fillColor: '#D95D24',
      fillOpacity: 0.08,
      radius: 65000,
    }).addTo(map);

    L.circleMarker(userCoords, {
      radius: 9,
      color: '#ffffff',
      weight: 3,
      fillColor: '#D95D24',
      fillOpacity: 1,
    })
      .addTo(map)
      .bindPopup(`<b>Delivery Hub:</b> ${activeAddress?.label || 'Selected Location'}`);

    const seenCoords = new Set();
    listings.slice(0, 60).forEach((item) => {
      const coords = resolveHubCoords(item.location);
      if (!coords) return;
      const key = `${coords[0].toFixed(2)},${coords[1].toFixed(2)}`;
      const jitter = seenCoords.has(key) ? (Math.random() - 0.5) * 0.04 : 0;
      seenCoords.add(key);

      const marker = L.circleMarker([coords[0] + jitter, coords[1] + jitter], {
        radius: 7,
        color: '#ffffff',
        weight: 2,
        fillColor: item.organic ? '#1B6B3A' : '#4338CA',
        fillOpacity: 0.92,
      }).addTo(map);

      const container = document.createElement('div');
      container.style.fontSize = '12px';
      container.innerHTML = `
        <div style="font-weight:800;color:#1B6B3A;">${item.crop} — &#8377;${item.price_per_kg}/kg</div>
        <div style="color:#5B645F;margin:2px 0;">${item.farmer} &bull; ${item.location}</div>
        <div style="font-size:11px;margin-bottom:6px;">Stock: ${item.quantity_kg} kg ${item.organic ? '&bull; Organic' : ''}</div>
      `;
      const btn = document.createElement('button');
      btn.textContent = 'View Harvest';
      btn.style.cssText = 'background:#1B6B3A;color:#fff;border:none;border-radius:999px;padding:4px 10px;font-weight:700;font-size:11px;cursor:pointer;';
      btn.onclick = () => onSelectListing?.(item);
      container.appendChild(btn);
      marker.bindPopup(container);
    });

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [listings, activeAddress, onSelectListing]);

  return (
    <div className="bg-white rounded-3xl border border-[#E8E4DC] overflow-hidden shadow-sm">
      <div className="px-5 py-3.5 border-b border-[#E8E4DC] flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F5]">
        <div className="text-sm font-extrabold text-[#1A1F1C]">
          Interactive Farm-to-Kitchen GPS Map (65 km Hyperlocal Ring)
        </div>
        <div className="flex items-center gap-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 text-[#D95D24]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D95D24]" /> Your Hub
          </span>
          <span className="inline-flex items-center gap-1 text-[#1B6B3A]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1B6B3A]" /> Organic Farm
          </span>
          <span className="inline-flex items-center gap-1 text-[#4338CA]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#4338CA]" /> Direct Farm
          </span>
        </div>
      </div>
      <div ref={containerRef} className="w-full h-72 sm:h-96 z-0" />
    </div>
  );
}
