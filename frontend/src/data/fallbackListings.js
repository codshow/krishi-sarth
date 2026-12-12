const NASHIK_ONION_IMG =
  'https://imgs.search.brave.com/BGfbyLLScFejS9qIj1r6CkjlYBHfagBP1PXuzFuHW54/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly93d3cu/bW9kaWV4cG9ydGVy/cy5jb20vd3AtY29u/dGVudC91cGxvYWRz/LzIwMTcvMTEvMjAx/NTAxMjJfMTAxNDMw/LmpwZw';
const MAHUVA_ONION_IMG =
  'https://5.imimg.com/data5/SELLER/Default/2026/7/627301623/IQ/IW/CN/96436325/fresh-white-onion-1000x1000.jpg';

export const makeCropSvgFallback = (label = 'Organic Produce') =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="100%" height="100%" fill="#EAF5EE"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#1B6B3A" font-family="sans-serif" font-size="24" font-weight="bold">${label}</text></svg>`
  )}`;

export const getCropImage = (item) => {
  const c = (item?.crop || '').toLowerCase();
  if (c.includes('nashik') || c.includes('pol onion')) return NASHIK_ONION_IMG;
  if (c.includes('mahuva') || c.includes('white onion')) return MAHUVA_ONION_IMG;
  if (item?.image_url) return item.image_url;
  if (c.includes('onion')) return NASHIK_ONION_IMG;
  if (c.includes('rice') || c.includes('dal') || c.includes('chana')) return 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80';
  if (c.includes('turmeric') || c.includes('chilli') || c.includes('pepper') || c.includes('cardamom') || c.includes('saffron')) return 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80';
  if (c.includes('mango') || c.includes('apple') || c.includes('orange') || c.includes('santra')) return 'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=800&q=80';
  if (c.includes('tea')) return 'https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?auto=format&fit=crop&w=800&q=80';
  if (c.includes('garlic')) return 'https://images.unsplash.com/photo-1540148426945-6cf22a6b2383?auto=format&fit=crop&w=800&q=80';
  if (c.includes('ginger')) return 'https://imgs.search.brave.com/hBq5dxv_qyNvDNyuLpKgbFTOeOkWwwpTHIzYyvHLfyk/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9tZWRp/YS5pc3RvY2twaG90/by5jb20vaWQvNDcx/ODE5ODA5L3Bob3Rv/L2ZyZXNoLWdpbmdl/ci5qcGc_cz02MTJ4/NjEyJnc9MCZrPTIw/JmM9anJSWU5zMDQ2/ZUhsbVpmSmpkY3R4/Y2VVb3Vmd3RaMEZh/d0lnYTlad01zVT0';
  if (c.includes('tomato')) return 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
  if (c.includes('potato')) return 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80';
  if (c.includes('wheat')) return 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80';
  if (c.includes('mustard')) return 'https://imgs.search.brave.com/uPxgNqm546VaghxwDtfrbo-iqhXZHDV_Kbmp73W-yVo/rs:fit:860:0:0:0/g:ce/aHR0cHM6Ly9hbWJy/YW9yZ2FuaWNzLmNv/bS91cGxvYWRzL3By/b2R1Y3RpbWFnZS8x/Nzc2OTMwNzQ3Lmpw/Zw';
  return 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80';
};

export const FALLBACK_LISTINGS = [
  { id: 'KS-101', crop: 'Organic Heirloom Tomato', farmer: 'Sushanto Mondal', location: 'Ranaghat Village, Nadia, WB', price_per_kg: 28, quantity_kg: 55, distance_km: 6.5, organic: true },
  { id: 'KS-102', crop: 'Organic Deshi Tomato', farmer: 'Kavita Devi', location: 'Itahari Village, Madhepura, Bihar', price_per_kg: 31, quantity_kg: 42, distance_km: 5.2, organic: true },
  { id: 'KS-103', crop: 'Organic Jyoti Potato', farmer: 'Manoj Kumar Mandal', location: 'Singheshwar, Madhepura, Bihar', price_per_kg: 22, quantity_kg: 120, distance_km: 4.0, organic: true },
  { id: 'KS-104', crop: 'Sharbati Organic Wheat', farmer: 'Harishankar Yadav', location: 'Kumarkhand, Madhepura, Bihar', price_per_kg: 36, quantity_kg: 200, distance_km: 9.5, organic: true },
  { id: 'KS-105', crop: 'Mithila Makhana (Grade A)', farmer: 'Bindeshwar Sahni', location: 'Darbhanga, Mithila, Bihar', price_per_kg: 540, quantity_kg: 35, distance_km: 12.0, organic: true },
  { id: 'KS-106', crop: 'Nashik Pol Onion', farmer: 'Dattatray Pawar', location: 'Lasalgaon, Nashik, Maharashtra', price_per_kg: 24, quantity_kg: 180, distance_km: 7.5, organic: true, image_url: NASHIK_ONION_IMG },
  { id: 'KS-107', crop: 'Mahuva White Onion', farmer: 'Bhaveshbhai Patel', location: 'Mahuva, Bhavnagar, Gujarat', price_per_kg: 27, quantity_kg: 150, distance_km: 8.2, organic: true, image_url: MAHUVA_ONION_IMG },
  { id: 'KS-108', crop: 'Organic Hill Tomato', farmer: 'Rameshwar Prasad', location: 'Ramgarh Village, Nainital, Uttarakhand', price_per_kg: 34, quantity_kg: 60, distance_km: 8.0, organic: true },
  { id: 'KS-109', crop: 'Yellow Organic Mustard', farmer: 'Bhanwar Lal Bishnoi', location: 'Osian Village, Jodhpur, Rajasthan', price_per_kg: 95, quantity_kg: 90, distance_km: 11.0, organic: true },
  { id: 'KS-110', crop: 'Katarni Aromatic Rice (GI)', farmer: 'Subodh Singh', location: 'Sultanganj, Bhagalpur, Bihar', price_per_kg: 78, quantity_kg: 140, distance_km: 14.0, organic: true },
  { id: 'KS-111', crop: 'Kala Namak Buddha Rice', farmer: 'Ramashray Chaudhary', location: 'Naugarh, Siddharthnagar, UP', price_per_kg: 115, quantity_kg: 85, distance_km: 10.5, organic: true },
  { id: 'KS-112', crop: 'Gobindobhog Organic Rice', farmer: 'Tapas Chatterjee', location: 'Memari, Purba Bardhaman, WB', price_per_kg: 84, quantity_kg: 160, distance_km: 9.0, organic: true },
  { id: 'KS-113', crop: 'Organic Moong Dal (Whole)', farmer: 'Geeta Devi', location: 'Murliganj, Madhepura, Bihar', price_per_kg: 112, quantity_kg: 75, distance_km: 6.8, organic: true },
  { id: 'KS-114', crop: 'Organic Toor / Arhar Dal', farmer: 'Shantaram Deshmukh', location: 'Latur, Marathwada, Maharashtra', price_per_kg: 138, quantity_kg: 110, distance_km: 9.2, organic: true },
  { id: 'KS-115', crop: 'Organic Masoor Dal', farmer: 'Md. Irfan Ansari', location: 'Purnia, Seemanchal, Bihar', price_per_kg: 94, quantity_kg: 130, distance_km: 15.0, organic: true },
  { id: 'KS-116', crop: 'Lakadong High-Curcumin Turmeric', farmer: 'Baphira Kharshiing', location: 'West Jaintia Hills, Meghalaya', price_per_kg: 260, quantity_kg: 45, distance_km: 13.5, organic: true },
  { id: 'KS-117', crop: 'Guntur Teja Red Chilli', farmer: 'Venkateswara Rao', location: 'Prattipadu, Guntur, Andhra Pradesh', price_per_kg: 210, quantity_kg: 70, distance_km: 8.8, organic: true },
  { id: 'KS-118', crop: 'Byadagi Wrinkled Chilli', farmer: 'Basavaraj Patil', location: 'Byadagi, Haveri, Karnataka', price_per_kg: 245, quantity_kg: 55, distance_km: 10.0, organic: true },
  { id: 'KS-119', crop: 'Malabar Black Pepper (Bold)', farmer: 'Thomas Mathew', location: 'Sulthan Bathery, Wayanad, Kerala', price_per_kg: 620, quantity_kg: 30, distance_km: 7.0, organic: true },
  { id: 'KS-120', crop: 'Idukki Green Cardamom', farmer: 'Marykutty Joseph', location: 'Kumily, Idukki, Kerala', price_per_kg: 1450, quantity_kg: 18, distance_km: 9.4, organic: true },
  { id: 'KS-121', crop: 'Darjeeling First Flush Tea', farmer: 'Pemba Sherpa', location: 'Mirik, Darjeeling, WB', price_per_kg: 890, quantity_kg: 25, distance_km: 11.2, organic: true },
  { id: 'KS-122', crop: 'Assam Joha Scented Rice', farmer: 'Bhaben Kalita', location: 'Nalbari, Lower Assam, Assam', price_per_kg: 96, quantity_kg: 120, distance_km: 12.5, organic: true },
  { id: 'KS-123', crop: 'Himachal Royal Organic Apple', farmer: 'Thakur Virender Singh', location: 'Kotgarh, Shimla, Himachal Pradesh', price_per_kg: 145, quantity_kg: 95, distance_km: 8.5, organic: true },
  { id: 'KS-124', crop: 'Nagpur Santra (Mandarin Orange)', farmer: 'Prakash Wankhede', location: 'Katol, Nagpur, Maharashtra', price_per_kg: 64, quantity_kg: 140, distance_km: 10.2, organic: true },
  { id: 'KS-125', crop: 'Ratnagiri Alphonso Mango', farmer: 'Suresh Sawant', location: 'Devgad, Sindhudurg, Maharashtra', price_per_kg: 320, quantity_kg: 50, distance_km: 6.9, organic: true },
  { id: 'KS-126', crop: 'Gir Kesar Organic Mango', farmer: 'Kishorbhai Jadeja', location: 'Talala, Gir Somnath, Gujarat', price_per_kg: 240, quantity_kg: 65, distance_km: 9.8, organic: true },
  { id: 'KS-127', crop: 'Banganapalli Sweet Mango', farmer: 'Srinivasulu Reddy', location: 'Banaganapalle, Nandyal, Andhra Pradesh', price_per_kg: 110, quantity_kg: 100, distance_km: 11.5, organic: true },
  { id: 'KS-128', crop: 'Organic Kabuli Chana', farmer: 'Harpreet Singh Gill', location: 'Khanna, Ludhiana, Punjab', price_per_kg: 108, quantity_kg: 175, distance_km: 8.4, organic: true },
  { id: 'KS-129', crop: 'Farm-Fresh Deshi Garlic', farmer: 'Babulal Patidar', location: 'Pipliya Mandi, Mandsaur, MP', price_per_kg: 132, quantity_kg: 88, distance_km: 7.2, organic: false },
  { id: 'KS-130', crop: 'Fresh Green Ginger (Adrak)', farmer: 'Lobsang Tamang', location: 'Kalimpong, North Bengal, WB', price_per_kg: 76, quantity_kg: 95, distance_km: 9.1, organic: true },
  { id: 'KS-131', crop: 'Organic Jaggery (Gud Blocks)', farmer: 'Mahendra Singh', location: 'Muzaffarnagar, Western UP', price_per_kg: 58, quantity_kg: 210, distance_km: 6.4, organic: true },
  { id: 'KS-132', crop: 'Kashmir Mongra Saffron (10g Pack)', farmer: 'Farooq Ahmad Dar', location: 'Pampore, Pulwama, J&K', price_per_kg: 2850, quantity_kg: 12, distance_km: 5.8, organic: true },
];
