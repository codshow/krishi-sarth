from datetime import datetime

MANDI_DATA = {
    "paddy": {"Madhepura": 2320, "Patna": 2360, "Haldia": 2380, "Kolkata": 2410, "MSP": 2300},
    "rice": {"Madhepura": 2320, "Patna": 2360, "Haldia": 2380, "Kolkata": 2410, "MSP": 2300},
    "wheat": {"Madhepura": 2450, "Patna": 2510, "Haldia": 2540, "Kolkata": 2580, "MSP": 2425},
    "maize": {"Madhepura": 2180, "Patna": 2230, "Haldia": 2260, "Kolkata": 2290, "MSP": 2225},
    "potato": {"Madhepura": 1450, "Patna": 1520, "Haldia": 1480, "Kolkata": 1560, "MSP": 1400},
    "mustard": {"Madhepura": 5720, "Patna": 5810, "Haldia": 5850, "Kolkata": 5900, "MSP": 5650},
    "tomato": {"Madhepura": 2150, "Patna": 2380, "Haldia": 2420, "Kolkata": 2560, "MSP": 1950},
    "onion": {"Madhepura": 2050, "Patna": 2220, "Haldia": 2290, "Kolkata": 2410, "MSP": 1900},
    "makhana": {"Madhepura": 44500, "Patna": 46800, "Haldia": 47200, "Kolkata": 49500, "MSP": 42000},
    "turmeric": {"Madhepura": 8900, "Patna": 9250, "Haldia": 9400, "Kolkata": 9800, "MSP": 8500},
    "garlic": {"Madhepura": 10200, "Patna": 10800, "Haldia": 11100, "Kolkata": 11600, "MSP": 9600},
    "ginger": {"Madhepura": 5800, "Patna": 6150, "Haldia": 6300, "Kolkata": 6550, "MSP": 5500},
    "mango": {"Madhepura": 5200, "Patna": 5700, "Haldia": 5900, "Kolkata": 6200, "MSP": 4900},
    "banana": {"Madhepura": 2400, "Patna": 2650, "Haldia": 2700, "Kolkata": 2900, "MSP": 2200},
    "peas": {"Madhepura": 3100, "Patna": 3450, "Haldia": 3520, "Kolkata": 3700, "MSP": 2950},
    "brinjal": {"Madhepura": 1850, "Patna": 2050, "Haldia": 2120, "Kolkata": 2280, "MSP": 1750},
}


def resolve_mandi_crop(crop: str) -> str:
    low = (crop or "paddy").strip().lower()
    if low in MANDI_DATA:
        return low
    for key in MANDI_DATA:
        if key in low:
            return key
    return "wheat" if "wheat" in low else "paddy"

SCHEMES_DB = [
    {
        "id": "pmkisan",
        "name": "PM-KISAN Samman Nidhi",
        "tag": "Central Direct Benefit",
        "benefit": "₹6,000/year in 3 equal installments directly to Aadhaar-seeded bank account",
        "eligibility": "All landholding farmer families with valid Aadhaar & e-KYC",
        "docs": ["Aadhaar Card", "Land Possession Certificate (LPC / Khatiyan)", "Bank Passbook (NPCI Linked)"],
        "portal_url": "https://pmkisan.gov.in/",
        "authority": "Block Development Officer (BDO)",
    },
    {
        "id": "kcc",
        "name": "Kisan Credit Card (KCC)",
        "tag": "Low-Interest Credit",
        "benefit": "Short-term crop loan up to ₹3 Lakh at 4% effective interest rate",
        "eligibility": "Owner cultivators, tenant farmers, sharecroppers",
        "docs": ["Aadhaar Card", "PAN Card", "Land Records / LPC", "Passport Photo"],
        "portal_url": "https://www.jansamarth.in/",
        "authority": "Bank Branch Manager (KCC Loan)",
    },
    {
        "id": "pmfby",
        "name": "PM Fasal Bima Yojana (PMFBY)",
        "tag": "Crop Insurance",
        "benefit": "Comprehensive yield protection at 2% premium (Kharif) & 1.5% (Rabi)",
        "eligibility": "All farmers growing notified crops in notified blocks",
        "docs": ["Aadhaar Card", "Land Record / Rent Agreement", "Sowing Certificate"],
        "portal_url": "https://pmfby.gov.in/",
        "authority": "District Agriculture Officer (DAO)",
    },
    {
        "id": "state_support",
        "name": "Krishak Bandhu / Bihar Rajya Fasal Sahayata",
        "tag": "State Support",
        "benefit": "Up to ₹10,000/acre annual assistance & weather-loss compensation",
        "eligibility": "Registered farmers in Bihar & West Bengal",
        "docs": ["Aadhaar Card", "Voter ID", "Land Parchas / LPC", "Bank Passbook"],
        "portal_url": "https://dbtagriculture.bihar.gov.in/",
        "authority": "Circle Officer (CO - Land LPC)",
    },
]

