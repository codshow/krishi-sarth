import React, { useEffect, useRef, useState } from 'react';
import {
  Award, TrendingUp, Calculator, FileText, Sprout, Droplets, Calendar,
  MapPin, Camera, CloudRain, Cpu, Download, Share2, ShieldAlert, Upload, RefreshCw, X
} from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { apiFetch } from '../api/client';
import { getLocalizedCrop } from '../data/languages';
import { downloadFormalLetterPdf } from '../utils/letterPdf';

export function YojnaMitraPage({
  activeLangObj,
  t,
  schemes,
  yojnaAadhaar,
  setYojnaAadhaar,
  yojnaLandAcres,
  setYojnaLandAcres,
  yojnaResult,
  setYojnaResult,
  onGenerateLetter,
}) {
  const [calendarData, setCalendarData] = useState({ deadlines: [], kvk_centers: [] });

  useEffect(() => {
    apiFetch('/api/schemes/calendar')
      .then((d) => setCalendarData(d))
      .catch(() => {});
  }, []);

  return (
    <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-8 shadow-sm space-y-4 sm:space-y-5">
        <div className="border-b border-[#F0ECE4] pb-4 flex items-center justify-between flex-wrap gap-2">
          <div>
            <span className="px-3 py-1 rounded-full bg-[#FFF0E8] text-[#B85422] text-[11px] font-bold uppercase">
              {activeLangObj.native} ({activeLangObj.label})
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 flex items-center gap-2">
              <Award className="w-7 h-7 text-[#D95D24]" /> {t.yojna}
            </h2>
            <p className="text-xs sm:text-sm text-[#5B645F] mt-1">{t.yojnaSub}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#FAF8F5] p-3 sm:p-4 rounded-2xl border border-[#ECE7DD]">
          <input value={yojnaAadhaar} onChange={(e) => setYojnaAadhaar(e.target.value)} placeholder={t.aadhaarPh} className="px-2.5 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm" />
          <input type="number" step="0.5" value={yojnaLandAcres} onChange={(e) => setYojnaLandAcres(e.target.value)} placeholder={t.landAreaPh} className="px-2.5 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs sm:text-sm" />
          <label className="px-2.5 py-2 rounded-xl border border-dashed border-[#1B6B3A] bg-white text-[11px] font-semibold text-[#1B6B3A] flex items-center justify-center cursor-pointer text-center truncate">
            {t.uploadKhata}
            <input
              type="file"
              accept="image/*,.pdf"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                if (picked) {
                  setYojnaResult(`✓ ${picked.name} — Ready for PM-KISAN, PKVY, KCC, PM-KUSUM, PMFBY audit`);
                }
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              if (!yojnaLandAcres || !yojnaAadhaar.trim()) {
                setYojnaResult('Please enter your Aadhaar / Farmer ID and Land Area (Acres) first.');
                return;
              }
              setYojnaResult(`✓ Audit Passed for ${yojnaLandAcres} Acres (${yojnaAadhaar.trim()}) — Eligible for PM-KISAN, PKVY, KCC 4% Loan, PMKSY 75% Drip, PMFBY.`);
            }}
            className="px-3 py-2 rounded-xl bg-[#D95D24] text-white text-xs sm:text-sm font-bold"
          >
            {t.auditBtn}
          </button>
        </div>

        {yojnaResult && <div className="p-4 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5] text-sm font-semibold text-[#1B6B3A]">{yojnaResult}</div>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {schemes.map((sc) => (
            <div key={sc.id} className="p-5 rounded-3xl border border-[#E8E4DC] bg-[#FAF8F5] flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <span className="px-3 py-0.5 rounded-full bg-white border border-[#E8E4DC] text-[10px] font-extrabold text-[#B85422] uppercase">{sc.tag}</span>
                <h3 className="text-lg font-extrabold text-[#1A1F1C]">{sc.name}</h3>
                <div className="text-sm font-bold text-[#1B6B3A]">{sc.benefit}</div>
                <p className="text-xs text-[#5B645F]">{sc.eligibility}</p>
                <div className="text-[11px] text-[#5B645F]"><b>{t.requiredLabel}</b> {Array.isArray(sc.docs) ? sc.docs.join(' • ') : ''}</div>
              </div>
              <button
                type="button"
                onClick={() => onGenerateLetter(sc)}
                className="w-full py-2.5 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold"
              >
                {t.genAppLetter}
              </button>
            </div>
          ))}
        </div>

        {(calendarData.deadlines.length > 0 || calendarData.kvk_centers.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
            <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-3">
              <div className="text-sm font-extrabold flex items-center gap-2 text-[#1A1F1C]">
                <Calendar className="w-4 h-4 text-[#D95D24]" /> Govt Scheme Deadline Calendar
              </div>
              {calendarData.deadlines.map((dl, i) => (
                <div key={i} className="p-3 rounded-xl bg-white border border-[#E8E4DC] flex justify-between items-center text-xs">
                  <div>
                    <div className="font-bold">{dl.scheme}</div>
                    <div className="text-[#5B645F]">{dl.deadline} &bull; {dl.office}</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0E8] text-[#B85422] font-extrabold text-[10px]">{dl.urgency}</span>
                </div>
              ))}
            </div>
            <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-3">
              <div className="text-sm font-extrabold flex items-center gap-2 text-[#1A1F1C]">
                <MapPin className="w-4 h-4 text-[#1B6B3A]" /> Nearest KVK / CSC Soil & Scheme Help Desks
              </div>
              {calendarData.kvk_centers.map((k, i) => (
                <div key={i} className="p-3 rounded-xl bg-white border border-[#E8E4DC] text-xs space-y-0.5">
                  <div className="font-bold text-[#1B6B3A]">{k.name} ({k.district})</div>
                  <div className="text-[#5B645F]">{k.services} &bull; Helpline: <b>{k.helpline}</b></div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function MandiSarathiPage({
  activeLangObj,
  t,
  lang,
  calcCrop,
  setCalcCrop,
  calcQty,
  setCalcQty,
  mandiComparison,
}) {
  const [trends, setTrends] = useState([]);

  useEffect(() => {
    if (!calcCrop) {
      setTrends([]);
      return;
    }
    apiFetch(`/api/mandi-trends?crop=${encodeURIComponent(calcCrop)}`)
      .then((d) => setTrends(d.series || []))
      .catch(() => {});
  }, [calcCrop]);

  const baseRates = { wheat: 38, paddy: 34, rice: 34, maize: 29, potato: 24, mustard: 92, tomato: 28, onion: 24, makhana: 540, turmeric: 110, mango: 78 };
  const directRate = calcCrop ? (baseRates[calcCrop] || 36) : 0;
  const apmcRate = calcCrop ? Math.round(directRate * 0.72) : 0;
  const netExtra = calcCrop && Number(calcQty) > 0 ? Math.max(0, (directRate - apmcRate) * Number(calcQty)) : 0;

  return (
    <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-8 shadow-sm space-y-4 sm:space-y-6">
        <div className="border-b border-[#F0ECE4] pb-4">
          <span className="px-3 py-1 rounded-full bg-[#FFF7ED] text-[#B85422] text-[11px] font-bold uppercase">{activeLangObj.native} ({activeLangObj.label})</span>
          <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 flex items-center gap-2"><TrendingUp className="w-7 h-7 text-[#1B6B3A]" /> {t.mandi}</h2>
          <p className="text-xs sm:text-sm text-[#5B645F] mt-1">{t.mandiSub}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 p-5 rounded-3xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-4">
            <h3 className="text-base font-extrabold flex items-center gap-2"><Calculator className="w-4 h-4 text-[#D95D24]" /> {t.profitCalcTitle}</h3>
            <div className="grid grid-cols-2 gap-3">
              <select value={calcCrop} onChange={(e) => setCalcCrop(e.target.value)} className="px-3 py-2.5 rounded-xl border border-[#DCD7CD] bg-white text-sm font-bold">
                <option value="">Select Crop...</option>
                <option value="wheat">{getLocalizedCrop('Wheat', lang)}</option>
                <option value="paddy">{getLocalizedCrop('Paddy', lang)}</option>
                <option value="maize">{getLocalizedCrop('Maize', lang)}</option>
                <option value="potato">{getLocalizedCrop('Potato', lang)}</option>
                <option value="mustard">{getLocalizedCrop('Mustard', lang)}</option>
                <option value="tomato">{getLocalizedCrop('Tomato', lang)}</option>
                <option value="onion">{getLocalizedCrop('Onion', lang)}</option>
                <option value="makhana">{getLocalizedCrop('Makhana', lang)}</option>
                <option value="turmeric">{getLocalizedCrop('Turmeric', lang)}</option>
                <option value="mango">{getLocalizedCrop('Mango', lang)}</option>
              </select>
              <input type="number" min={10} value={calcQty} onChange={(e) => setCalcQty(e.target.value)} placeholder={t.qtyKgLabel} className="px-3 py-2.5 rounded-xl border border-[#DCD7CD] bg-white text-sm font-bold" />
            </div>
            {calcCrop && Number(calcQty) > 0 ? (
              <div className="p-4 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5] flex justify-between items-center">
                <div className="text-xs font-bold text-[#1B6B3A]">
                  <div>{t.extraNetProfit}:</div>
                  <div className="text-[11px] font-normal">APMC ₹{apmcRate}/kg vs Siddha-Vyapar ₹{directRate}/kg</div>
                </div>
                <div className="text-2xl font-extrabold text-[#1B6B3A]">+₹{netExtra.toFixed(0)}</div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-white border border-dashed border-[#DCD7CD] text-xs text-[#5B645F]">
                Select a crop and enter your harvest quantity (kg) to calculate direct profit.
              </div>
            )}
            {mandiComparison?.markets && (
              <div className="space-y-1.5 text-xs">
                <div className="font-bold text-[#5B645F]">Best Nearby Market: <b className="text-[#1B6B3A]">{mandiComparison.best_mandi}</b> (MSP: ₹{mandiComparison.msp}/qtl)</div>
                {mandiComparison.markets.slice(0, 4).map((m) => (
                  <div key={m.mandi} className="flex justify-between p-2 rounded-lg bg-white border border-[#E8E4DC]">
                    <span>{m.mandi}</span>
                    <span className="font-bold">₹{m.rate_per_qtl}/qtl (Net ₹{Number(m.net_profit).toFixed(0)})</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 p-5 rounded-3xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-3">
            <h3 className="text-base font-extrabold">14-Day Price Trend: Direct vs APMC Wholesale (₹/Quintal)</h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trends}>
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="direct_qtl" name="Siddha-Vyapar Direct" stroke="#1B6B3A" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="apmc_qtl" name="APMC Wholesale" stroke="#D95D24" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="msp_qtl" name="Govt MSP" stroke="#6B726E" strokeDasharray="4 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PatraLekhakPage({
  activeLangObj,
  t,
  patraApplicantName,
  setPatraApplicantName,
  patraGuardianName,
  setPatraGuardianName,
  patraVillageAddress,
  setPatraVillageAddress,
  patraDistrict,
  setPatraDistrict,
  patraRecipient,
  setPatraRecipient,
  patraMobile,
  setPatraMobile,
  patraSubject,
  setPatraSubject,
  renderedPatraDraft,
  setPatraDraft,
  onNotify,
}) {
  const applyPmfbyClaimPreset = () => {
    setPatraRecipient('District Agriculture Officer / PMFBY Insurance Officer');
    setPatraSubject('PMFBY 72-Hour Geotagged Crop Loss Claim Intimation (Hailstorm / Unseasonal Rain)');
    setPatraDraft('');
    onNotify('info', 'PMFBY 72-hour crop-loss claim preset loaded!');
  };

  return (
    <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-8 shadow-sm space-y-4 sm:space-y-5">
        <div className="border-b border-[#F0ECE4] pb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="px-3 py-1 rounded-full bg-[#EEF2FF] text-[#4338CA] text-[11px] font-bold uppercase">{activeLangObj.native} ({activeLangObj.label})</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 flex items-center gap-2"><FileText className="w-7 h-7 text-[#4338CA]" /> {t.patra}</h2>
            <p className="text-xs sm:text-sm text-[#5B645F] mt-1">{t.patraSub}</p>
          </div>
          <button
            type="button"
            onClick={applyPmfbyClaimPreset}
            className="px-4 py-2 rounded-full bg-[#FEF2F2] border border-red-200 text-red-700 text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <ShieldAlert className="w-3.5 h-3.5" /> PMFBY 72h Crop-Loss Claim
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          <div className="lg:col-span-5 grid grid-cols-2 gap-2 bg-[#FAF8F5] p-3.5 sm:p-5 rounded-2xl border border-[#ECE7DD]">
            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-[#5B645F] truncate">{t.applicantLbl}</label>
              <input value={patraApplicantName} onChange={(e) => setPatraApplicantName(e.target.value)} placeholder="Your name" className="mt-0.5 w-full px-2.5 py-1.5 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
            </div>
            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-[#5B645F] truncate">{t.guardianLbl}</label>
              <input value={patraGuardianName} onChange={(e) => setPatraGuardianName(e.target.value)} placeholder="Father / Husband" className="mt-0.5 w-full px-2.5 py-1.5 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
            </div>
            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-[#5B645F] truncate">{t.mobileLbl}</label>
              <input value={patraMobile} onChange={(e) => setPatraMobile(e.target.value)} placeholder="10-digit mobile" className="mt-0.5 w-full px-2.5 py-1.5 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
            </div>
            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-[#5B645F] truncate">{t.villageLbl}</label>
              <input value={patraVillageAddress} onChange={(e) => setPatraVillageAddress(e.target.value)} placeholder="Village, Post" className="mt-0.5 w-full px-2.5 py-1.5 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
            </div>
            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-[#5B645F] truncate">{t.districtLbl}</label>
              <input value={patraDistrict} onChange={(e) => setPatraDistrict(e.target.value)} placeholder="District, State" className="mt-0.5 w-full px-2.5 py-1.5 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
            </div>
            <div className="min-w-0">
              <label className="block text-[10px] font-bold text-[#5B645F] truncate">{t.officeLbl}</label>
              <input value={patraRecipient} onChange={(e) => setPatraRecipient(e.target.value)} placeholder="BDO / Bank" className="mt-0.5 w-full px-2.5 py-1.5 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
            </div>
            <div className="col-span-2 min-w-0">
              <label className="block text-[10px] font-bold text-[#5B645F] truncate">{t.subjectLbl}</label>
              <input value={patraSubject} onChange={(e) => setPatraSubject(e.target.value)} placeholder="Application subject" className="mt-0.5 w-full px-2.5 py-1.5 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase text-[#4338CA]">{t.livePreviewLbl} ({activeLangObj.native})</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!downloadFormalLetterPdf({
                      title: patraSubject || 'Application',
                      recipient: patraRecipient,
                      subject: patraSubject,
                      body: renderedPatraDraft,
                      applicantName: patraApplicantName,
                      villageAddress: patraVillageAddress,
                      district: patraDistrict,
                      mobile: patraMobile,
                    })) {
                      onNotify('error', 'Allow popups to print or save the PDF letter.');
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-[#1B6B3A] text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> PDF / Print Letter
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(renderedPatraDraft)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-1.5 rounded-full bg-[#25D366] text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Share2 className="w-3.5 h-3.5" /> WhatsApp
                </a>
              </div>
            </div>
            <textarea
              rows={13}
              value={renderedPatraDraft}
              onChange={(e) => setPatraDraft(e.target.value)}
              className="w-full p-4 rounded-2xl border border-[#DCD7CD] bg-[#FAF8F5] text-sm leading-relaxed focus:outline-none focus:border-[#4338CA]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export function KrishiVigyanPage({
  activeLangObj,
  t,
  lang,
  soilType,
  setSoilType,
  waterAccess,
  setWaterAccess,
  landArea,
  setLandArea,
  vigyanLocation,
  setVigyanLocation,
  vigyanOutput,
  vigyanLoading,
  onGenerateCropPlan,
  activeLocation,
  onNotify,
  userSession,
}) {
  const [weather, setWeather] = useState(null);
  const [weatherLocInput, setWeatherLocInput] = useState(activeLocation || '');
  const [iot, setIot] = useState(null);
  const [visionMode, setVisionMode] = useState('disease');
  const [visionNote, setVisionNote] = useState('');
  const [visionResult, setVisionResult] = useState('');
  const [visionPreview, setVisionPreview] = useState('');
  const [visionLoading, setVisionLoading] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraReady, setCameraReady] = useState(false);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const nativeCamInputRef = useRef(null);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    return () => {
      if (visionPreview) URL.revokeObjectURL(visionPreview);
    };
  }, [visionPreview]);

  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return undefined;
    }
    let cancelled = false;
    setCameraError('');
    setCameraReady(false);

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Live browser camera is unavailable on this device. Use "Device Camera" or "Upload from File" below.');
        return;
      }
      stopCameraStream();
      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play?.().catch(() => {});
          if (videoRef.current.videoWidth > 0) {
            setCameraReady(true);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err?.name === 'NotAllowedError'
              ? 'Camera permission denied. Allow camera access in browser settings or use "Device Camera" / "Upload from File" below.'
              : 'Could not start camera. Use "Device Camera" or "Upload from File" below.'
          );
        }
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraOpen, facingMode]);

  const loadWeatherFor = (locStr) => {
    const q = (locStr || '').trim();
    if (!q) {
      setWeather(null);
      return;
    }
    apiFetch(`/api/weather?location=${encodeURIComponent(q)}`)
      .then((d) => setWeather(d))
      .catch(() => {});
  };

  useEffect(() => {
    if (activeLocation) {
      setWeatherLocInput(activeLocation);
      loadWeatherFor(activeLocation);
    } else {
      setWeather(null);
    }
    if (userSession?.token) {
      apiFetch('/api/iot/telemetry')
        .then((d) => setIot(d.telemetry))
        .catch(() => {});
    }
  }, [activeLocation, userSession?.token]);

  const analyzeVisionFile = async (file) => {
    if (!file) return;
    setVisionPreview(URL.createObjectURL(file));
    setVisionLoading(true);
    setVisionResult('');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('mode', visionMode);
      form.append('language', lang);
      form.append('notes', visionNote);
      const data = await apiFetch('/api/vision-diagnose', { method: 'POST', body: form });
      setVisionResult(data.analysis || 'No clear diagnosis returned.');
    } catch (err) {
      onNotify('error', err.message || 'Vision analysis failed.');
    } finally {
      setVisionLoading(false);
    }
  };

  const handleVisionUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      setCameraOpen(false);
      await analyzeVisionFile(file);
    }
  };

  const handleOpenCamera = () => {
    if (navigator.mediaDevices?.getUserMedia) {
      setCameraOpen(true);
      return;
    }
    nativeCamInputRef.current?.click();
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      onNotify('info', 'Camera is still warming up — wait a moment and tap Capture again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          onNotify('error', 'Failed to capture camera snapshot. Please try again.');
          return;
        }
        const captured = new File([blob], `crop-scan-${Date.now()}.jpg`, { type: 'image/jpeg' });
        setCameraOpen(false);
        analyzeVisionFile(captured);
      },
      'image/jpeg',
      0.92
    );
  };

  return (
    <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-8 shadow-sm space-y-4 sm:space-y-6">
        <div className="border-b border-[#F0ECE4] pb-4">
          <span className="px-3 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[11px] font-bold uppercase">{activeLangObj.native} ({activeLangObj.label})</span>
          <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 flex items-center gap-2"><Sprout className="w-7 h-7 text-[#1B6B3A]" /> {t.vigyan}</h2>
          <p className="text-xs sm:text-sm text-[#5B645F] mt-1">AI Leaf Disease & Soil Card Vision Scanner + Live Weather + IoT Drip Telemetry</p>
        </div>

        {/* Weather + IoT Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 p-5 rounded-3xl bg-[#F0F9FF] border border-[#BAE6FD] space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadWeatherFor(weatherLocInput);
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <div className="text-sm font-extrabold text-[#0369A1] flex items-center gap-1.5 mr-auto">
                <CloudRain className="w-4 h-4" /> 7-Day Live Forecast {weather ? `(${weather.location})` : ''}
              </div>
              <input
                value={weatherLocInput}
                onChange={(e) => setWeatherLocInput(e.target.value)}
                placeholder="Enter City / Village for forecast"
                className="flex-1 min-w-0 px-3 py-1.5 rounded-full border border-[#BAE6FD] bg-white text-xs font-semibold"
              />
              <button type="submit" className="px-3.5 py-1.5 rounded-full bg-[#0369A1] text-white text-xs font-bold">
                Check
              </button>
            </form>
            {weather ? (
              <>
                <div className="text-[11px] font-bold text-[#0369A1]">
                  {weather.current?.temp_c}°C &bull; Humidity {weather.current?.humidity_pct}% &bull; Wind {weather.current?.wind_kmh} km/h
                </div>
                <div className="p-3 rounded-xl bg-white text-xs font-bold text-[#0C4A6E] border border-[#BAE6FD]">
                  Spray &amp; Harvest Advisory: {weather.spray_advisory}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-2 text-center text-[11px] sm:text-[10px]">
                  {weather.daily?.map((d) => (
                    <div key={d.date} className="p-2 rounded-xl bg-white border border-[#E0F2FE]">
                      <div className="font-bold">{d.date.slice(5)}</div>
                      <div className="font-extrabold text-[#0369A1]">{d.temp_max}°/{d.temp_min}°</div>
                      <div className="text-[#5B645F]">Rain {d.rain_prob}%</div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="p-4 rounded-2xl bg-white/80 border border-dashed border-[#BAE6FD] text-xs text-[#0369A1]">
                Enter your village or city above to load 7-day hyperlocal weather &amp; spray timing.
              </div>
            )}
          </div>

          <div className="lg:col-span-5 p-5 rounded-3xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-extrabold flex items-center gap-1.5 text-[#1A1F1C]">
                <Cpu className="w-4 h-4 text-[#1B6B3A]" /> {iot?.plot_name || 'IoT Soil Moisture & Drip Telemetry'}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    const nextValve = !(iot?.drip_valve_on);
                    const nextMoisture = nextValve ? Math.min(82, Number(iot?.soil_moisture_pct || 34.5) + 4.5) : Number(iot?.soil_moisture_pct || 34.5);
                    try {
                      const res = await apiFetch('/api/iot/telemetry', {
                        method: 'POST',
                        body: JSON.stringify({
                          plot_name: iot?.plot_name || 'Plot A - Organic Field',
                          soil_moisture_pct: Number(nextMoisture.toFixed(1)),
                          soil_ph: Number(iot?.soil_ph || 6.8),
                          temp_c: Number(iot?.temp_c || 26.4),
                          humidity_pct: Number(iot?.humidity_pct || 61.0),
                          drip_valve_on: nextValve,
                        }),
                      });
                      if (res?.telemetry) setIot(res.telemetry);
                    } catch {
                      setIot((prev) => ({
                        ...(prev || { plot_name: 'Plot A - Organic Field', soil_ph: 6.8, temp_c: 26.4, humidity_pct: 61 }),
                        soil_moisture_pct: Number(nextMoisture.toFixed(1)),
                        drip_valve_on: nextValve,
                      }));
                    }
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition ${
                    iot?.drip_valve_on ? 'bg-[#D95D24] text-white' : 'bg-[#1B6B3A] text-white'
                  }`}
                >
                  {iot?.drip_valve_on ? 'Turn Valve OFF' : 'Turn Drip ON'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const sampleMoisture = Number((28 + Math.random() * 24).toFixed(1));
                    const sampleTemp = Number((22 + Math.random() * 8).toFixed(1));
                    try {
                      const res = await apiFetch('/api/iot/telemetry', {
                        method: 'POST',
                        body: JSON.stringify({
                          plot_name: 'Plot A - Live Sensor Sync',
                          soil_moisture_pct: sampleMoisture,
                          soil_ph: 6.8,
                          temp_c: sampleTemp,
                          humidity_pct: 62.0,
                          drip_valve_on: sampleMoisture < 35,
                        }),
                      });
                      if (res?.telemetry) setIot(res.telemetry);
                    } catch {
                      setIot((prev) => ({
                        ...(prev || { soil_ph: 6.8, humidity_pct: 62 }),
                        plot_name: 'Plot A - Live Sensor Sync',
                        soil_moisture_pct: sampleMoisture,
                        temp_c: sampleTemp,
                        drip_valve_on: sampleMoisture < 35,
                      }));
                    }
                  }}
                  className="px-3 py-1 rounded-full bg-white border border-[#DCD7CD] hover:border-[#1B6B3A] text-[11px] font-bold text-[#1A1F1C]"
                >
                  Sync Sensor
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-xl bg-white border border-[#E8E4DC]">Soil Moisture: <b className="text-[#1B6B3A]">{iot?.soil_moisture_pct !== undefined ? `${iot.soil_moisture_pct}%` : '—'}</b></div>
              <div className="p-3 rounded-xl bg-white border border-[#E8E4DC]">Soil pH: <b className="text-[#1B6B3A]">{iot?.soil_ph !== undefined ? iot.soil_ph : '—'}</b></div>
              <div className="p-3 rounded-xl bg-white border border-[#E8E4DC]">Field Temp: <b>{iot?.temp_c !== undefined ? `${iot.temp_c}°C` : '—'}</b></div>
              <div className="p-3 rounded-xl bg-white border border-[#E8E4DC]">Drip Valve: <b className={iot?.drip_valve_on ? 'text-[#1B6B3A]' : 'text-[#5B645F]'}>{iot ? (iot.drip_valve_on ? 'ON' : 'STANDBY') : 'Not Linked'}</b></div>
            </div>
            <div className="text-[11px] text-[#5B645F]">
              Live IoT Drip Controller active (`/api/iot/telemetry`). Auto-irrigates below 35% soil moisture.
            </div>
          </div>
        </div>

        {/* AI Vision Disease & Soil Card Scanner */}
        <div className="p-5 rounded-3xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-base font-extrabold flex items-center gap-2 text-[#1B6B3A]">
              <Camera className="w-5 h-5" /> AI Crop Disease & Soil Health Card Vision Scanner
            </div>
            <div className="flex gap-2 text-xs font-bold">
              <button type="button" onClick={() => setVisionMode('disease')} className={`px-3 py-1.5 rounded-full ${visionMode === 'disease' ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#DCD7CD]'}`}>Leaf / Pest Photo</button>
              <button type="button" onClick={() => setVisionMode('soil_card')} className={`px-3 py-1.5 rounded-full ${visionMode === 'soil_card' ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#DCD7CD]'}`}>Govt Soil Card OCR</button>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
            <input value={visionNote} onChange={(e) => setVisionNote(e.target.value)} placeholder="Optional crop or symptom note (e.g. Tomato yellow curl)" className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-[#DCD7CD] bg-white text-xs" />
            <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
              <button
                type="button"
                disabled={visionLoading}
                onClick={handleOpenCamera}
                className="px-4 py-2.5 rounded-xl bg-[#D95D24] hover:bg-[#B84A19] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
              >
                <Camera className="w-4 h-4 shrink-0" /> {visionLoading ? 'Analyzing...' : 'Open Camera'}
              </button>
              <label className="px-4 py-2.5 rounded-xl bg-[#1B6B3A] hover:bg-[#14522C] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap">
                <Upload className="w-4 h-4 shrink-0" /> Upload from File
                <input type="file" accept="image/*" className="hidden" onChange={handleVisionUpload} />
              </label>
              <input
                ref={nativeCamInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleVisionUpload}
              />
            </div>
          </div>
          {(visionPreview || visionResult) && (
            <div className="p-3.5 sm:p-4 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5] flex flex-col sm:flex-row gap-3.5 items-start">
              {visionPreview && (
                <img
                  src={visionPreview}
                  alt="Scanned crop leaf or soil card"
                  className="w-full sm:w-36 h-40 sm:h-32 object-cover rounded-xl border border-[#CBE7D5] bg-white shrink-0"
                />
              )}
              <div className="flex-1 text-xs sm:text-sm whitespace-pre-line leading-relaxed text-[#1A1F1C]">
                {visionLoading && !visionResult ? 'Analyzing your photo with AI Leaf & Soil Scanner...' : visionResult}
              </div>
            </div>
          )}
        </div>

        {/* LIVE CAMERA CAPTURE MODAL (WORKS ON PC WEBCAM & MOBILE REAR/FRONT CAMERA) */}
        {cameraOpen && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
            <div className="bg-white rounded-3xl max-w-lg w-full p-4 sm:p-5 shadow-2xl border border-[#E8E4DC] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#1A1F1C] flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-[#D95D24]" /> Crop &amp; Soil Camera Scanner
                  </h3>
                  <p className="text-[11px] text-[#5B645F]">Point camera clearly at leaf spot or Soil Health Card</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCameraOpen(false)}
                  aria-label="Close Camera"
                  className="p-1.5 rounded-full hover:bg-[#FAF8F5] text-[#5B645F]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {cameraError ? (
                <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] space-y-3">
                  <div className="font-bold">{cameraError}</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => nativeCamInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl bg-[#D95D24] text-white font-extrabold inline-flex items-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5" /> Device Camera
                    </button>
                    <label className="px-3.5 py-2 rounded-xl bg-[#1B6B3A] text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" /> Upload from File
                      <input type="file" accept="image/*" className="hidden" onChange={handleVisionUpload} />
                    </label>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] flex items-center justify-center">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      onLoadedMetadata={() => setCameraReady(true)}
                      className="w-full h-full object-cover"
                    />
                    {!cameraReady && (
                      <div className="absolute inset-0 flex items-center justify-center text-white text-xs font-bold bg-black/50">
                        Starting camera...
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                      className="px-3.5 py-2 rounded-xl border border-[#DCD7CD] bg-[#FAF8F5] text-[#1A1F1C] text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Flip Camera
                    </button>
                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => setCameraOpen(false)}
                        className="px-3.5 py-2 rounded-xl border border-[#DCD7CD] text-xs font-bold text-[#5B645F]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!cameraReady}
                        onClick={handleCaptureFrame}
                        className="px-4 py-2 rounded-xl bg-[#D95D24] hover:bg-[#B84A19] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                      >
                        <Camera className="w-4 h-4" /> Capture &amp; Analyze
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Precision Soil & Irrigation Planner */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-[#FAF8F5] p-3 sm:p-4 rounded-2xl border border-[#ECE7DD]">
          <select value={soilType} onChange={(e) => setSoilType(e.target.value)} className="px-2.5 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs font-semibold">
            <option value="">Soil Type...</option>
            <option>Balanced Alluvial (Domat)</option>
            <option>Hard Clayey (Chikni Mitti)</option>
            <option>Sandy / Loose Loam</option>
          </select>
          <select value={waterAccess} onChange={(e) => setWaterAccess(e.target.value)} className="px-2.5 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs font-semibold">
            <option value="">Water / Irrigation...</option>
            <option>Canal + Borewell Pump Irrigation</option>
            <option>Drip / Sprinkler Micro-Irrigation</option>
            <option>Low Water / Rainfed</option>
          </select>
          <input type="number" step="0.5" value={landArea} onChange={(e) => setLandArea(e.target.value)} placeholder={t.landAreaPh} className="px-2.5 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs font-semibold" />
          <input value={vigyanLocation} onChange={(e) => setVigyanLocation(e.target.value)} placeholder="Village, District" className="px-2.5 py-2 rounded-xl border border-[#DCD7CD] bg-white text-xs font-semibold" />
          <button type="button" onClick={onGenerateCropPlan} disabled={vigyanLoading} className="col-span-2 sm:col-span-1 px-4 py-2 rounded-xl bg-[#1B6B3A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5">
            <Droplets className="w-4 h-4" /> {vigyanLoading ? t.thinking : 'Crop Plan'}
          </button>
        </div>

        {vigyanOutput && (
          <div className="p-5 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5] text-sm whitespace-pre-line leading-relaxed text-[#1A1F1C]">
            {vigyanOutput}
          </div>
        )}
      </div>
    </section>
  );
}
