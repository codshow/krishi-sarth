import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import {
  Leaf, ShoppingBag, ShoppingCart, Mic, X, PackageCheck,
  LogOut, UserCheck, Plus, MapPin, Globe, Sun, Moon, WifiOff,
  Home, FileText, TrendingUp, Award, Sprout, Briefcase, MessageSquare,
  ShieldCheck, Sparkles, Map as MapIcon, Star, ChevronDown, Settings, Gift, Copy, Search,
  LayoutGrid, HelpCircle, Camera, Tractor, PhoneCall, Mail, ArrowRight, Download
} from 'lucide-react';
import { TabRichShowcase, GlobalSupportAndFloatingAssistant } from './RichModules';
import { API_URL, GOOGLE_CLIENT_ID, apiFetch } from './api/client';
import { useDomAutoTranslate } from './utils/autoTranslate';
import {
  INDIAN_LANGUAGES, LANG_PACKS, getLocalizedCrop, buildRegionalLetter
} from './data/languages';
import {
  FALLBACK_LISTINGS, getCropImage, makeCropSvgFallback
} from './data/fallbackListings';
import { checkLocationDeliverable, lookupIndianPinCode } from './utils/location';
import { compressImageFile } from './utils/imageCompress';
import ProductCard from './components/ProductCard';
import AuthModal from './components/AuthModal';
import CartDrawer from './components/CartDrawer';
import CheckoutFlow from './components/CheckoutFlow';