INITIAL_LISTINGS = [
    {
        "id": 1,
        "farmer": "Manoj Ghosh",
        "location": "Hooghly, WB",
        "crop": "Jute",
        "quantity_kg": 200,
        "price_per_kg": 68,
        "organic": False,
        "distance_km": 14,
        "image": "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=800&q=80",
    },
    {
        "id": 2,
        "farmer": "Priya Sharma",
        "location": "Burdwan, WB",
        "crop": "Mustard",
        "quantity_kg": 25,
        "price_per_kg": 95,
        "organic": True,
        "distance_km": 12,
        "image": "https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=800&q=80",
    },
    {
        "id": 3,
        "farmer": "Sushanto Mondal",
        "location": "Nadia, WB",
        "crop": "Tomato",
        "quantity_kg": 30,
        "price_per_kg": 45,
        "organic": True,
        "distance_km": 11,
        "image": "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80",
    },
    {
        "id": 4,
        "farmer": "Ananya Das",
        "location": "Singheshwar, Madhepura",
        "crop": "Potato",
        "quantity_kg": 100,
        "price_per_kg": 22,
        "organic": True,
        "distance_km": 9,
        "image": "https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=800&q=80",
    },
    {
        "id": 5,
        "farmer": "Rishav Kumar",
        "location": "Singheshwar, Madhepura",
        "crop": "Paddy",
        "quantity_kg": 150,
        "price_per_kg": 32,
        "organic": True,
        "distance_km": 15,
        "image": "https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=800&q=80",
    },
]

def get_mandi_comparison(crop: str, quantity_qtl: float):
    crop_key = resolve_mandi_crop(crop)
    prices = MANDI_DATA.get(crop_key, MANDI_DATA["paddy"])
    msp = prices["MSP"]
    markets = []
    transport_per_qtl = {"Madhepura": 25, "Patna": 65, "Haldia": 45, "Kolkata": 80}
    for m, rate in prices.items():
        if m == "MSP":
            continue
        t_cost = transport_per_qtl.get(m, 50) * quantity_qtl
        gross = rate * quantity_qtl
        net = gross - t_cost
        markets.append({
            "mandi": m,
            "rate_per_qtl": rate,
            "msp_diff": rate - msp,
            "transport_cost": t_cost,
            "net_profit": net,
        })
    markets.sort(key=lambda x: x["net_profit"], reverse=True)
    return {
        "crop": crop.title(),
        "msp": msp,
        "quantity_qtl": quantity_qtl,
        "best_mandi": markets[0]["mandi"],
        "markets": markets,
        "updated_at": datetime.now().strftime("%d %b %Y, %I:%M %p"),
    }

def recommend_crop_plan(soil_type: str, land_acres: float, water_access: str, climate: str) -> str:
    soil = soil_type.lower()
    water = water_access.lower()
    if "hard" in soil or "clay" in soil:
        crops = "Paddy (Swarna Sub-1), Chickpea (Chana), or Mustard"
        soil_fix = "Apply 2 tonnes/acre well-decomposed FYM + Gypsum to improve aeration."
    elif "loose" in soil or "sandy" in soil:
        crops = "Maize, Groundnut, Potato, or Watermelon"
        soil_fix = "Add vermicompost + Jeevamrut (200L/acre) to boost water retention."
    else:
        crops = "Wheat (HD-2967), Hybrid Maize, Vegetables, or Turmeric"
        soil_fix = "Maintain balanced NPK (120:60:40 kg/ha) + organic mulch."

    irrigation = (
        "Drip / Mini-sprinkler recommended (saves 40% water)."
        if "low" in water or "rain" in water
        else "Alternate Wetting & Drying (AWD) for higher yield."
    )
    est_yield_qtl = round(land_acres * 22, 1)
    return (
        f"Recommended Crops: {crops}\n"
        f"Soil Correction: {soil_fix}\n"
        f"Irrigation Strategy ({climate}): {irrigation}\n"
        f"Estimated Output for {land_acres} acres: ~{est_yield_qtl} quintals"
    )

def calculate_direct_logistics(crop: str, quantity_kg: float, price_per_kg: float, distance_km: float):
    base_fee = 120.0
    per_km = 16.0
    logistics_cost = round(base_fee + (distance_km * per_km), 2)
    mandi_rate_kg = round(price_per_kg * 0.62, 2)
    mandi_payout = round(quantity_kg * mandi_rate_kg, 2)
    direct_revenue = round(quantity_kg * price_per_kg, 2)
    net_direct = round(direct_revenue - logistics_cost, 2)
    extra_profit = round(net_direct - mandi_payout, 2)
    return {
        "crop": crop,
        "quantity_kg": quantity_kg,
        "distance_km": distance_km,
        "mandi_payout": mandi_payout,
        "direct_revenue": direct_revenue,
        "logistics_cost": logistics_cost,
        "net_direct": net_direct,
        "extra_profit": extra_profit,
        "partner": "Porter Mini-Tempo" if quantity_kg > 50 else "Rapido Parcel / Hyperlocal EV",
    }