const FarmMap = lazy(() => import('./components/FarmMap'));
const TracePage = lazy(() => import('./components/TracePage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const FarmerStudioPage = lazy(() => import('./pages/FarmerStudioPage'));
const VaniMandiPage = lazy(() => import('./pages/VaniMandiPage'));
const YojnaMitraPage = lazy(() => import('./pages/AgritechToolsPages').then((m) => ({ default: m.YojnaMitraPage })));
const MandiSarathiPage = lazy(() => import('./pages/AgritechToolsPages').then((m) => ({ default: m.MandiSarathiPage })));
const PatraLekhakPage = lazy(() => import('./pages/AgritechToolsPages').then((m) => ({ default: m.PatraLekhakPage })));
const KrishiVigyanPage = lazy(() => import('./pages/AgritechToolsPages').then((m) => ({ default: m.KrishiVigyanPage })));
const ChaupalPage = lazy(() => import('./pages/ChaupalPage'));
const AdminConsolePage = lazy(() => import('./pages/AdminConsolePage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));

const PageChunkLoader = () => (
  <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-8 pt-6">
    <div className="bg-white rounded-3xl border border-[#E8E4DC] p-8 animate-pulse space-y-3">
      <div className="h-5 bg-[#EFECE4] rounded w-1/3" />
      <div className="h-28 bg-[#EFECE4] rounded-2xl" />
    </div>
  </div>
);

const ADMIN_OWNER_EMAILS = ['kumarishav1456@gmail.com', 'krishisarthii@gmail.com'];
const SESSION_MAX_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours max session
const SESSION_IDLE_MS = 30 * 60 * 1000; // 30 minutes inactivity timeout
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function isSessionExpired(sess) {
  if (!sess || !sess.token) return true;
  if (!sess.expiresAt || !sess.lastActiveAt) return true;
  const now = Date.now();
  if (now > Number(sess.expiresAt)) return true;
  if (now - Number(sess.lastActiveAt) > SESSION_IDLE_MS) return true;
  try {
    const parts = String(sess.token).split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload?.exp && Number(payload.exp) * 1000 <= now) return true;
    }
  } catch {
    // ignore decode errors; backend enforces JWT signature & exp
  }
  return false;
}

const PRODUCT_CATEGORIES = [
  { id: 'all', label: 'All Crops', keywords: [] },
  {
    id: 'vegetables',
    label: 'Vegetables',
    keywords: [
      'tomato', 'potato', 'onion', 'carrot', 'beetroot', 'radish', 'cauliflower', 'cabbage',
      'broccoli', 'brinjal', 'okra', 'gourd', 'pumpkin', 'peas', 'cucumber', 'capsicum',
      'shimla', 'spinach', 'greens', 'beans', 'drumstick', 'mushroom', 'shakarkandi', 'corn',
      'sweet potato', 'red bell',
    ],
  },
  {
    id: 'fruits',
    label: 'Fruits',
    keywords: [
      'mango', 'apple', 'banana', 'guava', 'papaya', 'grapes', 'orange', 'santra',
      'pineapple', 'litchi', 'strawberry', 'watermelon', 'pomegranate', 'lemon', 'apricot',
      'coconut', 'orchard',
    ],
  },
  {
    id: 'grains',
    label: 'Grains & Millets',
    keywords: [
      'rice', 'paddy', 'wheat', 'maize', 'millet', 'ragi', 'jowar', 'bajra', 'amaranth',
      'sattu', 'makhana', 'fox nut',
    ],
  },
  {
    id: 'pulses',
    label: 'Pulses & Oilseeds',
    keywords: [
      'dal', 'chana', 'chickpea', 'moong', 'masoor', 'urad', 'gram', 'rajma', 'soyabean',
      'peanut', 'groundnut', 'mustard', 'sesame',
    ],
  },
  {
    id: 'spices',
    label: 'Spices & Herbs',
    keywords: [
      'turmeric', 'haldi', 'chilli', 'ginger', 'garlic', 'cumin', 'jeera', 'coriander',
      'fenugreek', 'cardamom', 'cinnamon', 'saffron', 'pepper', 'fennel', 'curry', 'mint',
      'tulsi', 'moringa', 'tea',
    ],
  },
  {
    id: 'honey_oils',
    label: 'Honey, Ghee & Oils',
    keywords: ['honey', 'ghee', 'oil', 'jaggery', 'almond', 'jute'],
  },
];

const matchesProductCategory = (title, categoryId) => {
  if (!categoryId || categoryId === 'all') return true;
  const cat = PRODUCT_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) return true;
  const low = String(title || '').toLowerCase();
  if (categoryId === 'pulses' && low.includes('oil')) return false;
  if (categoryId === 'spices' && low.includes('red bell pepper')) return false;
  return cat.keywords.some((kw) => low.includes(kw));
};

const DEFAULT_SCHEMES = [
  {
    id: 'pmkisan',
    name: 'PM-KISAN Samman Nidhi',
    tag: 'Central Direct Benefit',
    benefit: '₹6,000/year in 3 equal installments directly to Aadhaar-seeded bank account',
    eligibility: 'All landholding farmer families with valid Aadhaar & e-KYC',
    docs: ['Aadhaar Card', 'Land Possession Certificate (LPC / Khatiyan)', 'Bank Passbook (NPCI Linked)'],
    authority: 'Block Development Officer (BDO)',
  },
  {
    id: 'kcc',
    name: 'Kisan Credit Card (KCC)',
    tag: 'Low-Interest Credit',
    benefit: 'Short-term crop loan up to ₹3 Lakh at 4% effective interest rate',
    eligibility: 'Owner cultivators, tenant farmers, sharecroppers',
    docs: ['Aadhaar Card', 'PAN Card', 'Land Records / LPC', 'Passport Photo'],
    authority: 'Bank Branch Manager (KCC Loan)',
  },
  {
    id: 'pmfby',
    name: 'PM Fasal Bima Yojana (PMFBY)',
    tag: 'Crop Insurance',
    benefit: 'Comprehensive yield protection at 2% premium (Kharif) & 1.5% (Rabi)',
    eligibility: 'All farmers growing notified crops in notified blocks',
    docs: ['Aadhaar Card', 'Land Record / Rent Agreement', 'Sowing Certificate'],
    authority: 'District Agriculture Officer (DAO)',
  },
  {
    id: 'state_support',
    name: 'Krishak Bandhu / Bihar Rajya Fasal Sahayata',
    tag: 'State Support',
    benefit: 'Up to ₹10,000/acre annual assistance & weather-loss compensation',
    eligibility: 'Registered farmers in Bihar & West Bengal',
    docs: ['Aadhaar Card', 'Voter ID', 'Land Parchas / LPC', 'Bank Passbook'],
    authority: 'Circle Officer (CO - Land LPC)',
  },
];

export default function App() {
  const expiredOnLoadRef = useRef(false);
  const [userSession, setUserSession] = useState(() => {
    try {
      const saved = localStorage.getItem('ks_user_session');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (isSessionExpired(parsed)) {
        localStorage.removeItem('ks_user_session');
        sessionStorage.removeItem('ks_tab_session');
        expiredOnLoadRef.current = true;
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const [traceOrderId, setTraceOrderId] = useState(() => {
    const h = typeof window !== 'undefined' ? window.location.hash || '' : '';
    return h.startsWith('#trace/') ? decodeURIComponent(h.slice(7)) : '';
  });

  const [studioSubTab, setStudioSubTab] = useState(() => {
    const h = typeof window !== 'undefined' ? window.location.hash || '' : '';
    if (h.startsWith('#studio/')) {
      const sub = h.slice(8).trim();
      if (['orders', 'inventory', 'ledger', 'rfqs', 'gear', 'kyc'].includes(sub)) return sub;
    }
    return 'orders';
  });
  const [studioRefreshKey, setStudioRefreshKey] = useState(0);
  const pendingFeatureRef = useRef(null);

  const [activeTab, setActiveTab] = useState(() => {
    try {
      localStorage.removeItem('ks_active_tab');
      const hashTab = (window.location.hash || '').replace(/^#/, '').trim();
      if (hashTab.startsWith('trace/')) return 'trace';
      if (hashTab.startsWith('studio/')) return 'studio';
      const validTabs = ['home', 'siddha', 'orders', 'studio', 'tools', 'vani', 'yojna', 'mandi', 'patra', 'vigyan', 'chaupal', 'admin', 'account'];
      if (validTabs.includes(hashTab)) return hashTab;
      const navEntries = performance.getEntriesByType?.('navigation');
      const isReload = navEntries && navEntries[0]?.type === 'reload';
      if (isReload) return sessionStorage.getItem('ks_tab_session') || 'home';
      sessionStorage.removeItem('ks_tab_session');
      return 'home';
    } catch {
      return 'home';
    }
  });

  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('ks_lang') || 'en';
    } catch {
      return 'en';
    }
  });

  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('ks_dark_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const [supportOpen, setSupportOpen] = useState(false);

  useEffect(() => {
    if (!profileMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [profileMenuOpen]);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [toast, setToast] = useState(null);
  const notify = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast((curr) => (curr?.message === message ? null : curr)), 4500);
  }, []);

  const t = LANG_PACKS[lang] || LANG_PACKS.hi;
  const activeLangObj = INDIAN_LANGUAGES.find((x) => x.code === lang) || INDIAN_LANGUAGES[0];

  useDomAutoTranslate(lang, activeTab, API_URL);

  const saveSessionSync = useCallback((sess) => {
    try {
      if (sess) {
        const now = Date.now();
        const stamped = {
          ...sess,
          loginAt: sess.loginAt || now,
          lastActiveAt: now,
          expiresAt: sess.expiresAt || now + SESSION_MAX_AGE_MS,
        };
        localStorage.setItem('ks_user_session', JSON.stringify(stamped));
        localStorage.setItem('ks_known_user', '1');
        setUserSession(stamped);
        return;
      }
      localStorage.removeItem('ks_user_session');
    } catch {}
    setUserSession(null);
  }, []);

  // Notify once if an old/expired session was auto-logged out on page open
  useEffect(() => {
    if (expiredOnLoadRef.current) {
      expiredOnLoadRef.current = false;
      notify('info', 'Your previous session expired. Please sign in again.');
    }
  }, [notify]);

  // Live idle (30 min) + max-age (2 hr) auto-logout monitor
  useEffect(() => {
    if (!userSession?.token) return undefined;
    let lastTouch = Number(userSession.lastActiveAt || Date.now());

    const touchActivity = () => {
      const now = Date.now();
      if (now - lastTouch < 25000) return;
      lastTouch = now;
      try {
        const raw = localStorage.getItem('ks_user_session');
        if (!raw) return;
        const cur = JSON.parse(raw);
        cur.lastActiveAt = now;
        localStorage.setItem('ks_user_session', JSON.stringify(cur));
      } catch {}
    };

    const verifySession = () => {
      try {
        const raw = localStorage.getItem('ks_user_session');
        const parsed = raw ? JSON.parse(raw) : null;
        if (isSessionExpired(parsed)) {
          saveSessionSync(null);
          try { sessionStorage.removeItem('ks_tab_session'); } catch {}
          setActiveTab((prev) =>
            ['orders', 'studio', 'tools', 'vani', 'yojna', 'mandi', 'patra', 'vigyan', 'admin', 'account'].includes(prev)
              ? 'home'
              : prev
          );
          notify('info', 'Session timed out for security. Please log in again.');
        }
      } catch {}
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, touchActivity, { passive: true }));
    document.addEventListener('visibilitychange', verifySession);
    const timer = setInterval(verifySession, 15000);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, touchActivity));
      document.removeEventListener('visibilitychange', verifySession);
      clearInterval(timer);
    };
  }, [userSession?.token, saveSessionSync, notify]);

  const goToTab = useCallback((tabId, traceId = '') => {
    if (tabId === 'trace' && traceId) setTraceOrderId(traceId);
    setProfileMenuOpen(false);
    setActiveTab(tabId);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const openTracePage = useCallback((orderId) => {
    setTraceOrderId(orderId);
    setActiveTab('trace');
    window.history.replaceState(null, '', `#trace/${encodeURIComponent(orderId)}`);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  // Auth states
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState('customer');
  const [authMethod, setAuthMethod] = useState('email');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpIsNewUser, setOtpIsNewUser] = useState(false);
  const [isFirstTimeNotice, setIsFirstTimeNotice] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [referralCode, setReferralCode] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('ref');
      if (p) {
        const clean = p.trim().toUpperCase();
        localStorage.setItem('ks_pending_ref', clean);
        return clean;
      }
      return localStorage.getItem('ks_pending_ref') || '';
    } catch {
      return '';
    }
  });
  const [myReferralCode, setMyReferralCode] = useState('');
  const [myReferralCount, setMyReferralCount] = useState(0);

  // Marketplace & Commerce states
  const [listings, setListings] = useState(FALLBACK_LISTINGS);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [flashDeals, setFlashDeals] = useState([]);
  const [impactStats, setImpactStats] = useState(null);
  const [showMap, setShowMap] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const tmr = setTimeout(() => setDebouncedSearch(searchTerm), 250);
    return () => clearTimeout(tmr);
  }, [searchTerm]);
  const [filterType, setFilterType] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('featured');
  const [displayLimit, setDisplayLimit] = useState(24);

  const [myOrders, setMyOrders] = useState([]);
  const [cartItems, setCartItems] = useState([]);
  const [cartSubtotal, setCartSubtotal] = useState(0);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [wishlistItems, setWishlistItems] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [rfqs, setRfqs] = useState([]);
  const [haritCredits, setHaritCredits] = useState(25);
  const [creditsModalOpen, setCreditsModalOpen] = useState(false);

  const addrStorageEmail = (userSession?.email || '').trim().toLowerCase();
  const [savedAddresses, setSavedAddresses] = useState(() => {
    try {
      localStorage.removeItem('ks_saved_addresses');
      localStorage.removeItem('ks_active_addr_id');
      if (!addrStorageEmail) return [];
      const raw = localStorage.getItem(`ks_saved_addresses_${addrStorageEmail}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((a) => a && a.id && a.id !== 'addr-default-1');
        }
      }
    } catch {}
    return [];
  });
  const [activeAddressId, setActiveAddressId] = useState(() => {
    try {
      if (!addrStorageEmail) return '';
      const id = localStorage.getItem(`ks_active_addr_id_${addrStorageEmail}`) || '';
      return id === 'addr-default-1' ? '' : id;
    } catch {
      return '';
    }
  });
  const [onlyNearbyFilter, setOnlyNearbyFilter] = useState(() => {
    try {
      if (!addrStorageEmail) return false;
      const id = localStorage.getItem(`ks_active_addr_id_${addrStorageEmail}`) || '';
      const raw = localStorage.getItem(`ks_saved_addresses_${addrStorageEmail}`);
      const parsed = raw ? JSON.parse(raw) : [];
      const userAddrs = Array.isArray(parsed) ? parsed.filter((a) => a && a.id && a.id !== 'addr-default-1') : [];
      return userAddrs.length > 0 && Boolean(id) && id !== 'addr-default-1';
    } catch {
      return false;
    }
  });
  const [addAddressModalOpen, setAddAddressModalOpen] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [pinLookupLoading, setPinLookupLoading] = useState(false);
  const [pinLocalities, setPinLocalities] = useState([]);
  const [pinStatusMsg, setPinStatusMsg] = useState('');
  const [newAddrForm, setNewAddrForm] = useState({
    label: '',
    recipientName: '',
    recipientPhone: '',
    pincode: '',
    city: '',
    district: '',
    state: '',
    fullAddress: '',
  });

  const handlePinInputChange = async (rawVal) => {
    const cleanPin = rawVal.replace(/\D/g, '').slice(0, 6);
    setNewAddrForm((prev) => ({ ...prev, pincode: cleanPin }));
    setPinStatusMsg('');
    if (cleanPin.length < 6) {
      setPinLocalities([]);
      return;
    }
    setPinLookupLoading(true);
    try {
      const info = await lookupIndianPinCode(cleanPin);
      setNewAddrForm((prev) => ({
        ...prev,
        pincode: cleanPin,
        city: info.city || prev.city,
        district: info.district || prev.district,
        state: info.state || prev.state,
      }));
      setPinLocalities(info.localities || []);
      setPinStatusMsg(`✓ ${[info.city, info.district, info.state].filter(Boolean).join(', ')}`);
    } catch (err) {
      setPinLocalities([]);
      setPinStatusMsg(err?.message || 'PIN lookup unavailable — enter city manually.');
    } finally {
      setPinLookupLoading(false);
    }
  };

  const activeAddress = useMemo(
    () => (activeAddressId ? savedAddresses.find((a) => a.id === activeAddressId) : null) || null,
    [savedAddresses, activeAddressId]
  );

  // Checkout & Product Detail states
  const [detailItem, setDetailItem] = useState(null);
  const [detailSellerQuery, setDetailSellerQuery] = useState('');
  const [detailReviews, setDetailReviews] = useState([]);
  const [buyItem, setBuyItem] = useState(null);
  const [cartCheckoutItems, setCartCheckoutItems] = useState([]);
  const [buyQty, setBuyQty] = useState('');
  const [deliveryMode, setDeliveryMode] = useState('delivery');
  const [deliverySlot, setDeliverySlot] = useState('');
  const [useHaritCredits, setUseHaritCredits] = useState(false);
  const [crateReturn, setCrateReturn] = useState(true);
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [paymentPageOpen, setPaymentPageOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [upiId, setUpiId] = useState('');
  const [cardDetails, setCardDetails] = useState({ number: '', name: '', expiry: '', cvv: '' });
  const [selectedBank, setSelectedBank] = useState('');
  const [orderLoading, setOrderLoading] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  // Farmer Harvest Listing Modal + Price Suggest
  const [listHarvestOpen, setListHarvestOpen] = useState(false);
  const [newCrop, setNewCrop] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newQty, setNewQty] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newOrganic, setNewOrganic] = useState(true);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [priceSuggest, setPriceSuggest] = useState(null);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  // Farmer Tools States
  const [schemes, setSchemes] = useState(DEFAULT_SCHEMES);
  const [vaniQuery, setVaniQuery] = useState('');
  const [vaniAnswer, setVaniAnswer] = useState('');
  const [voiceKioskMode, setVoiceKioskMode] = useState(false);
  const [yojnaAadhaar, setYojnaAadhaar] = useState('');
  const [yojnaLandAcres, setYojnaLandAcres] = useState('');
  const [yojnaResult, setYojnaResult] = useState('');
  const [calcCrop, setCalcCrop] = useState('');
  const [calcQty, setCalcQty] = useState('');
  const [mandiComparison, setMandiComparison] = useState(null);

  const [patraRecipient, setPatraRecipient] = useState('');
  const [patraSubject, setPatraSubject] = useState('');
  const [patraDistrict, setPatraDistrict] = useState('');
  const [patraApplicantName, setPatraApplicantName] = useState('');
  const [patraGuardianName, setPatraGuardianName] = useState('');
  const [patraVillageAddress, setPatraVillageAddress] = useState('');
  const [patraMobile, setPatraMobile] = useState('');
  const [patraDraft, setPatraDraft] = useState('');

  const [soilType, setSoilType] = useState('');
  const [waterAccess, setWaterAccess] = useState('');
  const [landArea, setLandArea] = useState('');
  const [vigyanLocation, setVigyanLocation] = useState('');
  const [vigyanOutput, setVigyanOutput] = useState('');
  const [vigyanLoading, setVigyanLoading] = useState(false);

  const [adminPortalMode, setAdminPortalMode] = useState(false);
  const [authRolePicked, setAuthRolePicked] = useState(true);

  const isFarmer = userSession?.role === 'farmer';
  const isCustomer = userSession?.role === 'customer';
  const sessionEmailLower = (userSession?.email || '').trim().toLowerCase();
  const isAdmin = ADMIN_OWNER_EMAILS.includes(sessionEmailLower);

  // Auto-logout any stale non-whitelisted admin session & guard #admin tab
  useEffect(() => {
    if (userSession?.role === 'admin' && !isAdmin) {
      saveSessionSync(null);
      try { sessionStorage.removeItem('ks_tab_session'); } catch {}
      setActiveTab('home');
      notify('info', 'Signed out of unauthorized Admin session. Please sign in with an authorized owner email.');
      return;
    }
    if (activeTab === 'admin' && !isAdmin) {
      setActiveTab('home');
    }
  }, [userSession, isAdmin, activeTab, saveSessionSync, notify]);

  // Online & Sunlight Effects
  useEffect(() => {
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  useEffect(() => {
    if (darkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    try { localStorage.setItem('ks_dark_mode', String(darkMode)); } catch {}
  }, [darkMode]);

  useEffect(() => {
    try {
      sessionStorage.setItem('ks_tab_session', activeTab);
      if (activeTab === 'home') {
        if (window.location.hash && !window.location.hash.includes('access_token=') && !window.location.hash.includes('credential=')) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      } else if (activeTab === 'trace' && traceOrderId) {
        window.history.replaceState(null, '', `#trace/${encodeURIComponent(traceOrderId)}`);
      } else if (activeTab === 'studio' && studioSubTab && studioSubTab !== 'orders') {
        window.history.replaceState(null, '', `#studio/${studioSubTab}`);
      } else {
        window.history.replaceState(null, '', `#${activeTab}`);
      }
    } catch {}
  }, [activeTab, traceOrderId, studioSubTab]);

  useEffect(() => { try { localStorage.setItem('ks_lang', lang); } catch {} }, [lang]);
  useEffect(() => {
    try {
      if (!addrStorageEmail) {
        setSavedAddresses([]);
        setActiveAddressId('');
        setOnlyNearbyFilter(false);
        return;
      }
      const raw = localStorage.getItem(`ks_saved_addresses_${addrStorageEmail}`);
      const parsed = raw ? JSON.parse(raw) : [];
      const cleanList = Array.isArray(parsed) ? parsed.filter((a) => a && a.id && a.id !== 'addr-default-1') : [];
      const savedId = localStorage.getItem(`ks_active_addr_id_${addrStorageEmail}`) || '';
      const validId = cleanList.some((a) => a.id === savedId) ? savedId : '';
      setSavedAddresses(cleanList);
      setActiveAddressId(validId);
      setOnlyNearbyFilter(Boolean(validId));
    } catch {
      setSavedAddresses([]);
      setActiveAddressId('');
      setOnlyNearbyFilter(false);
    }
  }, [addrStorageEmail]);
  useEffect(() => {
    try {
      if (addrStorageEmail) {
        localStorage.setItem(`ks_saved_addresses_${addrStorageEmail}`, JSON.stringify(savedAddresses));
      }
    } catch {}
  }, [addrStorageEmail, savedAddresses]);
  useEffect(() => {
    try {
      if (addrStorageEmail) {
        localStorage.setItem(`ks_active_addr_id_${addrStorageEmail}`, activeAddressId);
      }
    } catch {}
  }, [addrStorageEmail, activeAddressId]);
  useEffect(() => {
    if (!activeAddress && onlyNearbyFilter) setOnlyNearbyFilter(false);
  }, [activeAddress, onlyNearbyFilter]);

  useEffect(() => {
    if (patraDraft) {
      setPatraDraft(
        buildRegionalLetter({
          lang,
          recipient: patraRecipient,
          district: patraDistrict,
          subject: patraSubject,
          applicant: patraApplicantName,
          guardian: patraGuardianName,
          village: patraVillageAddress,
          mobile: patraMobile,
        })
      );
    }
  }, [lang]);

  const reloadListings = useCallback(() => {
    setListingsLoading(true);
    apiFetch('/api/listings')
      .then((data) => {
        if (Array.isArray(data.listings) && data.listings.length > 0) setListings(data.listings);
      })
      .catch(() => {})
      .finally(() => setListingsLoading(false));
  }, []);

  useEffect(() => {
    reloadListings();
    apiFetch('/api/schemes').then((d) => { if (Array.isArray(d.schemes)) setSchemes(d.schemes); }).catch(() => {});
    apiFetch('/api/flash-deals').then((d) => { if (Array.isArray(d.deals)) setFlashDeals(d.deals); }).catch(() => {});
    apiFetch('/api/impact-stats').then((d) => setImpactStats(d)).catch(() => {});
    apiFetch('/api/rfqs').then((d) => { if (Array.isArray(d.rfqs)) setRfqs(d.rfqs); }).catch(() => {});
  }, [reloadListings]);

  // Load user-scoped persisted data when signed in
  const refreshUserScopedData = useCallback(() => {
    if (!userSession?.token) {
      setMyOrders([]);
      setCartItems([]);
      setCartSubtotal(0);
      setWishlistItems([]);
      setSubscriptions([]);
      return;
    }
    apiFetch('/api/orders')
      .then((d) => { if (Array.isArray(d.orders)) setMyOrders(d.orders); })
      .catch((e) => {
        if (e.status === 401) {
          saveSessionSync(null);
          notify('info', 'Session expired. Please sign in again.');
        }
      });
    apiFetch('/api/cart').then((d) => {
      setCartItems(d.items || []);
      setCartSubtotal(d.subtotal || 0);
    }).catch(() => {});
    apiFetch('/api/wishlist').then((d) => setWishlistItems(d.items || [])).catch(() => {});
    apiFetch('/api/subscriptions').then((d) => setSubscriptions(d.subscriptions || [])).catch(() => {});
    apiFetch('/api/user/profile').then((d) => {
      if (typeof d?.profile?.harit_credits === 'number') setHaritCredits(d.profile.harit_credits);
      if (d?.profile?.referral_code) setMyReferralCode(d.profile.referral_code);
      if (typeof d?.profile?.referral_count === 'number') setMyReferralCount(d.profile.referral_count);
    }).catch(() => {});
  }, [userSession?.token, saveSessionSync, notify]);

  useEffect(() => {
    refreshUserScopedData();
  }, [refreshUserScopedData]);

  // Live Mandi comparison
  useEffect(() => {
    if (activeTab !== 'mandi' || (!isFarmer && !isAdmin) || !calcCrop) {
      if (!calcCrop) setMandiComparison(null);
      return;
    }
    const qtl = Math.max(0.1, Number(calcQty || 0) / 100);
    if (!Number(calcQty)) {
      setMandiComparison(null);
      return;
    }
    apiFetch(`/api/mandi-comparison?crop=${encodeURIComponent(calcCrop)}&quantity_qtl=${qtl}`)
      .then((data) => setMandiComparison(data))
      .catch(() => {});
  }, [activeTab, isFarmer, isAdmin, calcCrop, calcQty]);

  // Live price suggestion in List Harvest modal
  useEffect(() => {
    if (!listHarvestOpen || !newCrop.trim()) {
      setPriceSuggest(null);
      return;
    }
    const timer = setTimeout(() => {
      apiFetch(`/api/farmer/price-suggest?crop=${encodeURIComponent(newCrop.trim())}`)
        .then((d) => setPriceSuggest(d))
        .catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [listHarvestOpen, newCrop]);

  // Fetch item reviews when opening Detail modal
  useEffect(() => {
    if (!detailItem) {
      setDetailReviews([]);
      return;
    }
    apiFetch(`/api/reviews?listing_id=${detailItem.id}`)
      .then((d) => setDetailReviews(d.reviews || []))
      .catch(() => {});
  }, [detailItem]);

  const renderedPatraDraft = useMemo(() => {
    if (patraDraft) return patraDraft;
    return buildRegionalLetter({
      lang,
      recipient: patraRecipient,
      district: patraDistrict,
      subject: patraSubject,
      applicant: patraApplicantName,
      guardian: patraGuardianName,
      village: patraVillageAddress,
      mobile: patraMobile,
    });
  }, [
    patraDraft, lang, patraRecipient, patraDistrict, patraSubject,
    patraApplicantName, patraGuardianName, patraVillageAddress, patraMobile,
  ]);

  const openRoleAuthModal = useCallback((targetRole, preferredMethod = 'email', skipRoleStep = true) => {
    setAuthLoading(false);
    setAuthError('');
    setAuthPassword('');
    setAuthName('');
    setAuthPhone('');
    setOtpSent(false);
    setOtpIsNewUser(false);
    setIsFirstTimeNotice(false);
    setOtpCode('');
    setDevOtpHint('');
    setSelectedRole(targetRole);
    setAdminPortalMode(targetRole === 'admin');
    setAuthRolePicked(skipRoleStep || targetRole === 'admin');
    setAuthMethod(preferredMethod || 'email');
    setAuthModalOpen(true);
  }, []);

  // Secret #admin-portal URL & Ctrl/Cmd+Shift+A shortcut for Owner Admin sign-in
  useEffect(() => {
    const checkAdminPortalTrigger = () => {
      const h = (window.location.hash || '').trim().toLowerCase();
      if (h === '#admin-portal' || h === '#admin-login') {
        if (isAdmin) {
          goToTab('admin');
        } else {
          openRoleAuthModal('admin', 'email');
        }
      }
    };
    checkAdminPortalTrigger();
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key?.toLowerCase() === 'a') {
        e.preventDefault();
        if (isAdmin) goToTab('admin');
        else openRoleAuthModal('admin', 'email');
      }
    };
    window.addEventListener('hashchange', checkAdminPortalTrigger);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', checkAdminPortalTrigger);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isAdmin, openRoleAuthModal, goToTab]);

  const postAuthRedirect = (role) => {
    const pending = pendingFeatureRef.current;
    pendingFeatureRef.current = null;
    if (pending && (role === 'farmer' || role === 'admin')) {
      if (pending.tabId === 'studio' && pending.subTab) {
        setStudioSubTab(pending.subTab);
      }
      goToTab(pending.tabId);
      return;
    }
    if (role === 'admin') goToTab('admin');
    else if (role === 'farmer') goToTab('studio');
    else goToTab('siddha');
  };

  const triggerDirectGoogleLogin = async () => {
    setAuthError('');
    const roleToUse = selectedRole;

    const completeGoogleSession = async (name, email, picture = '') => {
      setAuthLoading(true);
      try {
        const data = await apiFetch('/api/oauth-login', {
          method: 'POST',
          body: JSON.stringify({ provider: 'google', role: roleToUse, name, email, referral_code: referralCode.trim() }),
        });
        saveSessionSync({ ...data.user, picture, token: data.token, role: roleToUse });
        if (data.referral_applied) {
          try { localStorage.removeItem('ks_pending_ref'); } catch {}
          notify('success', `Referral bonus applied! You got ₹40 Krishi Cash (+₹15 extra from ${data.referral_applied.referrer_name}).`);
        }
        setAuthModalOpen(false);
        postAuthRedirect(roleToUse);
      } catch (err) {
        setAuthError(err.message || 'Google Sign-In failed.');
      } finally {
        setAuthLoading(false);
      }
    };

    if (!GOOGLE_CLIENT_ID) {
      setAuthError('VITE_GOOGLE_CLIENT_ID is missing in frontend/.env.');
      return;
    }
    if (!window.google?.accounts?.oauth2) {
      setAuthError('Google Sign-In script was blocked by browser/Brave Shields. Please lower Shields or use Email OTP.');
      return;
    }

    try {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'openid email profile',
        callback: async (tokenResp) => {
          if (tokenResp?.error || !tokenResp?.access_token) {
            setAuthError(tokenResp?.error_description || 'Google authorization was cancelled.');
            return;
          }
          try {
            const uRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
              headers: { Authorization: `Bearer ${tokenResp.access_token}` },
            });
            const u = await uRes.json();
            if (!u?.email) throw new Error('Email permission not granted');
            await completeGoogleSession(u.name || u.email.split('@')[0], u.email, u.picture || '');
          } catch (e) {
            setAuthError(`Could not retrieve Google profile: ${e?.message || 'network error'}`);
          }
        },
        error_callback: (err) => setAuthError(`Google Sign-In error (${err?.type || err?.message || 'blocked'}).`),
      });
      client.requestAccessToken({ prompt: 'select_account' });
    } catch (e) {
      setAuthError(`Google Sign-In failed: ${e?.message || 'unknown error'}`);
    }
  };

  const triggerDirectFacebookLogin = async () => {
    setAuthError('Facebook SDK login requires a live App ID callback. Please use Google, OTP, or Email & Password.');
  };

  const handleRegisterAccount = async (e) => {
    e.preventDefault();
    setAuthError('');
    const roleToUse = selectedRole;
    const cleanName = authName.trim();
    const cleanEmail = authEmail.trim().toLowerCase();
    if (!cleanName || !cleanEmail || !authPassword.trim()) {
      setAuthError('Please fill in your name, email, and password.');
      return;
    }
    setAuthLoading(true);
    try {
      const data = await apiFetch('/api/register', {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: authPhone.trim(),
          password: authPassword,
          role: roleToUse,
          referral_code: referralCode.trim(),
        }),
      });
      saveSessionSync({ ...data.user, token: data.token, role: roleToUse });
      setAuthModalOpen(false);
      if (data.referral_applied) {
        try { localStorage.removeItem('ks_pending_ref'); } catch {}
        notify('success', `Welcome ${cleanName}! Account created with ₹40 Krishi Cash (Referral Bonus!).`);
      } else {
        notify('success', `Welcome ${cleanName}! Account created with ₹25 Krishi Cash.`);
      }
      postAuthRedirect(roleToUse);
    } catch (err) {
      setAuthError(err.message || 'Could not create account.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasswordSignIn = async (e) => {
    e.preventDefault();
    setAuthError('');
    const roleToUse = selectedRole;
    const cleanEmail = authEmail.trim().toLowerCase();
    const cleanName = authName.trim() || cleanEmail.split('@')[0] || 'User';
    if (!cleanEmail || !authPassword.trim()) {
      setAuthError('Please enter your email and password.');
      return;
    }
    setAuthLoading(true);
    try {
      const data = await apiFetch('/api/password-login', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, password: authPassword, role: roleToUse, name: cleanName }),
      });
      saveSessionSync({ ...data.user, token: data.token, role: roleToUse });
      setAuthModalOpen(false);
      postAuthRedirect(roleToUse);
    } catch (err) {
      if (err?.status === 404) {
        setIsFirstTimeNotice(true);
        setAuthMethod('register');
        setAuthError('');
      } else {
        setAuthError(err.message || 'Invalid credentials or backend unreachable.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleContinueEmail = async (e) => {
    e?.preventDefault?.();
    setAuthError('');
    setIsFirstTimeNotice(false);
    const target = authEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    setAuthLoading(true);
    try {
      const check = await apiFetch('/api/auth/check-email', {
        method: 'POST',
        body: JSON.stringify({ email: target }),
      });
      if (!check.exists) {
        setIsFirstTimeNotice(true);
        setAuthMethod('register');
        setAuthLoading(false);
        return;
      }
      if (check.has_password) {
        setAuthMethod('password');
        setAuthLoading(false);
        return;
      }
      // Existing Google/OTP user without password -> send login OTP automatically
      const otpRes = await apiFetch('/api/send-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier: target, email: target, name: check.name || '', role: selectedRole }),
      });
      setOtpIsNewUser(Boolean(otpRes.is_new_user));
      setOtpSent(true);
      setAuthMethod('otp');
      const codeHint = otpRes.dev_otp || otpRes.otp || '';
      setDevOtpHint(codeHint ? `OTP generated for ${target} (Code: ${codeHint})` : otpRes.message || `6-digit OTP sent to ${target}.`);
    } catch (err) {
      setAuthError(err.message || 'Could not check account status.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendOtp = async () => {
    setAuthError('');
    const target = authEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    setAuthLoading(true);
    try {
      const data = await apiFetch('/api/send-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier: target, email: target, name: authName.trim() || '', role: selectedRole }),
      });
      setOtpIsNewUser(Boolean(data.is_new_user));
      setOtpSent(true);
      const codeHint = data.dev_otp || data.otp || '';
      setDevOtpHint(codeHint ? `OTP generated for ${target} (Code: ${codeHint})` : data.message || `6-digit OTP sent to ${target}.`);
    } catch (err) {
      setAuthError(err.message || 'Backend server on port 8000 is unreachable.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setAuthError('');
    const roleToUse = selectedRole;
    const cleanEmail = authEmail.trim().toLowerCase();
    const typedName = authName.trim();
    if (otpIsNewUser && !typedName) {
      setAuthError('Please enter your full name to create your account.');
      return;
    }
    setAuthLoading(true);
    try {
      const data = await apiFetch('/api/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          identifier: cleanEmail,
          email: cleanEmail,
          otp: otpCode.trim(),
          role: roleToUse,
          name: typedName,
          phone: authPhone.trim(),
          referral_code: referralCode.trim(),
        }),
      });
      saveSessionSync({ ...data.user, token: data.token, role: roleToUse });
      setAuthModalOpen(false);
      if (data.referral_applied) {
        try { localStorage.removeItem('ks_pending_ref'); } catch {}
        notify('success', `Welcome ${data.user?.name || typedName}! Account created with ₹40 Krishi Cash (Referral Bonus!).`);
      } else if (data.is_new_user) {
        notify('success', `Welcome ${data.user?.name || typedName}! Account created with ₹25 Krishi Cash.`);
      }
      postAuthRedirect(roleToUse);
    } catch (err) {
      setAuthError(err.message || 'OTP verification failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const resolveGpsAddress = useCallback(() => new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation not supported'));
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let city = 'Current GPS Location';
        let district = '';
        let state = '';
        let fullAddress = `GPS (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
        try {
          const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
          if (r.ok) {
            const d = await r.json();
            const a = d.address || {};
            city = a.city || a.town || a.village || a.suburb || city;
            district = a.state_district || a.county || '';
            state = a.state || '';
            fullAddress = d.display_name || [city, district, state].filter(Boolean).join(', ');
          }
        } catch {}
        const gpsEntry = {
          id: 'addr-gps-live',
          label: `GPS: ${city}${district ? ', ' + district : ''}`,
          recipientName: '',
          recipientPhone: '',
          city,
          district,
          state,
          fullAddress,
          lat: latitude,
          lng: longitude,
        };
        setSavedAddresses((prev) => [gpsEntry, ...prev.filter((x) => x.id !== 'addr-gps-live')]);
        setActiveAddressId('addr-gps-live');
        setGpsLoading(false);
        resolve(gpsEntry);
      },
      (err) => {
        setGpsLoading(false);
        reject(err);
      },
      { timeout: 8000 }
    );
  }), []);

  const handleUseCurrentGps = async () => {
    try {
      const gpsEntry = await resolveGpsAddress();
      setOnlyNearbyFilter(true);
      notify('success', `GPS updated to ${gpsEntry.city}! Showing harvests within 50 km.`);
    } catch {
      notify('error', 'Could not fetch GPS location. Please allow permission.');
    }
  };

  const deliverabilityMap = useMemo(() => {
    const map = new Map();
    for (const item of listings) map.set(item.id, checkLocationDeliverable(item, activeAddress));
    return map;
  }, [listings, activeAddress]);

  const nearbyCount = useMemo(
    () => listings.filter((x) => deliverabilityMap.get(x.id)?.ok).length,
    [listings, deliverabilityMap]
  );

  const scrollSentinelRef = useRef(null);

  const getCanonicalCropTitle = useCallback((item) => {
    const raw = String(item?.crop || '').trim();
    const loc = String(item?.location || '').toLowerCase();
    const m = raw.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    if (m && m[1] && m[2] && loc.includes(m[2].trim().toLowerCase())) {
      return m[1].trim();
    }
    return raw;
  }, []);

  const visibleListings = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const filtered = listings.filter((item) => {
      const canonical = getCanonicalCropTitle(item);
      const locName = getLocalizedCrop(canonical, lang);
      const matchSearch =
        !q ||
        canonical.toLowerCase().includes(q) ||
        item.crop?.toLowerCase().includes(q) ||
        locName?.toLowerCase().includes(q) ||
        item.farmer?.toLowerCase().includes(q) ||
        item.location?.toLowerCase().includes(q) ||
        item.bio_inputs?.toLowerCase().includes(q);
      const matchType =
        filterType === 'all' ||
        (filterType === 'organic' && item.organic) ||
        (filterType === 'general' && !item.organic);
      const matchCat = matchesProductCategory(canonical, categoryFilter);
      const matchLoc = !onlyNearbyFilter || deliverabilityMap.get(item.id)?.ok;
      return matchSearch && matchType && matchCat && matchLoc;
    });

    // Prioritize harvests near the user's selected/added location first
    return [...filtered].sort((a, b) => {
      const da = deliverabilityMap.get(a.id);
      const db = deliverabilityMap.get(b.id);
      if (Boolean(da?.ok) !== Boolean(db?.ok)) return da?.ok ? -1 : 1;
      return Number(da?.estKm ?? 999) - Number(db?.estKm ?? 999);
    });
  }, [listings, debouncedSearch, filterType, categoryFilter, lang, onlyNearbyFilter, deliverabilityMap, getCanonicalCropTitle]);

  // Group identical product varieties into 1 unique card; all farmers & locations appear inside on click
  const groupedProducts = useMemo(() => {
    const map = new Map();
    for (const item of visibleListings) {
      const title = getCanonicalCropTitle(item);
      const key = `${title.toLowerCase()}::${item.organic ? '1' : '0'}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          title,
          primaryItem: item,
          sellers: [],
          totalQtyKg: 0,
          minPrice: Number(item.price_per_kg || 0),
          maxPrice: Number(item.price_per_kg || 0),
        });
      }
      const grp = map.get(key);
      grp.sellers.push(item);
      grp.totalQtyKg += Number(item.quantity_kg || 0);
      const p = Number(item.price_per_kg || 0);
      if (p < grp.minPrice) grp.minPrice = p;
      if (p > grp.maxPrice) grp.maxPrice = p;
    }
    const arr = Array.from(map.values());
    if (sortBy === 'price_asc') return arr.sort((a, b) => a.minPrice - b.minPrice);
    if (sortBy === 'price_desc') return arr.sort((a, b) => b.minPrice - a.minPrice);
    if (sortBy === 'sellers_desc') return arr.sort((a, b) => b.sellers.length - a.sellers.length);
    return arr;
  }, [visibleListings, getCanonicalCropTitle, sortBy]);

  const detailGroup = useMemo(() => {
    if (!detailItem) return null;
    const title = getCanonicalCropTitle(detailItem);
    const matching = listings
      .filter(
        (x) =>
          getCanonicalCropTitle(x).toLowerCase() === title.toLowerCase() &&
          Boolean(x.organic) === Boolean(detailItem.organic) &&
          (!onlyNearbyFilter || deliverabilityMap.get(x.id)?.ok)
      )
      .sort((a, b) => {
        const da = deliverabilityMap.get(a.id);
        const db = deliverabilityMap.get(b.id);
        if (Boolean(da?.ok) !== Boolean(db?.ok)) return da?.ok ? -1 : 1;
        return Number(da?.estKm ?? 999) - Number(db?.estKm ?? 999);
      });
    return {
      title,
      sellers: matching.length > 0 ? matching : [detailItem],
      totalQtyKg: matching.reduce((acc, s) => acc + Number(s.quantity_kg || 0), 0),
    };
  }, [detailItem, listings, deliverabilityMap, getCanonicalCropTitle]);

  useEffect(() => {
    setDetailSellerQuery('');
  }, [detailItem?.id]);

  useEffect(() => {
    setDisplayLimit(24);
  }, [searchTerm, filterType, categoryFilter, sortBy, onlyNearbyFilter, activeAddressId]);

  // Seamless infinite scroll: automatically load more cards as user scrolls down
  useEffect(() => {
    const el = scrollSentinelRef.current;
    if (!el || activeTab !== 'siddha') return undefined;
    if (displayLimit >= groupedProducts.length) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setDisplayLimit((prev) => Math.min(groupedProducts.length, prev + 24));
        }
      },
      { rootMargin: '500px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeTab, displayLimit, groupedProducts.length]);

  const wishlistIdSet = useMemo(() => new Set(wishlistItems.map((w) => w.id)), [wishlistItems]);

  const modalCropTotal = buyItem ? round2(Number(buyQty || 0) * Number(buyItem.price_per_kg || 0)) : 0;
  const modalDeliveryFee = buyItem && deliveryMode === 'delivery' ? round2(45 + Number(buyItem.distance_km || 0) * 4.5) : 0;
  const modalGrandTotal = round2(modalCropTotal + modalDeliveryFee);

  const handleToggleWishlist = useCallback(async (item) => {
    if (!userSession?.token) {
      openRoleAuthModal('customer');
      return;
    }
    const prevList = wishlistItems;
    const wasSaved = wishlistIdSet.has(item.id);
    setWishlistItems(wasSaved ? prevList.filter((w) => w.id !== item.id) : [item, ...prevList]);
    try {
      const d = await apiFetch('/api/wishlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ listing_id: item.id }),
      });
      notify('success', d.saved ? `${item.crop} saved to Wishlist!` : `Removed ${item.crop} from Wishlist.`);
      apiFetch('/api/wishlist').then((w) => setWishlistItems(w.items || [])).catch(() => {});
    } catch (err) {
      setWishlistItems(prevList);
      notify('error', err.message);
    }
  }, [userSession?.token, wishlistItems, wishlistIdSet, openRoleAuthModal, notify]);

  const handleAddToCart = useCallback(async (item, qty = 2) => {
    if (!userSession?.token) {
      openRoleAuthModal('customer');
      return;
    }
    const prevItems = cartItems;
    const prevSub = cartSubtotal;
    const existing = cartItems.find((c) => c.id === item.id);
    const targetQty = (existing ? Number(existing.cart_qty_kg) : 0) + qty;
    const optimisticItems = existing
      ? cartItems.map((c) => (c.id === item.id ? { ...c, cart_qty_kg: targetQty } : c))
      : [{ ...item, cart_qty_kg: targetQty }, ...cartItems];
    setCartItems(optimisticItems);
    setCartSubtotal(round2(optimisticItems.reduce((acc, c) => acc + Number(c.cart_qty_kg || 0) * Number(c.price_per_kg || 0), 0)));
    try {
      const d = await apiFetch('/api/cart', {
        method: 'POST',
        body: JSON.stringify({ listing_id: item.id, quantity_kg: targetQty }),
      });
      setCartItems(d.items || []);
      setCartSubtotal(d.subtotal || 0);
      notify('success', `${item.crop} added to Farm Basket!`);
    } catch (err) {
      setCartItems(prevItems);
      setCartSubtotal(prevSub);
      notify('error', err.message);
    }
  }, [userSession?.token, cartItems, cartSubtotal, openRoleAuthModal, notify]);

  const handleUpdateCartQty = async (listingId, qty) => {
    try {
      const d = await apiFetch('/api/cart', {
        method: 'POST',
        body: JSON.stringify({ listing_id: listingId, quantity_kg: qty }),
      });
      setCartItems(d.items || []);
      setCartSubtotal(d.subtotal || 0);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const ensureLocationForItems = useCallback(async (itemsToCheck) => {
    let addr = activeAddress;
    if (!addr) {
      notify('info', 'Please allow location access to verify 50 km delivery before placing your order.');
      try {
        addr = await resolveGpsAddress();
        notify('success', `Location detected: ${addr.city}.`);
      } catch {
        notify('info', 'Location permission denied — please enter your PIN code or delivery address first.');
        setNewAddrForm({
          label: '',
          recipientName: '',
          recipientPhone: '',
          city: '',
          district: '',
          state: '',
          fullAddress: '',
        });
        setAddAddressModalOpen(true);
        return false;
      }
    }
    for (const it of itemsToCheck) {
      const locCheck = checkLocationDeliverable(it, addr);
      if (!locCheck.ok) {
        notify('info', `"${it.crop}" from ${it.location} is outside 50 km of ${addr.label}. Add a local address or browse nearby farms.`);
        setOnlyNearbyFilter(true);
        return false;
      }
    }
    return true;
  }, [activeAddress, resolveGpsAddress, notify]);

  const handleProductBuyAttempt = useCallback(async (item) => {
    if (!item || Number(item.quantity_kg || 0) <= 0) return;
    if (!userSession?.token) {
      openRoleAuthModal('customer');
      return;
    }
    const ok = await ensureLocationForItems([item]);
    if (!ok) return;
    setCartCheckoutItems([]);
    setBuyItem(item);
    setBuyQty('');
    setDeliverySlot('');
    setBuyerName('');
    setBuyerPhone('');
    setBuyerAddress('');
    setPaymentPageOpen(false);
    setConfirmedOrder(null);
  }, [userSession, openRoleAuthModal, ensureLocationForItems]);

  const startCartCheckout = async () => {
    if (cartItems.length === 0) return;
    const ok = await ensureLocationForItems(cartItems);
    if (!ok) return;
    setBuyItem(null);
    setCartCheckoutItems(cartItems);
    setDeliverySlot('');
    setBuyerName('');
    setBuyerPhone('');
    setBuyerAddress('');
    setCartDrawerOpen(false);
    setPaymentPageOpen(false);
    setConfirmedOrder(null);
  };

  const handleSubscribeBox = async () => {
    if (cartItems.length === 0) return;
    try {
      const d = await apiFetch('/api/subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          title: `Weekly Organic Box (${cartItems.length} Farms)`,
          items: cartItems.map((c) => ({ listing_id: c.id, crop: c.crop, qty_kg: c.cart_qty_kg })),
          frequency: 'weekly',
          delivery_slot: deliverySlot,
          total_per_cycle: cartSubtotal,
        }),
      });
      setSubscriptions((prev) => [d.subscription, ...prev]);
      setCartDrawerOpen(false);
      notify('success', 'Weekly Organic Kitchen Box subscribed!');
      goToTab('orders');
    } catch (err) {
      notify('error', err.message);
    }
  };

  const closeCheckoutCompletely = () => {
    setBuyItem(null);
    setCartCheckoutItems([]);
    setPaymentPageOpen(false);
    setConfirmedOrder(null);
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    const isCartMode = !buyItem && cartCheckoutItems.length > 0;
    if (!buyItem && !isCartMode) return;

    let payDetail = '';
    if (paymentMethod === 'Card') {
      const digitsOnly = cardDetails.number.replace(/\s+/g, '');
      const expiryClean = cardDetails.expiry.replace(/\s+/g, '');
      const [expMm, expYy] = expiryClean.split('/');
      const mmNum = Number(expMm);
      const validExpiry = /^\d{2}\/\d{2}$/.test(expiryClean) && mmNum >= 1 && mmNum <= 12 && Number(expYy) >= 0;
      const cvvDigits = cardDetails.cvv.replace(/\D/g, '');
      if (digitsOnly.length < 16 || !cardDetails.name.trim() || !validExpiry || cvvDigits.length < 3) {
        notify('error', 'Please enter a valid 16-digit Card Number, Cardholder Name, Expiry (MM/YY), and 3-4 digit CVV.');
        return;
      }
      payDetail = `Card ending •••• ${digitsOnly.slice(-4)}`;
    } else if (paymentMethod === 'UPI') {
      const trimmedUpi = upiId.trim();
      if (trimmedUpi && !/^[\w.-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(trimmedUpi)) {
        notify('error', 'Please enter a valid UPI ID (e.g. name@ybl) or leave blank for QR Scan.');
        return;
      }
      payDetail = trimmedUpi ? `UPI ID: ${trimmedUpi}` : 'UPI QR Scan';
    } else if (paymentMethod === 'NetBanking') {
      if (!selectedBank) {
        notify('error', 'Please select your bank for NetBanking.');
        return;
      }
      payDetail = selectedBank;
    } else {
      payDetail = 'COD / Farm-Gate Pickup';
    }

    setOrderLoading(true);
    try {
      // Create & verify Razorpay / Escrow order before final DB commit
      let rzpOrderId = '';
      let rzpPayId = '';
      if (paymentMethod !== 'COD') {
        const payOrd = await apiFetch('/api/payments/create-order', {
          method: 'POST',
          body: JSON.stringify({ amount_inr: Math.max(1, modalGrandTotal || cartSubtotal), receipt: `ks_${Date.now()}` }),
        });
        rzpOrderId = payOrd.order_id || '';
        rzpPayId = `pay_${Date.now()}`;
        await apiFetch('/api/payments/verify', {
          method: 'POST',
          body: JSON.stringify({ razorpay_order_id: rzpOrderId, razorpay_payment_id: rzpPayId, razorpay_signature: '' }),
        });
      }

      let orderData;
      const idempKey = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ks-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      if (isCartMode) {
        const res = await apiFetch('/api/cart/checkout', {
          method: 'POST',
          headers: { 'Idempotency-Key': idempKey },
          body: JSON.stringify({
            buyer_name: buyerName.trim(),
            buyer_phone: buyerPhone.trim(),
            delivery_address: buyerAddress.trim(),
            delivery_mode: deliveryMode,
            delivery_slot: deliverySlot,
            payment_method: paymentMethod,
            payment_detail: payDetail,
            use_harit_credits: useHaritCredits,
            crate_return: crateReturn,
            razorpay_order_id: rzpOrderId,
            razorpay_payment_id: rzpPayId,
          }),
        });
        orderData = res.order;
        setCartItems([]);
        setCartSubtotal(0);
        setCartCheckoutItems([]);
        reloadListings();
      } else {
        const orderedQty = Math.min(Number(buyItem.quantity_kg || 1), Math.max(1, Number(buyQty || 1)));
        const resolvedAddr = deliveryMode === 'delivery' ? buyerAddress : `Self-Pickup (${buyItem.location})`;
        const res = await apiFetch('/api/orders', {
          method: 'POST',
          headers: { 'Idempotency-Key': idempKey },
          body: JSON.stringify({
            listing_id: buyItem.id,
            quantity_kg: orderedQty,
            buyer_name: buyerName.trim(),
            buyer_phone: buyerPhone.trim(),
            buyer_email: userSession?.email || '',
            buyer_address: resolvedAddr,
            delivery_address: resolvedAddr,
            delivery_mode: deliveryMode,
            delivery_slot: deliverySlot,
            payment_method: paymentMethod,
            payment_detail: payDetail,
            use_harit_credits: useHaritCredits,
            crate_return: crateReturn,
            razorpay_order_id: rzpOrderId,
            razorpay_payment_id: rzpPayId,
          }),
        });
        orderData = res.order;
        const rem = typeof res.remaining_kg === 'number' ? res.remaining_kg : Math.max(0, Number(buyItem.quantity_kg) - orderedQty);
        setListings((prev) => prev.map((it) => (it.id === buyItem.id ? { ...it, quantity_kg: rem } : it)));
      }

      setConfirmedOrder(orderData);
      setPaymentPageOpen(false);
      setCardDetails({ number: '', name: '', expiry: '', cvv: '' });
      setUpiId('');
      setMyOrders((prev) => [orderData, ...prev]);
      notify('success', `Order ${orderData?.order_id || ''} confirmed!`);
      refreshUserScopedData();
    } catch (err) {
      notify('error', err.message || 'Order could not be placed. Please try again.');
    } finally {
      setOrderLoading(false);
    }
  };

  const handleReorder = (ord) => {
    const match = listings.find((l) => l.id === ord.listing_id) || listings.find((l) => l.crop === ord.crop);
    if (match) handleProductBuyAttempt(match);
    else notify('info', 'Item stock refreshed — browse Siddha-Vyapar to reorder.');
  };

  const handleGenerateCropPlan = async () => {
    if (!soilType || !waterAccess || !Number(landArea) || !vigyanLocation.trim()) {
      notify('error', 'Please select Soil Type, Irrigation Access, and enter Land Area & Farm Location.');
      return;
    }
    setVigyanLoading(true);
    try {
      const data = await apiFetch('/api/crop-plan', {
        method: 'POST',
        body: JSON.stringify({
          soil_type: soilType,
          land_acres: parseFloat(landArea),
          water_access: waterAccess,
          climate: 'December Rabi',
          location: vigyanLocation.trim(),
          language: lang,
        }),
      });
      setVigyanOutput(data.plan || '');
    } catch (err) {
      notify('error', err.message || 'Could not generate crop plan.');
    } finally {
      setVigyanLoading(false);
    }
  };

  const isFarmerToolTab = ['vani', 'yojna', 'mandi', 'patra', 'vigyan'].includes(activeTab);

  const openFarmerFeature = (tabId, label, subTab = null) => {
    if (isFarmer || isAdmin) {
      if (tabId === 'studio') {
        setStudioSubTab(subTab || 'orders');
      }
      goToTab(tabId);
      return;
    }
    pendingFeatureRef.current = { tabId, subTab };
    openRoleAuthModal('farmer');
    notify('info', `Sign in free as Farmer to open ${label}.`);
  };

  const farmerToolTabs = [
    { id: 'vani', label: 'Ask Voice AI', shortLabel: 'Voice AI', Icon: Mic },
    { id: 'vigyan', label: 'Leaf Doctor & Weather', shortLabel: 'Crop Doctor', Icon: Camera },
    { id: 'mandi', label: 'Mandi Price & Profit', shortLabel: 'Mandi Profit', Icon: TrendingUp },
    { id: 'yojna', label: 'Govt Schemes (₹6k+)', shortLabel: 'Schemes', Icon: Award },
    { id: 'patra', label: 'Write Govt Letter', shortLabel: 'Letters', Icon: FileText },
  ];

  const serviceTiles = [
    {
      id: 'siddha',
      title: 'Buy Fresh Crops',
      sub: `${listings.length} direct lots`,
      Icon: ShoppingBag,
      tone: 'bg-[#EAF5EE] text-[#1B6B3A] border-[#CBE7D5]',
      onClick: () => goToTab('siddha'),
    },
    {
      id: 'studio',
      title: 'Sell My Harvest',
      sub: '0% mandi fees',
      Icon: Briefcase,
      tone: 'bg-[#FFF0E8] text-[#D95D24] border-[#FED7AA]',
      onClick: () => openFarmerFeature('studio', 'Farmer Studio'),
    },
    {
      id: 'vani',
      title: 'Ask Voice AI',
      sub: '14 Indian languages',
      Icon: Mic,
      tone: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]',
      onClick: () => openFarmerFeature('vani', 'Ask Voice AI'),
    },
    {
      id: 'vigyan',
      title: 'Crop Doctor & Weather',
      sub: 'Scan leaf + forecast',
      Icon: Camera,
      tone: 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]',
      onClick: () => openFarmerFeature('vigyan', 'Crop Doctor & Weather'),
    },
    {
      id: 'mandi',
      title: 'Mandi Profit',
      sub: 'Compare real rates',
      Icon: TrendingUp,
      tone: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
      onClick: () => openFarmerFeature('mandi', 'Mandi Profit'),
    },
    {
      id: 'yojna',
      title: 'Govt Schemes',
      sub: 'PM-KISAN, KCC ₹3L',
      Icon: Award,
      tone: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
      onClick: () => openFarmerFeature('yojna', 'Govt Schemes'),
    },
    {
      id: 'patra',
      title: 'Write Office Letter',
      sub: 'BDO / Bank PDF',
      Icon: FileText,
      tone: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
      onClick: () => openFarmerFeature('patra', 'Letter Writer'),
    },
    ...(isCustomer || isAdmin
      ? [
          {
            id: 'orders',
            title: `My Orders (${myOrders.length})`,
            sub: 'OTP, bills & box',
            Icon: PackageCheck,
            tone: 'bg-[#EAF5EE] text-[#1B6B3A] border-[#CBE7D5]',
            onClick: () => goToTab('orders'),
          },
        ]
      : []),
    {
      id: 'gear',
      title: 'Rent Farm Gear',
      sub: 'Tractor, sprayer, cold',
      Icon: Tractor,
      tone: 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]',
      onClick: () => openFarmerFeature('studio', 'Tractor & Gear Share', 'gear'),
    },
    {
      id: 'chaupal',
      title: 'Farmer Chaupal',
      sub: 'Community voice tips',
      Icon: MessageSquare,
      tone: 'bg-[#FAF8F5] text-[#1A1F1C] border-[#DCD7CD]',
      onClick: () => goToTab('chaupal'),
    },
    {
      id: 'help',
      title: 'Help & Complaint',
      sub: '24x7 support ticket',
      Icon: HelpCircle,
      tone: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
      onClick: () => setSupportOpen(true),
    },
  ];

  const mobileNavItems = !userSession
    ? [
        { id: 'home', label: 'Home', Icon: Home, onClick: () => goToTab('home') },
        { id: 'siddha', label: 'Shop', Icon: ShoppingBag, onClick: () => goToTab('siddha') },
        { id: 'chaupal', label: 'Chaupal', Icon: MessageSquare, onClick: () => goToTab('chaupal') },
        { id: 'help', label: 'Help', Icon: HelpCircle, onClick: () => setSupportOpen(true) },
        { id: 'signin', label: 'Sign In', Icon: UserCheck, onClick: () => openRoleAuthModal('customer', 'email', false) },
      ]
    : isFarmer
    ? [
        { id: 'home', label: 'Home', Icon: Home, onClick: () => goToTab('home') },
        { id: 'siddha', label: 'Shop', Icon: ShoppingBag, onClick: () => goToTab('siddha') },
        { id: 'studio', label: 'Studio', Icon: Briefcase, onClick: () => goToTab('studio') },
        { id: 'tools', label: 'Tools', Icon: LayoutGrid, active: activeTab === 'tools' || isFarmerToolTab, onClick: () => goToTab('tools') },
        { id: 'account', label: 'You', Icon: Settings, onClick: () => goToTab('account') },
      ]
    : isAdmin
    ? [
        { id: 'home', label: 'Home', Icon: Home, onClick: () => goToTab('home') },
        { id: 'siddha', label: 'Shop', Icon: ShoppingBag, onClick: () => goToTab('siddha') },
        { id: 'studio', label: 'Studio', Icon: Briefcase, onClick: () => goToTab('studio') },
        { id: 'tools', label: 'Tools', Icon: LayoutGrid, active: activeTab === 'tools' || isFarmerToolTab || activeTab === 'admin', onClick: () => goToTab('tools') },
        { id: 'account', label: 'Account', Icon: Settings, onClick: () => goToTab('account') },
      ]
    : [
        { id: 'home', label: 'Home', Icon: Home, onClick: () => goToTab('home') },
        { id: 'siddha', label: 'Shop', Icon: ShoppingBag, onClick: () => goToTab('siddha') },
        { id: 'orders', label: 'Orders', Icon: PackageCheck, onClick: () => goToTab('orders') },
        { id: 'chaupal', label: 'Chaupal', Icon: MessageSquare, onClick: () => goToTab('chaupal') },
        { id: 'account', label: 'Account', Icon: Settings, onClick: () => goToTab('account') },
      ];

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F7F5F0] text-[#1A1F1C] pb-24 sm:pb-6">
      {!isOnline && (
        <div className="bg-amber-500 text-white text-xs font-extrabold px-4 py-1.5 text-center flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" /> Offline Mode Active — Cached schemes, guides &amp; drafts remain available
        </div>
      )}

      {toast && (
        <div className={`fixed top-3 inset-x-3 sm:inset-x-auto sm:top-5 sm:right-5 z-[60] sm:max-w-md px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold flex items-center gap-3 ${
          toast.type === 'error'
            ? 'bg-red-50 border-red-200 text-red-800'
            : toast.type === 'success'
            ? 'bg-[#EAF5EE] border-[#CBE7D5] text-[#1B6B3A]'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}>
          <span className="flex-1">{toast.message}</span>
          <button type="button" onClick={() => setToast(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* TOP ORGANIC ANNOUNCEMENT & LIVE IMPACT TICKER */}
      <div className="bg-gradient-to-r from-[#144D2A] via-[#1B6B3A] to-[#144D2A] text-white text-[10px] sm:text-xs py-1.5 sm:py-2 px-3 sm:px-8">
        <div className="w-full max-w-[1600px] mx-auto flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 font-semibold min-w-0">
            <span className="px-2 py-0.5 rounded-full bg-[#FBBF24] text-[#1A1F1C] text-[9px] sm:text-[10px] font-extrabold uppercase shrink-0">
              {t.pureOrganic}
            </span>
            <span className="truncate">{t.topStrip}</span>
          </div>
          <div className="hidden md:flex items-center gap-4 text-[#DCFCE7] font-semibold shrink-0">
            {impactStats ? (
              <span>
                &#10003; ₹{Number(impactStats.middleman_saved_inr).toLocaleString('en-IN')} Broker Fees Saved &bull;{' '}
                {impactStats.organic_kg_delivered} kg Direct Harvest &bull;{' '}
                {impactStats.food_miles_saved_km} km Food Miles Saved
              </span>
            ) : (
              <span>&#10003; {t.zeroComm}</span>
            )}
          </div>
        </div>
      </div>

      {/* STICKY HEADER */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E8E4DC] shadow-sm">
        <div className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 min-h-[50px] sm:h-16 py-1.5 sm:py-0 flex items-center justify-between gap-1 sm:gap-3">
          <button type="button" onClick={() => goToTab('home')} className="flex items-center gap-1.5 sm:gap-2 text-left shrink-0 min-w-0">
            <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-[#1B6B3A] text-white flex items-center justify-center shadow-sm shrink-0">
              <Leaf className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            </div>
            <div>
              <div className="font-extrabold text-[13px] sm:text-lg leading-none text-[#1A1F1C] whitespace-nowrap">Krishi-Sarthi</div>
              <div className="hidden sm:block text-[11px] text-[#5B645F] mt-0.5">{t.tagline}</div>
            </div>
          </button>

          <div className="flex items-center gap-1 sm:gap-2 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label="Toggle Dark Mode"
              className={`w-7 h-7 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center transition shrink-0 ${
                darkMode ? 'bg-[#1C2B24] border-[#293E34] text-[#FBBF24]' : 'bg-[#FAF8F5] border-[#DCD7CD] text-[#5B645F]'
              }`}
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>

            <div
              title={`Language: ${activeLangObj.native} (${activeLangObj.label})`}
              className="relative w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-[#EAF5EE] hover:bg-[#CBE7D5] border border-[#CBE7D5] flex items-center justify-center shrink-0 transition"
            >
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#1B6B3A] pointer-events-none" />
              <select
                data-no-translate="true"
                aria-label="Select Regional Language"
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                {INDIAN_LANGUAGES.map((item) => (
                  <option key={item.code} value={item.code}>{item.native} ({item.label})</option>
                ))}
              </select>
            </div>

            {userSession ? (
              <>
                <button
                  type="button"
                  onClick={() => setCreditsModalOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#B45309] text-xs font-extrabold transition shrink-0"
                  title="View Krishi Cash Wallet & Rewards"
                >
                  <Sparkles className="w-3.5 h-3.5" /> ₹{Number(haritCredits).toFixed(0)} Krishi Cash
                </button>
                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(true)}
                  className="relative w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-[#EAF5EE] text-[#1B6B3A] border border-[#CBE7D5] flex items-center justify-center shrink-0"
                  aria-label="Open Basket"
                >
                  <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  {cartItems.length > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#D95D24] text-white text-[9px] font-extrabold flex items-center justify-center">
                      {cartItems.length}
                    </span>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setCreditsModalOpen(true)}
                className="hidden md:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#B45309] text-xs font-extrabold transition shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" /> Get ₹25 Krishi Cash
              </button>
            )}

            {userSession ? (
              <div ref={profileMenuRef} className="relative flex items-center gap-1.5">
                {!isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetRole = isFarmer ? 'customer' : 'farmer';
                      saveSessionSync(null);
                      openRoleAuthModal(targetRole);
                    }}
                    className="hidden sm:inline-flex px-3 py-1.5 rounded-full bg-[#FFF0E8] hover:bg-[#FFE2D1] border border-[#F5C5A8] text-[11px] font-extrabold text-[#B85422] transition shrink-0"
                  >
                    {isFarmer ? t.switchToCustomer : t.switchToFarmer} &#8644;
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((o) => !o)}
                  className="inline-flex px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#4338CA] text-[11px] sm:text-xs font-extrabold items-center gap-1 sm:gap-1.5 shrink-0 transition"
                >
                  {userSession.picture ? (
                    <img src={userSession.picture} alt="" className="w-4 h-4 rounded-full object-cover shrink-0" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="max-w-[52px] sm:max-w-none truncate">{userSession.name?.split(' ')[0]}</span>
                  <span className="hidden md:inline">({isAdmin ? 'admin' : userSession.role})</span>
                  <ChevronDown className="hidden sm:block w-3.5 h-3.5 shrink-0" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 top-12 w-60 bg-white rounded-2xl border border-[#E8E4DC] shadow-2xl p-2 z-50 space-y-1 text-xs">
                    <div className="px-3 py-2 border-b border-[#F0ECE4]">
                      <div className="font-extrabold text-[#1A1F1C] truncate">{userSession.name}</div>
                      <div className="text-[11px] text-[#5B645F] truncate">{userSession.email}</div>
                      <div className="text-[10px] font-bold text-[#1B6B3A] mt-0.5 uppercase">{isAdmin ? 'OWNER ADMIN' : userSession.role} &bull; ₹{Number(haritCredits).toFixed(0)} Krishi Cash</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setProfileMenuOpen(false); goToTab('account'); }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EAF5EE] font-bold text-[#1A1F1C] flex items-center gap-2"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#1B6B3A]" /> My Account &amp; Profile
                    </button>
                    {(isCustomer || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => { setProfileMenuOpen(false); goToTab('orders'); }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EAF5EE] font-bold text-[#1A1F1C] flex items-center gap-2"
                      >
                        <PackageCheck className="w-3.5 h-3.5 text-[#1B6B3A]" /> {t.orders} ({myOrders.length})
                      </button>
                    )}
                    {(isFarmer || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => { setProfileMenuOpen(false); goToTab('studio'); }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EAF5EE] font-bold text-[#1A1F1C] flex items-center gap-2"
                      >
                        <Briefcase className="w-3.5 h-3.5 text-[#1B6B3A]" /> Farmer Studio
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => { setProfileMenuOpen(false); goToTab('admin'); }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EAF5EE] font-bold text-[#1A1F1C] flex items-center gap-2"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#1B6B3A]" /> Admin Console
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setProfileMenuOpen(false); setSupportOpen(true); }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EAF5EE] font-bold text-[#1A1F1C] flex items-center gap-2"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-[#D95D24]" /> Help Desk &amp; Complaints
                    </button>
                    <button
                      type="button"
                      onClick={() => setDarkMode((d) => !d)}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EAF5EE] font-bold text-[#1A1F1C] flex items-center gap-2"
                    >
                      {darkMode ? <Sun className="w-3.5 h-3.5 text-[#FBBF24]" /> : <Moon className="w-3.5 h-3.5 text-[#4338CA]" />}
                      {darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                    </button>
                    {!isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          const targetRole = isFarmer ? 'customer' : 'farmer';
                          saveSessionSync(null);
                          openRoleAuthModal(targetRole);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#FFF0E8] font-bold text-[#B85422] flex items-center gap-2"
                      >
                        &#8644; {isFarmer ? t.switchToCustomer : t.switchToFarmer}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        saveSessionSync(null);
                        try { sessionStorage.removeItem('ks_tab_session'); } catch {}
                        goToTab('home');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-red-50 font-bold text-red-600 flex items-center gap-2 border-t border-[#F0ECE4] mt-1"
                    >
                      <LogOut className="w-3.5 h-3.5" /> {t.signOut}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openRoleAuthModal('customer', 'email', false)}
                  className="px-2 sm:px-4 py-1.5 sm:py-2 rounded-full border border-[#DCD7CD] bg-white hover:bg-[#FAF8F5] text-[#1A1F1C] text-[11px] sm:text-xs font-extrabold shrink-0 whitespace-nowrap"
                >
                  {t.signIn}
                </button>
                <button
                  type="button"
                  onClick={() => openRoleAuthModal('customer', 'register', false)}
                  className="px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-[#1B6B3A] hover:bg-[#14522C] text-white text-[11px] sm:text-xs font-extrabold shrink-0 whitespace-nowrap"
                >
                  <span className="sm:hidden">Join</span>
                  <span className="hidden sm:inline">Create Account</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* OPEN PC / TABLET NAVIGATION BAR (All tabs visible directly on PC; Mobile keeps 5-tab fixed bottom bar) */}
        <div className="hidden sm:block border-t border-[#F0ECE4] bg-[#FAF8F5]/90">
          <div className="w-full max-w-[1600px] mx-auto px-3 lg:px-6 xl:px-8 py-1.5 sm:py-2 flex items-center gap-1 xl:gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => goToTab('home')}
              className={`px-2 lg:px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-bold shrink-0 whitespace-nowrap transition inline-flex items-center gap-1 xl:gap-1.5 ${
                activeTab === 'home' ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#E8E4DC] text-[#1A1F1C] hover:border-[#1B6B3A]'
              }`}
            >
              <Home className="w-3.5 h-3.5 shrink-0" /> {t.home}
            </button>
            <button
              type="button"
              onClick={() => goToTab('siddha')}
              className={`px-2 lg:px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-bold shrink-0 whitespace-nowrap transition inline-flex items-center gap-1 xl:gap-1.5 ${
                activeTab === 'siddha' ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#E8E4DC] text-[#1A1F1C] hover:border-[#1B6B3A]'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" /> {isFarmer ? 'Siddha-Vyapar' : t.market}
            </button>
            {(isCustomer || isAdmin) && (
              <button
                type="button"
                onClick={() => goToTab('orders')}
                className={`px-2 lg:px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-bold shrink-0 whitespace-nowrap transition inline-flex items-center gap-1 xl:gap-1.5 ${
                  activeTab === 'orders' ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#E8E4DC] text-[#1A1F1C] hover:border-[#1B6B3A]'
                }`}
              >
                <PackageCheck className="w-3.5 h-3.5 shrink-0" /> {t.orders} ({myOrders.length})
              </button>
            )}
            {(isFarmer || isAdmin) && (
              <>
                <button
                  type="button"
                  onClick={() => openFarmerFeature('studio', 'Farmer Studio', 'orders')}
                  className={`px-2 lg:px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-bold shrink-0 whitespace-nowrap transition inline-flex items-center gap-1 xl:gap-1.5 ${
                    activeTab === 'studio' && studioSubTab !== 'gear' ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#E8E4DC] text-[#1A1F1C] hover:border-[#1B6B3A]'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5 shrink-0" />
                  <span className="xl:hidden">Studio</span>
                  <span className="hidden xl:inline">Farmer Studio</span>
                </button>
                <button
                  type="button"
                  onClick={() => openFarmerFeature('studio', 'Tractor & Gear Share', 'gear')}
                  className={`px-2 lg:px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-bold shrink-0 whitespace-nowrap transition inline-flex items-center gap-1 xl:gap-1.5 ${
                    activeTab === 'studio' && studioSubTab === 'gear' ? 'bg-[#D95D24] text-white' : 'bg-white border border-[#E8E4DC] text-[#1A1F1C] hover:border-[#D95D24]'
                  }`}
                >
                  <Tractor className="w-3.5 h-3.5 shrink-0" />
                  <span className="xl:hidden">Tractor</span>
                  <span className="hidden xl:inline">Tractor &amp; Gear</span>
                </button>
                {farmerToolTabs.map(({ id, shortLabel, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => goToTab(id)}
                    className={`px-2 lg:px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-bold shrink-0 whitespace-nowrap transition inline-flex items-center gap-1 xl:gap-1.5 ${
                      activeTab === id ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#E8E4DC] text-[#1A1F1C] hover:border-[#1B6B3A]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" /> {shortLabel}
                  </button>
                ))}
              </>
            )}
            <button
              type="button"
              onClick={() => goToTab('chaupal')}
              className={`px-2 lg:px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-bold shrink-0 whitespace-nowrap transition inline-flex items-center gap-1 xl:gap-1.5 ${
                activeTab === 'chaupal' ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#E8E4DC] text-[#1A1F1C] hover:border-[#1B6B3A]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="xl:hidden">Chaupal</span>
              <span className="hidden xl:inline">Voice Chaupal</span>
            </button>
            <button
              type="button"
              onClick={() => setSupportOpen(true)}
              className="px-2 lg:px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-bold shrink-0 whitespace-nowrap transition inline-flex items-center gap-1 xl:gap-1.5 bg-white border border-[#E8E4DC] text-[#1A1F1C] hover:border-[#1B6B3A]"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#D95D24] shrink-0" />
              <span className="xl:hidden">Help</span>
              <span className="hidden xl:inline">Help &amp; Complaints</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => goToTab('admin')}
                className={`px-2 lg:px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-bold shrink-0 whitespace-nowrap transition inline-flex items-center gap-1 xl:gap-1.5 ${
                  activeTab === 'admin' ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#E8E4DC] text-[#1A1F1C] hover:border-[#1B6B3A]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="xl:hidden">Admin</span>
                <span className="hidden xl:inline">Admin Console</span>
              </button>
            )}
            {userSession && (
              <button
                type="button"
                onClick={() => goToTab('account')}
                className={`px-2 lg:px-2.5 xl:px-3.5 py-1.5 rounded-full text-[11px] xl:text-xs font-bold shrink-0 whitespace-nowrap transition inline-flex items-center gap-1 xl:gap-1.5 ${
                  activeTab === 'account' ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#E8E4DC] text-[#1A1F1C] hover:border-[#1B6B3A]'
                }`}
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span className="xl:hidden">Account</span>
                <span className="hidden xl:inline">My Account</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ==================== ROUTE VIEWS ==================== */}
      <div key={activeTab} className="ks-page-enter">
      {activeTab === 'trace' && (
        <Suspense fallback={<PageChunkLoader />}>
          <TracePage orderId={traceOrderId} onBack={() => goToTab('siddha')} />
        </Suspense>
      )}

      {activeTab === 'home' && (
        <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-7 space-y-4 sm:space-y-6">
          <div className="relative overflow-hidden bg-[#0D2E1B] rounded-2xl sm:rounded-3xl border border-[#1B6B3A]/30 p-4 sm:p-10 lg:p-12 shadow-lg grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-8 items-center">
            <img
              src="/hero-farmer.jpg"
              alt="Indian farmer working in field at sunrise"
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(100deg, rgba(10, 36, 21, 0.92) 0%, rgba(17, 64, 37, 0.82) 55%, rgba(10, 36, 21, 0.65) 100%)',
              }}
            />
            <div className="relative z-10 lg:col-span-8 space-y-2.5 sm:space-y-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] sm:text-xs font-extrabold shadow-sm">
                <Leaf className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> {t.heroBadge}
              </span>
              <h1 className="text-xl sm:text-4xl lg:text-5xl font-extrabold text-[#FFFFFF] leading-tight drop-shadow-sm">
                {t.heroTitle}
              </h1>
              <p className="text-xs sm:text-base font-semibold text-[#E2F3E9] max-w-2xl leading-relaxed">
                {t.heroSub}
              </p>
              <div className="flex flex-col sm:flex-row flex-wrap gap-2 sm:gap-3 pt-1 sm:pt-2">
                <button
                  type="button"
                  onClick={() => goToTab('siddha')}
                  className="w-full sm:w-auto px-5 py-3 rounded-full bg-[#1ED760] hover:bg-[#3BE477] text-[#08150E] text-xs sm:text-sm font-extrabold shadow-md transition text-center"
                >
                  {t.explore}
                </button>
                <button
                  type="button"
                  onClick={() => (isAdmin ? goToTab('admin') : isFarmer ? goToTab('studio') : openRoleAuthModal('farmer'))}
                  className="w-full sm:w-auto px-5 py-3 rounded-full bg-[#FFFFFF] hover:bg-[#FAF8F5] text-[#08150E] text-xs sm:text-sm font-extrabold shadow-sm transition text-center"
                >
                  {isAdmin ? 'Open Admin Console →' : isFarmer ? 'Open Farmer Studio →' : t.farmerSign}
                </button>
              </div>
            </div>
            <div className="relative z-10 lg:col-span-4 grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className="rounded-2xl bg-white/95 backdrop-blur-md border border-white/80 p-3.5 sm:p-5 shadow-md">
                <div className="text-2xl sm:text-3xl font-extrabold text-[#1B6B3A]">0%</div>
                <div className="text-[11px] sm:text-xs font-bold text-[#5B645F] mt-0.5">{t.zeroComm}</div>
              </div>
              <div className="rounded-2xl bg-white/95 backdrop-blur-md border border-white/80 p-3.5 sm:p-5 shadow-md">
                <div className="text-2xl sm:text-3xl font-extrabold text-[#D95D24]">~25%</div>
                <div className="text-[11px] sm:text-xs font-bold text-[#5B645F] mt-0.5">{t.custSavings}</div>
              </div>
            </div>
          </div>

          {/* COMPACT QUICK SHORTCUT STRIP (FULL DETAILED CARDS LIVE IN TOOLS HUB) */}
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-3 sm:p-4 shadow-sm space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-extrabold text-[#1A1F1C] uppercase tracking-wide">
                Quick Shortcuts
              </h2>
              {(isFarmer || isAdmin) && (
                <button
                  type="button"
                  onClick={() => goToTab('tools')}
                  className="sm:hidden px-2.5 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] font-extrabold shrink-0"
                >
                  All Tools &rarr;
                </button>
              )}
            </div>
            <div className="flex sm:grid sm:grid-cols-5 lg:grid-cols-10 overflow-x-auto sm:overflow-visible gap-2 pb-0.5 no-scrollbar">
              {serviceTiles.map(({ id, title, Icon, tone, onClick }) => (
                <button
                  key={id}
                  type="button"
                  onClick={onClick}
                  className="w-[74px] shrink-0 sm:w-auto p-2 rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] hover:bg-white hover:border-[#1B6B3A] transition flex flex-col items-center justify-center text-center gap-1.5"
                >
                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${tone}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-bold text-[#1A1F1C] leading-tight line-clamp-2">
                    {title}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* KRISHI CASH REWARDS FEATURE SPOTLIGHT / AD BANNER */}
          <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#14532D] via-[#1B6B3A] to-[#B45309] text-[#FFFFFF] p-4 sm:p-7 shadow-lg border border-white/15 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-extrabold uppercase tracking-wide">
                <Sparkles className="w-3 h-3" /> Krishi Cash Rewards • Zero-Waste Wallet
              </span>
              <h2 className="text-lg sm:text-2xl font-extrabold leading-snug text-[#FFFFFF]">
                {userSession
                  ? `You have ₹${Number(haritCredits || 0).toFixed(0)} Krishi Cash ready to save up to 20% on organic orders!`
                  : 'Get ₹25 Krishi Cash Instant Welcome Bonus on Sign Up'}
              </h2>
              <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px] sm:text-xs font-bold">
                <span className="px-2.5 py-1 rounded-full bg-black/25 border border-white/15">+₹25 Welcome</span>
                <span className="px-2.5 py-1 rounded-full bg-black/25 border border-white/15">+₹5 Every Order</span>
                <span className="px-2.5 py-1 rounded-full bg-black/25 border border-white/15">+₹10 Crate Return</span>
                <span className="px-2.5 py-1 rounded-full bg-black/25 border border-white/15">Up to 20% Off</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!userSession ? (
                <button
                  type="button"
                  onClick={() => openRoleAuthModal('customer', 'register')}
                  className="px-4 py-2.5 rounded-full bg-[#1ED760] hover:bg-[#3BE477] text-[#000000] text-xs font-extrabold shadow-md transition"
                >
                  Claim ₹25 &amp; Join &rarr;
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => goToTab('siddha')}
                  className="px-4 py-2.5 rounded-full bg-[#1ED760] hover:bg-[#3BE477] text-[#000000] text-xs font-extrabold shadow-md transition"
                >
                  Shop &amp; Redeem &rarr;
                </button>
              )}
              <button
                type="button"
                onClick={() => setCreditsModalOpen(true)}
                className="px-3.5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-[#FFFFFF] text-xs font-extrabold transition"
              >
                Wallet Rules
              </button>
            </div>
          </div>
        </section>
      )}

      {activeTab === 'tools' && (isFarmer || isAdmin) && (
        <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-7 shadow-sm space-y-4">
            <div className="border-b border-[#F0ECE4] pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] font-extrabold uppercase">
                  Simple Farmer Launchpad
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#1A1F1C] mt-1">
                  All Kisan Smart Tools &amp; Services
                </h2>
                <p className="text-xs text-[#5B645F]">Tap any card below to speak with AI, scan leaf diseases, check Mandi profit, apply for schemes, or write BDO/Bank letters.</p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => goToTab('admin')}
                  className="px-4 py-2 rounded-full bg-[#1F2421] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Open Admin Console
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
              {serviceTiles.map(({ id, title, sub, Icon, tone, onClick }) => (
                <button
                  key={id}
                  type="button"
                  onClick={onClick}
                  className="p-3 sm:p-4 rounded-2xl border border-[#E8E4DC] bg-[#FAF8F5] hover:bg-white hover:border-[#1B6B3A] hover:shadow-md transition text-left flex flex-col gap-2 min-w-0"
                >
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${tone}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-[#1A1F1C] leading-snug">{title}</div>
                    <div className="text-[10px] sm:text-[11px] text-[#5B645F] mt-0.5 leading-tight">{sub}</div>
                  </div>
                </button>
              ))}
            </div>

            <div className="border-t border-[#F0ECE4] pt-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wide text-[#5B645F]">
                  Farmer Operations, Rentals &amp; Bulk Trade Tools
                </h3>
                <button
                  type="button"
                  onClick={() => setListHarvestOpen(true)}
                  className="px-3.5 py-1.5 rounded-full bg-[#D95D24] hover:bg-[#B84A19] text-white text-[11px] font-extrabold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Publish New Harvest
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
                {[
                  { id: 'gear', title: 'Tractor & Gear Share', sub: 'Book or rent equipment', Icon: Tractor, tone: 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]' },
                  { id: 'orders', title: 'Orders & Escrow OTP', sub: 'Confirm dispatch & payout', Icon: PackageCheck, tone: 'bg-[#EAF5EE] text-[#1B6B3A] border-[#CBE7D5]' },
                  { id: 'inventory', title: 'Harvest Inventory', sub: 'Edit price, restock, pause', Icon: Sprout, tone: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]' },
                  { id: 'ledger', title: 'Khata Ledger & Pooling', sub: 'KCC bank PDF & tempo share', Icon: FileText, tone: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]' },
                  { id: 'rfqs', title: 'B2B Bulk RFQs', sub: 'Quote hostels & bulk buyers', Icon: TrendingUp, tone: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]' },
                  { id: 'kyc', title: 'FPO & Organic KYC', sub: 'UPI payout & PGS badge', Icon: ShieldCheck, tone: 'bg-[#FAF8F5] text-[#1A1F1C] border-[#DCD7CD]' },
                ].map(({ id, title, sub, Icon, tone }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => openFarmerFeature('studio', title, id)}
                    className="p-3 rounded-2xl border border-[#E8E4DC] bg-white hover:border-[#1B6B3A] hover:shadow-sm transition text-left flex flex-col gap-1.5 min-w-0"
                  >
                    <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${tone}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="text-xs font-extrabold text-[#1A1F1C] leading-snug">{title}</div>
                    <div className="text-[10px] text-[#5B645F] leading-tight">{sub}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {isFarmerToolTab && (isFarmer || isAdmin) && (
        <div className="sm:hidden w-full max-w-[1600px] mx-auto px-2.5 pt-3">
          <div className="bg-white rounded-2xl border border-[#E8E4DC] p-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shadow-sm">
            <button
              type="button"
              onClick={() => goToTab('tools')}
              className="px-3 py-1.5 rounded-full bg-[#FAF8F5] border border-[#DCD7CD] text-[#1A1F1C] text-[11px] font-extrabold shrink-0 inline-flex items-center gap-1"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#1B6B3A]" /> All Tools
            </button>
            {farmerToolTabs.map(({ id, shortLabel, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => goToTab(id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 inline-flex items-center gap-1 transition ${
                  activeTab === id ? 'bg-[#1B6B3A] text-white' : 'bg-[#FAF8F5] text-[#4A524D] hover:bg-[#EAF5EE]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {shortLabel}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'siddha' && (
        <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-3 sm:pt-6 space-y-2.5 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
            <div>
              <h2 className="text-lg sm:text-2xl lg:text-3xl font-extrabold text-[#1A1F1C]">{isFarmer ? t.marketF : t.market}</h2>
              <p className="hidden sm:block text-xs sm:text-sm text-[#5B645F]">{t.heroSub}</p>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar max-w-full pb-0.5">
              {[
                { id: 'all', lbl: t.filterAll },
                { id: 'organic', lbl: t.filterOrganic },
                { id: 'general', lbl: t.filterGeneral },
              ].map((ft) => (
                <button
                  key={ft.id}
                  type="button"
                  onClick={() => setFilterType(ft.id)}
                  className={`px-3 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-bold shrink-0 ${filterType === ft.id ? 'bg-[#1B6B3A] text-white' : 'bg-white border border-[#E8E4DC] text-[#4A524D]'}`}
                >
                  {ft.lbl}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowMap((m) => !m)}
                className={`px-3 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 shrink-0 ${showMap ? 'bg-[#4338CA] text-white' : 'bg-white border border-[#DCD7CD]'}`}
              >
                <MapIcon className="w-3.5 h-3.5" /> {showMap ? 'Hide Map' : 'Map'}
              </button>
              {(isFarmer || isAdmin) && (
                <button type="button" onClick={() => setListHarvestOpen(true)} className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-[#D95D24] hover:bg-[#B84A19] text-white text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1 shrink-0">
                  <Plus className="w-3.5 h-3.5" /> {t.listHarvest}
                </button>
              )}
            </div>
          </div>

          {/* SEARCH, CATEGORY PILLS & SORT FOR FAST EXPLORATION */}
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-2.5 sm:p-4 shadow-sm space-y-2">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[#1B6B3A] absolute left-3 sm:left-4 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search products, crops or cities..."
                className={`w-full pl-9 sm:pl-11 ${searchTerm ? 'pr-20' : 'pr-3 sm:pr-4'} py-2 sm:py-3 rounded-xl sm:rounded-2xl bg-[#FAF8F5] border border-[#DCD7CD] focus:border-[#1B6B3A] focus:outline-none text-[13px] sm:text-sm font-semibold text-[#1A1F1C]`}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 sm:right-3 px-2.5 py-1 rounded-full bg-[#EFECE4] hover:bg-[#DCD7CD] text-[11px] sm:text-xs font-extrabold text-[#1A1F1C] inline-flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> Clear
                </button>
              )}
            </div>

            {/* Category Jump Bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5 pr-2 text-[11px]">
              {PRODUCT_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full font-extrabold shrink-0 transition ${
                    categoryFilter === cat.id
                      ? 'bg-[#1F2421] text-white'
                      : 'bg-[#EAF5EE] text-[#1B6B3A] hover:bg-[#CBE7D5]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Popular Tags + Sort & Result Count */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pr-2">
                <span className="font-bold text-[#6B726E] shrink-0">Quick:</span>
                {['Tomato', 'Potato', 'Onion', 'Rice', 'Wheat', 'Honey', 'Mango', 'Turmeric', 'Mustard', 'Garlic'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSearchTerm(searchTerm === tag ? '' : tag)}
                    className={`px-2.5 py-0.5 sm:py-1 rounded-full font-bold shrink-0 transition ${
                      searchTerm.toLowerCase() === tag.toLowerCase()
                        ? 'bg-[#1B6B3A] text-white'
                        : 'bg-[#FAF8F5] border border-[#E8E4DC] text-[#4A524D] hover:border-[#1B6B3A]'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 sm:gap-2 shrink-0">
                <select
                  aria-label="Sort products"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#DCD7CD] text-[11px] font-bold text-[#1A1F1C]"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="sellers_desc">Most Farmers</option>
                </select>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-[#1B6B3A] whitespace-nowrap">
                    {groupedProducts.length} items <span className="hidden sm:inline">({visibleListings.length} lots)</span>
                  </span>
                  {displayLimit < groupedProducts.length && (
                    <button
                      type="button"
                      onClick={() => setDisplayLimit(groupedProducts.length)}
                      className="px-2.5 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] font-extrabold hover:bg-[#CBE7D5] whitespace-nowrap"
                    >
                      Show All
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-3">
            <div className="rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] px-3 py-2 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
              <div className="font-bold text-[#92400E] inline-flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                <span className="truncate">
                  {userSession
                    ? `Krishi Cash: ₹${Number(haritCredits || 0).toFixed(0)} (Up to 20% off + ₹15 crate bonus)`
                    : 'Create account for ₹25 Welcome Krishi Cash'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCreditsModalOpen(true)}
                className="px-2.5 py-1 rounded-full bg-[#B45309] text-white font-extrabold text-[10px] sm:text-[11px] hover:opacity-90 shrink-0"
              >
                Wallet
              </button>
            </div>

            {flashDeals.length > 0 && (
              <div className="bg-gradient-to-r from-[#FFF7ED] to-[#EAF5EE] rounded-2xl border border-[#FED7AA] px-3 py-2 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
                <div className="font-extrabold text-[#9A3412] truncate min-w-0">
                  Flash Deals (15% Off):{' '}
                  <span className="text-[#1B6B3A]">{flashDeals.slice(0, 2).map((d) => getLocalizedCrop(d.crop, lang)).join(' • ')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleProductBuyAttempt(flashDeals[0])}
                  className="px-2.5 py-1 rounded-full bg-[#D95D24] text-white text-[10px] sm:text-[11px] font-bold shrink-0"
                >
                  Grab &rarr;
                </button>
              </div>
            )}
          </div>

          {showMap && (
            <Suspense fallback={<PageChunkLoader />}>
              <FarmMap listings={visibleListings.slice(0, 120)} activeAddress={activeAddress} onSelectListing={setDetailItem} />
            </Suspense>
          )}

          {/* COMPACT DELIVERY LOCATION & REGION TOGGLE BAR */}
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-2 sm:px-4 sm:py-2.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-2">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] sm:text-xs font-extrabold shrink-0">
                <MapPin className="w-3 h-3 text-[#D95D24] shrink-0" />
                <span className="sm:hidden">Deliver:</span>
                <span className="hidden sm:inline">{t.deliveringTo}</span>
              </span>
              {savedAddresses.length > 0 && (
                <div className="flex items-center gap-1 flex-1 min-w-[120px] sm:flex-none">
                  <select
                    aria-label="Select Delivery Address"
                    value={activeAddressId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setActiveAddressId(val);
                      setOnlyNearbyFilter(Boolean(val));
                    }}
                    className="w-full sm:w-56 px-2.5 py-1 sm:py-1.5 rounded-full bg-[#FAF8F5] border border-[#DCD7CD] text-[11px] sm:text-xs font-extrabold text-[#1A1F1C] truncate"
                  >
                    <option value="">All India</option>
                    {savedAddresses.map((addr) => (
                      <option key={addr.id} value={addr.id}>{addr.label} {addr.recipientName ? `(${addr.recipientName})` : ''}</option>
                    ))}
                  </select>
                  {activeAddress && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = savedAddresses.filter((a) => a.id !== activeAddress.id);
                        setSavedAddresses(next);
                        setActiveAddressId('');
                        setOnlyNearbyFilter(false);
                        notify('info', 'Location cleared.');
                      }}
                      title="Remove selected location"
                      aria-label="Remove selected location"
                      className="w-7 h-7 rounded-full bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 flex items-center justify-center shrink-0 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={handleUseCurrentGps}
                disabled={gpsLoading}
                className="px-2.5 py-1 sm:py-1.5 rounded-full bg-[#EEF2FF] hover:bg-[#E0E7FF] text-[#4338CA] text-[11px] sm:text-xs font-extrabold shrink-0 whitespace-nowrap transition"
              >
                {gpsLoading ? '...' : <><span className="sm:hidden">GPS</span><span className="hidden sm:inline">{t.useGps}</span></>}
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewAddrForm({ label: '', recipientName: '', recipientPhone: '', city: '', district: '', state: '', fullAddress: '' });
                  setAddAddressModalOpen(true);
                }}
                className="px-2.5 py-1 sm:py-1.5 rounded-full bg-[#1B6B3A] hover:bg-[#14522C] text-white text-[11px] sm:text-xs font-extrabold shrink-0 whitespace-nowrap transition"
              >
                <span className="sm:hidden">+ Add</span>
                <span className="hidden sm:inline">{t.addAddressBtn}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 lg:flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!activeAddress) {
                    notify('info', 'Please add your delivery address or tap Use GPS first.');
                    setNewAddrForm({ label: '', recipientName: '', recipientPhone: '', city: '', district: '', state: '', fullAddress: '' });
                    setAddAddressModalOpen(true);
                    return;
                  }
                  setOnlyNearbyFilter(true);
                }}
                className={`px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold whitespace-nowrap transition ${onlyNearbyFilter ? 'bg-[#1B6B3A] text-white' : 'bg-[#FAF8F5] border border-[#DCD7CD] text-[#5B645F]'}`}
              >
                {activeAddress ? (
                  <>
                    <span className="sm:hidden">Nearby &lt;50km ({nearbyCount})</span>
                    <span className="hidden sm:inline">{t.nearbyOnly} &lt;50km ({nearbyCount})</span>
                  </>
                ) : (
                  'Nearby (<50 km)'
                )}
              </button>
              <button
                type="button"
                onClick={() => setOnlyNearbyFilter(false)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold whitespace-nowrap transition ${!onlyNearbyFilter ? 'bg-[#D95D24] text-white' : 'bg-[#FAF8F5] border border-[#DCD7CD] text-[#5B645F]'}`}
              >
                <span className="sm:hidden">All India ({listings.length})</span>
                <span className="hidden sm:inline">{t.browseAllIndia} ({listings.length})</span>
              </button>
            </div>
          </div>

          {listingsLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-4 lg:gap-5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] h-64 sm:h-72 animate-pulse p-3 sm:p-4 space-y-2.5">
                  <div className="h-28 sm:h-36 rounded-xl bg-[#EFECE4]" />
                  <div className="h-3.5 rounded bg-[#EFECE4] w-2/3" />
                  <div className="h-3.5 rounded bg-[#EFECE4] w-1/3" />
                </div>
              ))}
            </div>
          ) : visibleListings.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#E8E4DC] p-8 text-center space-y-3">
              <div className="text-base font-extrabold text-[#1A1F1C]">No matching products found {activeAddress?.city ? `in ${activeAddress.city}` : ''}</div>
              <p className="text-xs text-[#5B645F]">Try switching category or clearing filters to explore all {listings.length} products.</p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {(searchTerm || categoryFilter !== 'all') && (
                  <button type="button" onClick={() => { setSearchTerm(''); setCategoryFilter('all'); }} className="px-4 py-2 rounded-full bg-[#1B6B3A] text-white text-xs font-bold">
                    Reset Search &amp; Category
                  </button>
                )}
                {onlyNearbyFilter && (
                  <button type="button" onClick={() => setOnlyNearbyFilter(false)} className="px-4 py-2 rounded-full bg-[#D95D24] text-white text-xs font-bold">
                    {t.browseAllIndia} ({listings.length})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-4 lg:gap-5">
                {groupedProducts.slice(0, displayLimit).map((grp) => (
                  <ProductCard
                    key={grp.key}
                    item={grp.primaryItem}
                    displayCrop={getLocalizedCrop(grp.title, lang)}
                    locStatus={deliverabilityMap.get(grp.primaryItem.id) || { ok: true, reason: '' }}
                    t={t}
                    groupInfo={{
                      sellerCount: grp.sellers.length,
                      totalQtyKg: grp.totalQtyKg,
                      minPrice: grp.minPrice,
                      maxPrice: grp.maxPrice,
                    }}
                    isWishlisted={wishlistIdSet.has(grp.primaryItem.id)}
                    onToggleWishlist={handleToggleWishlist}
                    onAddToCart={handleAddToCart}
                    onSelectDetail={setDetailItem}
                    onBuyAttempt={handleProductBuyAttempt}
                  />
                ))}
              </div>
              {displayLimit < groupedProducts.length && (
                <div ref={scrollSentinelRef} className="py-6 text-center text-xs font-bold text-[#5B645F]">
                  Loading more products as you scroll...
                </div>
              )}
            </>
          )}
        </section>
      )}

      <Suspense fallback={<PageChunkLoader />}>
      {activeTab === 'orders' && userSession && (
        <OrdersPage
          myOrders={myOrders}
          setMyOrders={setMyOrders}
          wishlistItems={wishlistItems}
          subscriptions={subscriptions}
          setSubscriptions={setSubscriptions}
          rfqs={rfqs}
          setRfqs={setRfqs}
          lang={lang}
          t={t}
          onBrowse={() => goToTab('siddha')}
          onReorder={handleReorder}
          onOpenTrace={openTracePage}
          onToggleWishlist={handleToggleWishlist}
          onBuyFromWishlist={handleProductBuyAttempt}
          onNotify={notify}
          onReloadListings={reloadListings}
        />
      )}

      {activeTab === 'studio' && (isFarmer || isAdmin) && (
        <FarmerStudioPage
          initialSubTab={studioSubTab}
          onSubTabChange={setStudioSubTab}
          refreshKey={studioRefreshKey}
          onOpenListHarvest={() => setListHarvestOpen(true)}
          onNotify={notify}
          onReloadListings={reloadListings}
        />
      )}

      {activeTab === 'vani' && (isFarmer || isAdmin) && (
        <VaniMandiPage
          lang={lang}
          activeLangObj={activeLangObj}
          t={t}
          voiceKioskMode={voiceKioskMode}
          setVoiceKioskMode={setVoiceKioskMode}
          weatherSummary={activeAddress?.city}
          vaniQuery={vaniQuery}
          setVaniQuery={setVaniQuery}
          vaniAnswer={vaniAnswer}
          setVaniAnswer={setVaniAnswer}
          onNotify={notify}
        />
      )}

      {activeTab === 'yojna' && (isFarmer || isAdmin) && (
        <YojnaMitraPage
          activeLangObj={activeLangObj}
          t={t}
          schemes={schemes}
          yojnaAadhaar={yojnaAadhaar}
          setYojnaAadhaar={setYojnaAadhaar}
          yojnaLandAcres={yojnaLandAcres}
          setYojnaLandAcres={setYojnaLandAcres}
          yojnaResult={yojnaResult}
          setYojnaResult={setYojnaResult}
          onGenerateLetter={(sc) => {
            setPatraRecipient(sc.authority || '');
            setPatraSubject(`Application for ${sc.name}`);
            setPatraDraft('');
            goToTab('patra');
          }}
        />
      )}

      {activeTab === 'mandi' && (isFarmer || isAdmin) && (
        <MandiSarathiPage
          activeLangObj={activeLangObj}
          t={t}
          lang={lang}
          calcCrop={calcCrop}
          setCalcCrop={setCalcCrop}
          calcQty={calcQty}
          setCalcQty={setCalcQty}
          mandiComparison={mandiComparison}
        />
      )}

      {activeTab === 'patra' && (isFarmer || isAdmin) && (
        <PatraLekhakPage
          activeLangObj={activeLangObj}
          t={t}
          patraApplicantName={patraApplicantName}
          setPatraApplicantName={setPatraApplicantName}
          patraGuardianName={patraGuardianName}
          setPatraGuardianName={setPatraGuardianName}
          patraVillageAddress={patraVillageAddress}
          setPatraVillageAddress={setPatraVillageAddress}
          patraDistrict={patraDistrict}
          setPatraDistrict={setPatraDistrict}
          patraRecipient={patraRecipient}
          setPatraRecipient={setPatraRecipient}
          patraMobile={patraMobile}
          setPatraMobile={setPatraMobile}
          patraSubject={patraSubject}
          setPatraSubject={setPatraSubject}
          renderedPatraDraft={renderedPatraDraft}
          setPatraDraft={setPatraDraft}
          onNotify={notify}
        />
      )}

      {activeTab === 'vigyan' && (isFarmer || isAdmin) && (
        <KrishiVigyanPage
          activeLangObj={activeLangObj}
          t={t}
          lang={lang}
          soilType={soilType}
          setSoilType={setSoilType}
          waterAccess={waterAccess}
          setWaterAccess={setWaterAccess}
          landArea={landArea}
          setLandArea={setLandArea}
          vigyanLocation={vigyanLocation}
          setVigyanLocation={setVigyanLocation}
          vigyanOutput={vigyanOutput}
          vigyanLoading={vigyanLoading}
          onGenerateCropPlan={handleGenerateCropPlan}
          activeLocation={activeAddress?.city || ''}
          onNotify={notify}
          userSession={userSession}
        />
      )}

      {activeTab === 'chaupal' && (
        <ChaupalPage lang={lang} userSession={userSession} onOpenAuth={openRoleAuthModal} onNotify={notify} />
      )}

      {activeTab === 'admin' && isAdmin && (
        <AdminConsolePage
          onNotify={notify}
          onReloadListings={reloadListings}
          onUnauthorized={() => {
            saveSessionSync(null);
            goToTab('home');
          }}
        />
      )}

      {activeTab === 'account' && userSession && (
        <AccountPage
          userSession={userSession}
          onUpdateSession={saveSessionSync}
          myOrders={myOrders}
          wishlistItems={wishlistItems}
          subscriptions={subscriptions}
          haritCredits={haritCredits}
          savedAddresses={savedAddresses}
          activeAddressId={activeAddressId}
          setActiveAddressId={setActiveAddressId}
          setSavedAddresses={setSavedAddresses}
          onOpenAddAddress={() => {
            setNewAddrForm({ label: '', recipientName: '', recipientPhone: '', pincode: '', city: '', district: '', state: '', fullAddress: '' });
            setAddAddressModalOpen(true);
          }}
          darkMode={darkMode}
          setDarkMode={setDarkMode}
          lang={lang}
          setLang={setLang}
          onSwitchRole={isAdmin ? null : () => {
            const targetRole = isFarmer ? 'customer' : 'farmer';
            saveSessionSync(null);
            openRoleAuthModal(targetRole);
          }}
          onGoTab={goToTab}
          onSignOut={() => {
            saveSessionSync(null);
            try { sessionStorage.removeItem('ks_tab_session'); } catch {}
            goToTab('home');
          }}
          onNotify={notify}
        />
      )}
      </Suspense>

      <TabRichShowcase
        activeTab={activeTab}
        lang={lang}
        apiUrl={API_URL}
        t={t}
        onSelectScheme={(schemeTitle) => {
          setPatraSubject(`${schemeTitle} — Application & Verification`);
          goToTab('patra');
        }}
        onSelectPatra={(subj, office) => {
          setPatraSubject(subj);
          setPatraRecipient(office);
          setPatraDraft(
            buildRegionalLetter({
              lang,
              recipient: office,
              district: patraDistrict,
              subject: subj,
              applicant: patraApplicantName,
              guardian: patraGuardianName,
              village: patraVillageAddress,
              mobile: patraMobile,
            })
          );
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onAskVani={(question) => {
          setVaniQuery(question);
          goToTab('vani');
        }}
      />

      <GlobalSupportAndFloatingAssistant
        apiUrl={API_URL}
        userSession={userSession}
        lang={lang}
        t={t}
        supportOpen={supportOpen}
        setSupportOpen={setSupportOpen}
      />

      {/* BRANDED MULTI-COLUMN FOOTER + INTEGRATED 24x7 HELP DESK */}
      </div>
      <footer className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-6 pb-4 sm:py-8">
        <div className="rounded-3xl bg-gradient-to-br from-[#0F3D22] via-[#1B6B3A] to-[#0D2E1B] text-white p-5 sm:p-8 lg:p-10 shadow-xl border border-white/10 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8">
            {/* Brand & Help CTA */}
            <div className="md:col-span-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <Leaf className="w-5 h-5 text-[#FBBF24]" />
                </div>
                <div>
                  <div className="text-lg font-extrabold leading-none text-white">Krishi-Sarthi</div>
                  <div className="text-[11px] text-[#DCFCE7] font-semibold mt-0.5">Direct Organic Rural Network</div>
                </div>
              </div>
              <p className="text-xs text-white/80 leading-relaxed max-w-sm">
                Connecting Indian organic farmers directly with kitchens at fair farm-gate rates with 0% mandi commission &amp; instant PDF tax invoices.
              </p>
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="px-4 py-2 rounded-full bg-[#FBBF24] hover:bg-[#F59E0B] text-[#1A1F1C] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition shadow-sm"
              >
                <HelpCircle className="w-3.5 h-3.5 shrink-0" /> Raise Complaint / Help Desk <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>

            {/* Platform & Farmer Tools Navigation Grid (2 clean columns on Phone & PC) */}
            <div className="md:col-span-4 grid grid-cols-2 gap-4 text-xs">
              <div className="space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#FBBF24]">Explore</div>
                <ul className="space-y-1.5 text-white/85 font-semibold">
                  <li><button type="button" onClick={() => goToTab('home')} className="hover:text-white hover:underline text-left">Home</button></li>
                  <li><button type="button" onClick={() => goToTab('siddha')} className="hover:text-white hover:underline text-left">Siddha-Vyapar</button></li>
                  <li><button type="button" onClick={() => goToTab('chaupal')} className="hover:text-white hover:underline text-left">Voice Chaupal</button></li>
                  <li><button type="button" onClick={() => setCreditsModalOpen(true)} className="hover:text-white hover:underline text-left">Krishi Cash Wallet</button></li>
                  <li>
                    <button
                      type="button"
                      onClick={() => (userSession ? goToTab(isCustomer ? 'orders' : 'account') : openRoleAuthModal('customer'))}
                      className="hover:text-white hover:underline text-left"
                    >
                      {userSession ? (isCustomer ? 'My Orders' : 'My Account') : 'Sign In / Join'}
                    </button>
                  </li>
                </ul>
              </div>
              <div className="space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#FBBF24]">Kisan Tools</div>
                <ul className="space-y-1.5 text-white/85 font-semibold">
                  <li><button type="button" onClick={() => openFarmerFeature('studio', 'Farmer Studio')} className="hover:text-white hover:underline text-left">Farmer Studio</button></li>
                  <li><button type="button" onClick={() => openFarmerFeature('vani', 'Voice AI')} className="hover:text-white hover:underline text-left">Ask Voice AI</button></li>
                  <li><button type="button" onClick={() => openFarmerFeature('vigyan', 'Crop Doctor & Weather')} className="hover:text-white hover:underline text-left">Crop Doctor</button></li>
                  <li><button type="button" onClick={() => openFarmerFeature('mandi', 'Mandi Profit')} className="hover:text-white hover:underline text-left">Mandi Profit</button></li>
                  <li><button type="button" onClick={() => openFarmerFeature('yojna', 'Govt Schemes')} className="hover:text-white hover:underline text-left">Govt Schemes</button></li>
                  <li><button type="button" onClick={() => openFarmerFeature('patra', 'Office Letters')} className="hover:text-white hover:underline text-left">Letter Writer</button></li>
                </ul>
              </div>
            </div>

            {/* Contact & Connect Column */}
            <div className="md:col-span-4 space-y-2.5 text-xs">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#FBBF24]">Contact &amp; Helpline</div>
              <div className="space-y-2 text-white/90 font-semibold">
                <a href="tel:+916203295300" className="flex items-center gap-2 hover:text-[#FBBF24] transition">
                  <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0"><PhoneCall className="w-3.5 h-3.5" /></span>
                  <span>+91 6203295300 (24&times;7 Support)</span>
                </a>
                <a href="mailto:krishisarthii@gmail.com" className="flex items-center gap-2 hover:text-[#FBBF24] transition break-all">
                  <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0"><Mail className="w-3.5 h-3.5" /></span>
                  <span>krishisarthii@gmail.com</span>
                </a>
                <div className="flex items-start gap-2 text-white/80">
                  <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center shrink-0 mt-0.5"><MapPin className="w-3.5 h-3.5" /></span>
                  <span>Pan-India Direct Farm Network &bull; 14 Languages &bull; Pure Organic</span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Action Icon Strip + Bottom Copyright */}
          <div className="pt-4 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <a href="tel:+916203295300" aria-label="Call Helpline" className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"><PhoneCall className="w-3.5 h-3.5" /></a>
              <a href="mailto:krishisarthii@gmail.com" aria-label="Email Support" className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"><Mail className="w-3.5 h-3.5" /></a>
              <button type="button" onClick={() => openFarmerFeature('vani', 'Voice AI')} aria-label="Voice AI" className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"><Mic className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => goToTab('chaupal')} aria-label="Voice Chaupal" className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"><MessageSquare className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => setSupportOpen(true)} aria-label="Support Ticket" className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"><HelpCircle className="w-3.5 h-3.5" /></button>
              {installPromptEvent && (
                <button
                  type="button"
                  onClick={async () => {
                    installPromptEvent.prompt();
                    await installPromptEvent.userChoice.catch(() => {});
                    setInstallPromptEvent(null);
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#1ED760] hover:bg-[#3BE477] text-[#08150E] text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                >
                  <Download className="w-3.5 h-3.5" /> Install App
                </button>
              )}
            </div>
            <div className="text-[11px] text-white/80 font-semibold text-center sm:text-right pr-10 sm:pr-0">
              &copy; 2026 Krishi-Sarthi Organic &bull; All Rights Reserved
            </div>
          </div>
        </div>
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthLoading(false);
          setAdminPortalMode(false);
        }}
        t={t}
        lang={lang}
        setLang={setLang}
        selectedRole={selectedRole}
        setSelectedRole={setSelectedRole}
        authRolePicked={authRolePicked}
        setAuthRolePicked={setAuthRolePicked}
        adminPortalMode={adminPortalMode}
        authMethod={authMethod}
        setAuthMethod={setAuthMethod}
        authName={authName}
        setAuthName={setAuthName}
        authEmail={authEmail}
        setAuthEmail={setAuthEmail}
        authPhone={authPhone}
        setAuthPhone={setAuthPhone}
        authPassword={authPassword}
        setAuthPassword={setAuthPassword}
        showPwd={showPwd}
        setShowPwd={setShowPwd}
        otpSent={otpSent}
        setOtpSent={setOtpSent}
        otpIsNewUser={otpIsNewUser}
        isFirstTimeNotice={isFirstTimeNotice}
        setIsFirstTimeNotice={setIsFirstTimeNotice}
        otpCode={otpCode}
        setOtpCode={setOtpCode}
        devOtpHint={devOtpHint}
        authLoading={authLoading}
        authError={authError}
        setAuthError={setAuthError}
        referralCode={referralCode}
        setReferralCode={setReferralCode}
        onContinueEmail={handleContinueEmail}
        onGoogleLogin={triggerDirectGoogleLogin}
        onFacebookLogin={triggerDirectFacebookLogin}
        onSendOtp={handleSendOtp}
        onVerifyOtp={handleVerifyOtp}
        onPasswordSignIn={handlePasswordSignIn}
        onRegister={handleRegisterAccount}
      />

      <CartDrawer
        open={cartDrawerOpen}
        onClose={() => setCartDrawerOpen(false)}
        items={cartItems}
        subtotal={cartSubtotal}
        haritCredits={haritCredits}
        lang={lang}
        onUpdateQty={handleUpdateCartQty}
        onRemove={(id) => handleUpdateCartQty(id, 0)}
        onCheckoutCart={startCartCheckout}
        onSubscribeBox={handleSubscribeBox}
      />

      {/* ADD DELIVERY ADDRESS MODAL */}
      {addAddressModalOpen && (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newAddrForm.city.trim() || !newAddrForm.fullAddress.trim()) return;
              const newId = `addr-${Date.now()}`;
              const created = {
                id: newId,
                label: newAddrForm.label.trim() || `${newAddrForm.recipientName.trim() || 'Address'} — ${newAddrForm.city.trim()}`,
                recipientName: newAddrForm.recipientName.trim(),
                recipientPhone: newAddrForm.recipientPhone.trim(),
                pincode: (newAddrForm.pincode || '').trim(),
                city: newAddrForm.city.trim(),
                district: newAddrForm.district.trim(),
                state: newAddrForm.state.trim(),
                fullAddress: newAddrForm.fullAddress.trim(),
              };
              setSavedAddresses((prev) => [created, ...prev]);
              setActiveAddressId(newId);
              setOnlyNearbyFilter(true);
              setAddAddressModalOpen(false);
              setPinLocalities([]);
              setPinStatusMsg('');
              notify('success', `Showing fresh harvests near ${created.city}!`);
            }}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-2xl border border-[#E8E4DC] space-y-2.5 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#F0ECE4] pb-2">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#1A1F1C]">Add Delivery Address</h3>
                <p className="text-[10px] sm:text-[11px] text-[#5B645F]">Enter 6-digit PIN Code to auto-fill City, District &amp; State</p>
              </div>
              <button type="button" onClick={() => setAddAddressModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-1.5">
              <div className="flex items-center gap-2">
                <input
                  value={newAddrForm.pincode || ''}
                  onChange={(e) => handlePinInputChange(e.target.value)}
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="PIN Code (e.g. 852128)"
                  className="w-40 sm:w-44 px-3 py-2 rounded-xl border border-[#1B6B3A] bg-white text-xs sm:text-sm font-bold tracking-wider"
                />
                <span className="text-[11px] font-semibold text-[#1B6B3A] truncate">
                  {pinLookupLoading ? 'Looking up PIN...' : pinStatusMsg || 'Auto-fills location'}
                </span>
              </div>
              {pinLocalities.length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-0.5">
                  <span className="text-[10px] font-bold text-[#5B645F] shrink-0">Area:</span>
                  {pinLocalities.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() =>
                        setNewAddrForm((prev) => ({
                          ...prev,
                          city: loc,
                          fullAddress: prev.fullAddress ? prev.fullAddress : loc,
                        }))
                      }
                      className="px-2 py-0.5 rounded-full bg-white border border-[#CBE7D5] hover:bg-[#EAF5EE] text-[10px] font-bold text-[#1B6B3A] shrink-0"
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <input value={newAddrForm.label} onChange={(e) => setNewAddrForm({ ...newAddrForm, label: e.target.value })} placeholder="Label (e.g. Home / Office)" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <input value={newAddrForm.recipientName} onChange={(e) => setNewAddrForm({ ...newAddrForm, recipientName: e.target.value })} placeholder="Recipient Name" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
              <input value={newAddrForm.recipientPhone} onChange={(e) => setNewAddrForm({ ...newAddrForm, recipientPhone: e.target.value })} placeholder="Mobile Number" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
            </div>
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              <input required value={newAddrForm.city} onChange={(e) => setNewAddrForm({ ...newAddrForm, city: e.target.value })} placeholder="City *" className="w-full px-2.5 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
              <input value={newAddrForm.district} onChange={(e) => setNewAddrForm({ ...newAddrForm, district: e.target.value })} placeholder="District" className="w-full px-2.5 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
              <input value={newAddrForm.state} onChange={(e) => setNewAddrForm({ ...newAddrForm, state: e.target.value })} placeholder="State" className="w-full px-2.5 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
            </div>
            <input required value={newAddrForm.fullAddress} onChange={(e) => setNewAddrForm({ ...newAddrForm, fullAddress: e.target.value })} placeholder="Full House / Street Address *" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
            <button type="submit" className="w-full py-3 rounded-full bg-[#1B6B3A] text-white font-extrabold text-xs sm:text-sm">Save Delivery Location</button>
          </form>
        </div>
      )}

      {/* PRODUCT DETAIL MODAL WITH REVIEWS & BIO-INPUTS */}
      {detailItem && (
        <div
          onClick={() => setDetailItem(null)}
          className="fixed inset-0 bg-black/55 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl border border-[#E8E4DC] max-h-[92vh] overflow-y-auto"
          >
            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-6 relative h-44 sm:h-60 md:h-full md:min-h-[260px] bg-[#EFECE4]">
                <img
                  src={getCropImage(detailItem)}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = makeCropSvgFallback(getLocalizedCrop(detailItem.crop, lang));
                  }}
                  alt={getLocalizedCrop(detailItem.crop, lang)}
                  className="w-full h-full object-cover"
                />
                <span className={`absolute top-4 left-4 px-3 py-1 rounded-full text-white text-xs font-extrabold ${detailItem.organic ? 'bg-[#1B6B3A]' : 'bg-[#1F2421]'}`}>
                  {detailItem.organic ? '100% Certified Organic' : 'Farm Direct Harvest'}
                </span>
              </div>
              <div className="md:col-span-6 p-6 sm:p-7 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D95D24]">Farm-to-Home Direct Produce</span>
                      <h3 className="text-2xl font-extrabold text-[#1A1F1C] mt-0.5">
                        {getLocalizedCrop(detailGroup?.title || detailItem.crop, lang)}
                      </h3>
                    </div>
                    <button type="button" onClick={() => setDetailItem(null)} className="p-2 rounded-full hover:bg-[#FAF8F5] text-[#5B645F]"><X className="w-5 h-5" /></button>
                  </div>
                  <div className="flex items-baseline gap-3">
                    <span className="text-3xl font-extrabold text-[#1B6B3A]">&#8377;{detailItem.price_per_kg}<span className="text-sm font-normal text-[#6B726E]">{t.perKg}</span></span>
                    <span className="text-xs text-[#8A928D] line-through">&#8377;{Math.round(Number(detailItem.price_per_kg || 0) * 1.25)}{t.perKg}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[11px] font-extrabold inline-flex items-center gap-0.5">
                      <Star className="w-3 h-3 fill-current" /> {Number(detailItem.rating_avg || 4.8).toFixed(1)} ({detailItem.rating_count || 12})
                    </span>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#ECE7DD] space-y-2 text-xs">
                    <div className="flex justify-between gap-2"><span className="text-[#6B726E]">Farmer &amp; Origin:</span><b className="text-right">{detailItem.farmer}</b></div>
                    <div className="flex justify-between gap-2"><span className="text-[#6B726E]">Farm Location:</span><b className="text-[#B85422] text-right">{detailItem.location}</b></div>
                    <div className="flex justify-between gap-2"><span className="text-[#6B726E]">Harvested:</span><b className="text-right">{detailItem.harvested_at || 'Harvested Today • 5:30 AM'}</b></div>
                    <div className="flex justify-between gap-2"><span className="text-[#6B726E]">Bio-Inputs:</span><b className="text-[#1B6B3A] text-right">{detailItem.bio_inputs || 'Vermicompost + Jeevamrit + Neem Cake'}</b></div>
                    <div className="flex justify-between gap-2"><span className="text-[#6B726E]">Available Stock:</span><b className={Number(detailItem.quantity_kg) <= 0 ? 'text-red-600' : 'text-[#1B6B3A]'}>{detailItem.quantity_kg} kg</b></div>
                    <div className="flex justify-between gap-2"><span className="text-[#6B726E]">50 km Delivery:</span><b className={(deliverabilityMap.get(detailItem.id)?.ok ?? true) ? 'text-[#1B6B3A]' : 'text-[#B85422]'}>{deliverabilityMap.get(detailItem.id)?.reason || `~${detailItem.distance_km || 8} km • Instant Local Delivery`}</b></div>
                    <div className="flex justify-between gap-2"><span className="text-[#6B726E]">You Save vs Retail:</span><b className="text-[#1B6B3A]">&#8377;{Math.max(1, Math.round(Number(detailItem.price_per_kg || 0) * 0.25))}/kg (0% Middleman)</b></div>
                    <div className="flex justify-between gap-2"><span className="text-[#6B726E]">Batch &amp; Protection:</span><b className="text-right">Lot #KS-{detailItem.id} &bull; Escrow + 4-Digit OTP</b></div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className="px-2.5 py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A]">100% Direct Farmer Payout</span>
                    <span className="px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#4338CA]">1–2 Hr Local Dispatch (&lt;50 km)</span>
                    <span className="px-2.5 py-1 rounded-full bg-[#FFF0E8] text-[#B85422]">QR Farm Traceable</span>
                  </div>
                  {detailReviews.length > 0 && (
                    <div className="space-y-1.5 max-h-28 overflow-y-auto">
                      <div className="text-[11px] font-extrabold uppercase text-[#5B645F]">Verified Family Reviews</div>
                      {detailReviews.slice(0, 3).map((rv) => (
                        <div key={rv.id} className="p-2 rounded-xl bg-[#FAF8F5] text-[11px]">
                          <b>{rv.user_name}</b> ({rv.rating}★): {rv.comment}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleAddToCart(detailItem, 2);
                      setDetailItem(null);
                    }}
                    className="px-4 py-3.5 rounded-full border border-[#1B6B3A] text-xs font-extrabold text-[#1B6B3A]"
                  >
                    +Cart
                  </button>
                  <button
                    type="button"
                    disabled={Number(detailItem.quantity_kg || 0) <= 0}
                    onClick={() => {
                      const chosen = detailItem;
                      setDetailItem(null);
                      handleProductBuyAttempt(chosen);
                    }}
                    className={`flex-1 py-3.5 rounded-full font-extrabold text-sm inline-flex items-center justify-center gap-2 transition ${
                      Number(detailItem.quantity_kg || 0) <= 0 ? 'bg-[#D6D3CB] text-[#6B726E] cursor-not-allowed' : 'bg-[#D95D24] hover:bg-[#B84A19] text-white'
                    }`}
                  >
                    <ShoppingBag className="w-4 h-4" /> {Number(detailItem.quantity_kg || 0) <= 0 ? t.outOfStock : t.buyNowShipping}
                  </button>
                </div>
              </div>
            </div>

            {/* AVAILABLE LOCATIONS & FARMERS PICKER FOR THIS PRODUCT */}
            {detailGroup && detailGroup.sellers.length > 0 && (
              <div className="border-t border-[#E8E4DC] bg-[#FAF8F5] p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#1A1F1C]">
                      Available Locations &amp; Farmers ({detailGroup.sellers.length} sellers &bull; {Math.round(detailGroup.totalQtyKg)} kg total)
                    </h4>
                    <p className="text-[11px] text-[#5B645F]">Select any farmer/location below to inspect stock or buy directly</p>
                  </div>
                  {detailGroup.sellers.length > 4 && (
                    <input
                      value={detailSellerQuery}
                      onChange={(e) => setDetailSellerQuery(e.target.value)}
                      placeholder="Filter city or farmer..."
                      className="px-3 py-1.5 rounded-full border border-[#DCD7CD] bg-white text-xs w-full sm:w-48"
                    />
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                  {detailGroup.sellers
                    .filter((s) => {
                      const q = detailSellerQuery.trim().toLowerCase();
                      return !q || s.farmer?.toLowerCase().includes(q) || s.location?.toLowerCase().includes(q);
                    })
                    .map((s) => {
                      const locInfo = deliverabilityMap.get(s.id) || { ok: true, reason: '', estKm: s.distance_km };
                      const selected = s.id === detailItem.id;
                      const out = Number(s.quantity_kg || 0) <= 0;
                      return (
                        <div
                          key={s.id}
                          onClick={() => setDetailItem(s)}
                          className={`p-3 rounded-2xl border cursor-pointer flex items-center justify-between gap-2 transition ${
                            selected ? 'bg-[#EAF5EE] border-[#1B6B3A] shadow-sm' : 'bg-white border-[#E8E4DC] hover:border-[#1B6B3A]'
                          }`}
                        >
                          <div className="min-w-0 text-xs space-y-0.5">
                            <div className="font-extrabold text-[#1A1F1C] truncate">
                              {s.farmer} {selected && <span className="text-[#1B6B3A]">(Selected)</span>}
                            </div>
                            <div className="text-[11px] text-[#B85422] font-semibold truncate">{s.location}</div>
                            <div className="text-[11px] text-[#5B645F] flex flex-wrap items-center gap-1.5">
                              <span className={out ? 'text-red-600 font-bold' : 'font-bold text-[#1B6B3A]'}>
                                {out ? 'Out of stock' : `${s.quantity_kg} kg available`}
                              </span>
                              <span>&bull;</span>
                              <span>{locInfo.ok ? `${locInfo.estKm} km (Local)` : `${locInfo.estKm} km`}</span>
                            </div>
                          </div>
                          <div className="text-right shrink-0 space-y-1">
                            <div className="text-sm font-extrabold text-[#1B6B3A]">₹{s.price_per_kg}/kg</div>
                            <button
                              type="button"
                              disabled={out}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDetailItem(null);
                                handleProductBuyAttempt(s);
                              }}
                              className={`px-3 py-1 rounded-full text-[11px] font-extrabold ${
                                out ? 'bg-[#D6D3CB] text-[#6B726E]' : 'bg-[#D95D24] hover:bg-[#B84A19] text-white'
                              }`}
                            >
                              {locInfo.ok ? 'Buy' : 'Select'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIST HARVEST MODAL WITH AI FAIR-PRICE SUGGESTION */}
      {listHarvestOpen && (isFarmer || isAdmin) && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newCrop.trim() || !newLocation.trim() || Number(newPrice) <= 0 || Number(newQty) <= 0) return;
              try {
                const d = await apiFetch('/api/listings', {
                  method: 'POST',
                  body: JSON.stringify({
                    crop: newCrop.trim(),
                    farmer: userSession?.name || 'Farmer',
                    location: newLocation.trim(),
                    price_per_kg: Number(newPrice),
                    quantity_kg: Number(newQty),
                    organic: newOrganic,
                    image_url: newImageUrl,
                  }),
                });
                if (d.listing) {
                  setListings((prev) => [d.listing, ...prev]);
                  setStudioRefreshKey((k) => k + 1);
                  notify('success', `${d.listing.crop} published to Siddha-Vyapar!`);
                }
                setNewCrop('');
                setNewPrice('');
                setNewQty('');
                setNewLocation('');
                setNewImageUrl('');
                setListHarvestOpen(false);
              } catch (err) {
                notify('error', err.message || 'Could not publish harvest.');
              }
            }}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-2xl border border-[#E8E4DC] space-y-2.5 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-extrabold">{t.listHarvest}</h3>
              <button type="button" onClick={() => setListHarvestOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <input required value={newCrop} onChange={(e) => setNewCrop(e.target.value)} placeholder="Crop Name (e.g. Organic Tomato)" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
            {priceSuggest && (
              <div className="p-2.5 rounded-xl bg-[#EAF5EE] border border-[#CBE7D5] text-[11px] font-semibold text-[#1B6B3A] flex justify-between items-center gap-2">
                <span>APMC: ₹{priceSuggest.apmc_net_kg}/kg &bull; Rec: <b>₹{priceSuggest.suggested_organic_kg}/kg</b></span>
                <button type="button" onClick={() => setNewPrice(String(newOrganic ? priceSuggest.suggested_organic_kg : priceSuggest.suggested_general_kg))} className="px-2.5 py-1 rounded-full bg-[#1B6B3A] text-white text-[10px] font-bold shrink-0">Apply</button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" min={1} value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="Rate (₹/kg)" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
              <input required type="number" min={1} value={newQty} onChange={(e) => setNewQty(e.target.value)} placeholder="Qty (kg)" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
            </div>
            <input required value={newLocation} onChange={(e) => setNewLocation(e.target.value)} placeholder="Village, District & State" className="w-full px-3 py-2 rounded-xl border border-[#DCD7CD] text-xs sm:text-sm" />
            <label className="flex items-center gap-2 text-xs font-bold">
              <input type="checkbox" checked={newOrganic} onChange={(e) => setNewOrganic(e.target.checked)} />
              100% Chemical-Free Organic
            </label>
            <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#E8E4DC] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="px-3 py-1.5 rounded-full bg-[#EAF5EE] hover:bg-[#CBE7D5] text-[#1B6B3A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" /> {newImageUrl ? 'Change Harvest Photo' : 'Upload Harvest Photo (opt)'}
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
                        setNewImageUrl(compressed);
                      } catch (err) {
                        notify('error', err.message || 'Could not process image.');
                      }
                    }}
                  />
                </label>
                {newImageUrl && (
                  <button type="button" onClick={() => setNewImageUrl('')} className="text-[11px] font-bold text-red-600 hover:underline">
                    Remove
                  </button>
                )}
              </div>
              {newImageUrl && (
                <img src={newImageUrl} alt="Harvest preview" className="h-24 w-full object-cover rounded-xl border border-[#DCD7CD]" />
              )}
            </div>
            <button type="submit" className="w-full py-3 rounded-full bg-[#1B6B3A] text-white font-extrabold text-xs sm:text-sm">Publish Harvest</button>
          </form>
        </div>
      )}

      <CheckoutFlow
        buyItem={buyItem}
        cartCheckoutItems={cartCheckoutItems}
        activeAddress={activeAddress}
        buyQty={buyQty}
        setBuyQty={setBuyQty}
        deliveryMode={deliveryMode}
        setDeliveryMode={setDeliveryMode}
        deliverySlot={deliverySlot}
        setDeliverySlot={setDeliverySlot}
        useHaritCredits={useHaritCredits}
        setUseHaritCredits={setUseHaritCredits}
        crateReturn={crateReturn}
        setCrateReturn={setCrateReturn}
        haritCredits={haritCredits}
        buyerName={buyerName}
        setBuyerName={setBuyerName}
        buyerPhone={buyerPhone}
        setBuyerPhone={setBuyerPhone}
        buyerAddress={buyerAddress}
        setBuyerAddress={setBuyerAddress}
        paymentPageOpen={paymentPageOpen}
        setPaymentPageOpen={setPaymentPageOpen}
        paymentMethod={paymentMethod}
        setPaymentMethod={setPaymentMethod}
        upiId={upiId}
        setUpiId={setUpiId}
        cardDetails={cardDetails}
        setCardDetails={setCardDetails}
        selectedBank={selectedBank}
        setSelectedBank={setSelectedBank}
        orderLoading={orderLoading}
        confirmedOrder={confirmedOrder}
        modalGrandTotal={modalGrandTotal}
        lang={lang}
        t={t}
        onCloseAll={closeCheckoutCompletely}
        onPlaceOrder={handlePlaceOrder}
        onGoOrders={() => goToTab('orders')}
        onOpenTrace={openTracePage}
        onNotify={notify}
      />

      {/* STICKY MOBILE BOTTOM NAVIGATION (5 clean non-scrolling tabs on every phone) */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E8E4DC] px-1 py-1 grid grid-cols-5">
        {mobileNavItems.map(({ id, label, Icon, active, onClick }) => {
          const isActive = active ?? activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={onClick}
              className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl text-[10px] font-extrabold transition min-w-0 ${
                isActive ? 'text-[#1B6B3A] bg-[#EAF5EE]' : 'text-[#5B645F]'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* KRISHI CASH REWARDS MODAL */}
      {creditsModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-[#E8E4DC] space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-extrabold uppercase">
                  <Sparkles className="w-3 h-3" /> Eco Loyalty Wallet
                </span>
                <h3 className="text-xl font-extrabold text-[#1A1F1C] mt-1">Krishi Cash Rewards</h3>
              </div>
              <button type="button" onClick={() => setCreditsModalOpen(false)} className="p-1.5 rounded-full hover:bg-[#FAF8F5]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-r from-[#14532D] to-[#1B6B3A] text-[#FFFFFF] flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-white/80 uppercase">Your Balance</div>
                <div className="text-3xl font-extrabold mt-0.5">₹{Number(userSession ? haritCredits : 25).toFixed(0)}</div>
              </div>
              <div className="text-right text-xs text-white/90 font-semibold">
                {userSession ? 'Ready at Checkout' : 'Instant Sign-Up Bonus'}
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC]">
                <div className="font-extrabold text-[#1B6B3A]">1. ₹25 Welcome Bonus</div>
                <div className="text-[#5B645F] mt-0.5">Credited automatically when you create your Krishi-Sarthi account.</div>
              </div>
              <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC]">
                <div className="font-extrabold text-[#1B6B3A]">2. Earn +₹5 to +₹15 Every Order</div>
                <div className="text-[#5B645F] mt-0.5">Get +₹5 cashback on every direct harvest order, plus +₹10 bonus when you pledge reusable crate return.</div>
              </div>
              <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#E8E4DC]">
                <div className="font-extrabold text-[#1B6B3A]">3. Instant Checkout Savings (Up to 20% Off)</div>
                <div className="text-[#5B645F] mt-0.5">Tick &ldquo;Redeem Krishi Cash&rdquo; during checkout to reduce your total immediately.</div>
              </div>
              <div className="p-3 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5]">
                <div className="font-extrabold text-[#1B6B3A] inline-flex items-center gap-1"><Gift className="w-3.5 h-3.5" /> 4. Refer &amp; Earn +₹25 per Friend</div>
                <div className="text-[#4A524D] mt-0.5">Friends get ₹40 Welcome Krishi Cash with your code and you get +₹25 instantly!</div>
                {userSession && (myReferralCode || userSession.referral_code) && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-[#CBE7D5] font-mono font-extrabold text-[#1B6B3A]">
                      {myReferralCode || userSession.referral_code}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const code = myReferralCode || userSession.referral_code;
                        navigator.clipboard?.writeText(`${window.location.origin}/?ref=${encodeURIComponent(code)}`);
                        notify('success', 'Referral link copied!');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#1B6B3A] text-white font-bold inline-flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" /> Copy Link ({myReferralCount} referred)
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              {userSession ? (
                <>
                  <button
                    type="button"
                    onClick={() => { setCreditsModalOpen(false); goToTab('siddha'); }}
                    className="flex-1 py-3 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold"
                  >
                    Shop &amp; Redeem
                  </button>
                  <button
                    type="button"
                    onClick={() => { setCreditsModalOpen(false); goToTab('account'); }}
                    className="px-4 py-3 rounded-full border border-[#DCD7CD] text-xs font-extrabold"
                  >
                    My Account
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => { setCreditsModalOpen(false); openRoleAuthModal('customer', 'register'); }}
                  className="w-full py-3 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold"
                >
                  Create Account &amp; Claim ₹25 &rarr;
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
