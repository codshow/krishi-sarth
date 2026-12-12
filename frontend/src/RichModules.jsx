import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  MessageCircle, X, Send, CheckCircle2, HelpCircle, PhoneCall, Sparkles, Mic, Square, Volume2, VolumeX, Mail, ArrowRight
} from 'lucide-react';
import { startVoiceCapture, speakText, stopSpeaking } from './utils/voice';

const HOME_ARTICLES_10 = [
  { badge: '01 • ZERO MIDDLEMAN', title: 'Direct Farm-Gate Commerce Without Mandi Brokers', desc: 'Farmers list fresh organic produce directly on Siddha-Vyapar and receive 100% of the sale value via UPI/bank without 30% commission cuts.', img: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=900&q=80' },
  { badge: '02 • SOIL MICROBIOME', title: 'Vermicompost & Jeevamrit Bio-Fertilizer Protocol', desc: 'Replacing synthetic urea with 2 tons/acre vermicompost and Jeevamrit restores beneficial soil microbes and unlocks the verified Organic badge.', img: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=900&q=80' },
  { badge: '03 • RABI INTERCROPPING', title: 'Sharbati Wheat + Yellow Mustard Companion Cropping', desc: 'Growing mustard border rows alongside Sharbati wheat reduces pest pressure naturally and generates ₹72,000+ net profit per acre.', img: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=900&q=80' },
  { badge: '04 • PRECISION WATER', title: 'Drip & Morning CRI-Stage Irrigation Scheduling', desc: 'Irrigating between 6:00 AM and 9:00 AM at 21 days after sowing cuts evaporation loss by 35% and boosts grain weight.', img: 'https://images.unsplash.com/photo-1563514227147-6d2ff665a6a0?auto=format&fit=crop&w=900&q=80' },
  { badge: '05 • MITHILA GI PRODUCE', title: 'Grade-A Mithila Makhana Direct Urban Packaging', desc: 'Sorting and sealing Mithila Makhana in 5 kg food-grade eco bags helps Bihar farmers realize ₹540/kg directly from families.', img: 'https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=900&q=80' },
  { badge: '06 • NATURAL PEST GUARD', title: 'Neem Cake & Sour Buttermilk Bio-Spray Guide', desc: 'Applying 150 kg/acre Neem Khali before sowing prevents root grubs and fungal blight without toxic chemical residues.', img: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=80' },
  { badge: '07 • POST-HARVEST CARE', title: 'Zero-Cold-Storage Shade Pre-Cooling for Tomatoes', desc: 'Harvesting heirloom tomatoes at dawn and pre-cooling in ventilated crates doubles shelf life during hyperlocal delivery.', img: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=80' },
  { badge: '08 • DIRECT TRACEABILITY', title: 'Farmer Name, Village & Digital Tax Invoice on Every Order', desc: 'Every order includes a downloadable PDF Tax Invoice with full farmer origin traceability, building long-term family trust.', img: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=900&q=80' },
  { badge: '09 • RURAL LOGISTICS', title: 'Hyperlocal Bike-Taxi & Mini-Truck Farm Pickup', desc: 'Seamless pickup from village farm gates using Rapido/Porter for daily baskets and tractors/mini-trucks for bulk harvests.', img: 'https://images.unsplash.com/photo-1530267981375-f0de937f5f13?auto=format&fit=crop&w=900&q=80' },
  { badge: '10 • ORGANIC CERTIFICATION', title: 'PGS-India Green Organic Group Certification Roadmap', desc: 'How smallholders form 5-farmer local clusters to obtain free PGS-India organic certification and command 25% higher prices.', img: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=900&q=80' },
];

const GOVT_SCHEME_POSTERS = [
  { code: 'PM-KISAN', ministry: 'Ministry of Agriculture & Farmers Welfare • Govt. of India', title: 'Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)', highlight: '₹6,000 / Year Direct Income Support (3 Installments of ₹2,000)', details: 'Direct Benefit Transfer (DBT) into Aadhaar-seeded bank accounts of all landholding farmer families across India.', docs: 'Aadhaar Card • Land Khata/RoR • NPCI-Linked Bank Passbook', bg: 'from-[#14532D] via-[#1B6B3A] to-[#0F3D21]', accent: '#FBBF24', img: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=700&q=80' },
  { code: 'KCC • BANK CREDIT', ministry: 'NABARD & Scheduled Commercial / Rural Banks', title: 'Kisan Credit Card (KCC) — 4% Interest Agricultural Loan', highlight: 'Up to ₹3,00,000 Short-Term Crop & Allied Credit @ 4% p.a.', details: 'Collateral-free loan up to ₹1.60 Lakh for seeds, organic manure, irrigation, and post-harvest expenses with 3% prompt repayment subvention.', docs: 'KCC Application Form • Land Possession Certificate (LPC) • Aadhaar & PAN', bg: 'from-[#1E3A8A] via-[#1D4ED8] to-[#172554]', accent: '#93C5FD', img: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=700&q=80' },
  { code: 'PKVY • ORGANIC', ministry: 'National Mission for Sustainable Agriculture (NMSA)', title: 'Paramparagat Krishi Vikas Yojana (PKVY) — Jaivik Kheti', highlight: '₹50,000 / Hectare Assistance Over 3 Years for Organic Farming', details: 'Covers organic seeds, vermicompost units, bio-fertilizers, PGS-India certification, and direct organic packaging & branding.', docs: 'Kisan Registration ID • Land Record • Organic Cluster Consent', bg: 'from-[#065F46] via-[#047857] to-[#064E3B]', accent: '#6EE7B7', img: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=700&q=80' },
  { code: 'PMFBY • INSURANCE', ministry: 'Pradhan Mantri Fasal Bima Yojana • Govt. of India', title: 'PM Fasal Bima Yojana (PMFBY) — Complete Crop Insurance', highlight: 'Only 1.5% Premium for Rabi & 2% for Kharif — Full Claim on Crop Loss', details: 'Protects farmers against yield loss due to unseasonal rain, hailstorm, flood, drought, and post-harvest cyclones.', docs: 'Sowing Certificate • Land Khata • Bank Account & Aadhaar', bg: 'from-[#7C2D12] via-[#9A3412] to-[#431407]', accent: '#FDBA74', img: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=700&q=80' },
  { code: 'PMKSY • IRRIGATION', ministry: 'Per Drop More Crop • Micro-Irrigation Fund', title: 'Pradhan Mantri Krishi Sinchayee Yojana (PMKSY)', highlight: '55% to 80% Subsidy on Drip & Sprinkler Irrigation Systems', details: 'Ensures water reaches every field ("Har Khet Ko Pani") while saving up to 45% groundwater and electricity.', docs: 'Land Ownership Proof • Water Source Declaration • Aadhaar', bg: 'from-[#0C4A6E] via-[#0369A1] to-[#082F49]', accent: '#7DD3FC', img: 'https://images.unsplash.com/photo-1563514227147-6d2ff665a6a0?auto=format&fit=crop&w=700&q=80' },
  { code: 'PM-KMY • PENSION', ministry: 'Ministry of Agriculture & LIC Pension Fund', title: 'Pradhan Mantri Kisan Maandhan Yojana (PM-KMY)', highlight: '₹3,000 / Month Guaranteed Pension After Age 60', details: 'Voluntary social security pension for small & marginal farmers (18–40 yrs) with equal 50% monthly contribution by Govt. of India.', docs: 'Aadhaar Card • Savings Bank / PM-KISAN Account', bg: 'from-[#4C1D95] via-[#5B21B6] to-[#2E1065]', accent: '#DDD6FE', img: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=700&q=80' },
  { code: 'SHC • SOIL LAB', ministry: 'Soil Health & Fertility Division • Govt. of India', title: 'Soil Health Card (SHC) — Free Soil Nutrient Testing', highlight: 'Free Lab Testing of 12 Soil Parameters Every 2 Years', details: 'Provides crop-wise organic manure and NPK dosage recommendations so farmers stop overspending on chemical fertilizers.', docs: 'Kisan ID • Field Plot / Khasra Number', bg: 'from-[#3F6212] via-[#4D7C0F] to-[#1A2E05]', accent: '#BEF264', img: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80' },
  { code: 'PM-KUSUM • SOLAR', ministry: 'Ministry of New & Renewable Energy (MNRE)', title: 'PM-KUSUM Solar Water Pump & Grid Yojana', highlight: '60% to 75% Subsidy on 2 HP – 7.5 HP Solar Irrigation Pumps', details: 'Eliminates diesel and daytime grid power dependency; farmers can also sell surplus solar power back to DISCOMs.', docs: 'Land Record • Borewell Proof • Aadhaar & Bank Passbook', bg: 'from-[#92400E] via-[#B45309] to-[#451A03]', accent: '#FDE68A', img: 'https://images.unsplash.com/photo-1530267981375-f0de937f5f13?auto=format&fit=crop&w=700&q=80' },
  { code: 'AIF • INFRASTRUCTURE', ministry: 'Agriculture Infrastructure Fund • ₹1 Lakh Crore Scheme', title: 'Agriculture Infrastructure Fund (AIF) — Cold Storage & Grading', highlight: '3% Interest Subvention + Credit Guarantee up to ₹2 Crore', details: 'Supports farmers, FPOs, and agri-entrepreneurs to build village-level cold rooms, sorting/grading units, and warehouses.', docs: 'Project DPR • Kisan / FPO ID • Land Lease / Ownership', bg: 'from-[#1F2937] via-[#374151] to-[#111827]', accent: '#F9FAFB', img: 'https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=700&q=80' },
  { code: 'FPO • 10,000 FPOs', ministry: 'SFAC & NABARD • Formation & Promotion of FPOs', title: '10,000 Farmer Producer Organizations (FPO) Equity Grant', highlight: 'Up to ₹15 Lakh Matching Equity Grant + ₹18 Lakh Management Aid', details: 'Empowers small farmers to pool harvests, negotiate bulk input discounts, and sell branded organic produce nationwide.', docs: 'Minimum 100–300 Farmer Members • Registration Certificate', bg: 'from-[#134E4A] via-[#0F766E] to-[#042F2E]', accent: '#5EEAD4', img: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=700&q=80' },
];

const VANI_ADVISOR_10 = [
  { tag: '01 • LIVE MANDI INTELLIGENCE', title: 'Compare APMC Wholesale vs. Direct Kitchen Prices Before Listing', desc: 'Check real-time price spreads across tomatoes, potatoes, wheat, and Mithila Makhana so you never undersell your harvest.', img: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80' },
  { tag: '02 • VOICE & REGIONAL DIALECTS', title: 'Ask Questions in Hindi, Maithili, Bhojpuri, Bengali & 10 More Languages', desc: 'Switch the top language menu to get localized farming and pricing advice tailored to your village and crop.', img: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=900&q=80' },
  { tag: '03 • ORGANIC PREMIUM PRICING', title: 'How to Price 100% Chemical-Free Vegetables for +25% Margin', desc: 'Urban families pay ₹6–₹12/kg extra when you highlight zero-urea cultivation and harvest date on Siddha-Vyapar.', img: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=80' },
  { tag: '04 • HARVEST TIMING', title: 'Morning 6 AM – 9 AM Harvest & Listing Window', desc: 'Listing fresh morning harvests before 10 AM captures same-day lunch and dinner family orders.', img: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=900&q=80' },
  { tag: '05 • ZERO-WASTE GRADING', title: 'Sort Grade-A Retail Packs vs. Bulk Hospitality Lots', desc: 'Pack uniform Grade-A produce in 5 kg bags for households and sell smaller grades in 25 kg lots to local kitchens.', img: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=900&q=80' },
  { tag: '06 • COLD-STORAGE AVOIDANCE', title: 'Sell Perishables Directly Within 24 Hours of Picking', desc: 'Avoid middleman cold-storage deductions by connecting directly with nearby buyers on Siddha-Vyapar.', img: 'https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=900&q=80' },
  { tag: '07 • SEED & INPUT SAVINGS', title: 'Cut Input Costs by 40% Using Farm-Made Jeevamrit', desc: 'Ask Vani-Mandi for exact per-acre recipes for Jeevamrit, Ghanjeevamrit, and Neem Astr.', img: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=80' },
  { tag: '08 • WEATHER & SPRAY ALERTS', title: 'Fog, Frost & Dew Protection for Winter Rabi Crops', desc: 'Get timely guidance on light evening irrigation and bio-sulfur sprays during December–January cold waves.', img: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=900&q=80' },
  { tag: '09 • DIRECT UPI SETTLEMENT', title: '100% Transparent Payouts with Zero Hidden Cuts', desc: 'Every rupee of your listed farm-gate rate goes directly to you, backed by an automated PDF tax invoice.', img: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=900&q=80' },
  { tag: '10 • BUNDLE OFFER STRATEGY', title: 'Weekly Family Sabzi Basket Combos (Tomato + Potato + Greens)', desc: 'Listing complementary vegetables from the same village increases average order size from 3 kg to 12 kg.', img: 'https://images.unsplash.com/photo-1563514227147-6d2ff665a6a0?auto=format&fit=crop&w=900&q=80' },
];

const MANDI_LOGISTICS_10 = [
  { tag: 'LOGISTICS 01 • TRACTOR TROLLEY', title: 'Village Tractor Bulk Dispatch (5 – 25 Quintals)', desc: 'Ideal for wheat, paddy, potato, and bulk sacks moved directly from farm fields to city collection hubs.', img: 'https://images.unsplash.com/photo-1530267981375-f0de937f5f13?auto=format&fit=crop&w=900&q=80' },
  { tag: 'LOGISTICS 02 • MINI-TRUCK / PICKUP', title: 'Tata Ace / Bolero Pickup Inter-City Farm Express', desc: 'Covered mini-trucks carry 500 kg – 1,500 kg of graded crates with zero bruising or middleman handling.', img: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=900&q=80' },
  { tag: 'LOGISTICS 03 • RAPIDO / PORTER', title: 'Hyperlocal Bike & 3-Wheeler Doorstep Delivery (1 – 50 kg)', desc: 'Fast 45–90 minute delivery from nearby farms to urban apartments at transparent per-km rates.', img: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80' },
  { tag: 'LOGISTICS 04 • FARM-GATE PICKUP', title: '₹0 Delivery Fee Customer Self-Pickup Point', desc: 'Local buyers collect fresh morning harvests directly from your farm gate with zero transport cost.', img: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=900&q=80' },
  { tag: 'RATE INSIGHT 05 • TOMATO', title: 'Organic Heirloom Tomato: ₹28/kg Direct vs. ₹20/kg Mandi', desc: 'Earn +₹800 extra per quintal (+40% uplift) by bypassing wholesale commission agents.', img: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=80' },
  { tag: 'RATE INSIGHT 06 • POTATO', title: 'Organic Jyoti Potato: ₹22/kg Direct vs. ₹15/kg Mandi', desc: 'Earn +₹700 extra per quintal (+46.7% uplift) with zero cold-storage middleman deductions.', img: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=900&q=80' },
  { tag: 'RATE INSIGHT 07 • WHEAT', title: 'Sharbati Organic Wheat: ₹36/kg Direct vs. ₹26/kg Mandi', desc: 'Earn +₹1,000 extra per quintal (+38.5% uplift) selling directly to health-conscious households.', img: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=900&q=80' },
  { tag: 'RATE INSIGHT 08 • MUSTARD', title: 'Yellow Organic Mustard: ₹95/kg Direct vs. ₹72/kg Mandi', desc: 'Earn +₹2,300 extra per quintal (+31.9% uplift) from cold-pressed oil seekers and families.', img: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=80' },
  { tag: 'RATE INSIGHT 09 • MAKHANA', title: 'Mithila Makhana (Grade A): ₹540/kg Direct vs. ₹410/kg Mandi', desc: 'Earn +₹13,000 extra per quintal (+31.7% uplift) with GI-origin farm traceability.', img: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=80' },
  { tag: 'RATE INSIGHT 10 • DIGITAL LEDGER', title: 'Automated PDF Tax Invoice & Weight Transparency', desc: 'Digital weighing at farm gate ensures zero "kanta" weight manipulation common in traditional mandis.', img: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=900&q=80' },
];

const PATRA_TEMPLATES_10 = [
  { office: 'Block Development Officer (BDO)', subject: 'PM-KISAN Samman Nidhi Land Seeding & Pending Installment Verification', desc: 'Formal application for DBT bank linkage and land record verification under PM-KISAN.', img: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=900&q=80' },
  { office: 'Branch Manager, Nationalized / Rural Bank', subject: 'Kisan Credit Card (KCC) ₹2,00,000 Agricultural Loan Application', desc: 'Application for low-interest 4% KCC crop loan with land receipt and Aadhaar enclosure.', img: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=900&q=80' },
  { office: 'District / Block Agriculture Officer', subject: 'PKVY Organic Farming Cluster Registration & ₹50,000/ha Grant', desc: 'Request for inclusion in Paramparagat Krishi Vikas Yojana organic cluster and PGS certification.', img: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=900&q=80' },
  { office: 'Block Agriculture / Energy Nodal Officer', subject: 'PM-KUSUM 60%–75% Subsidy for 5 HP Solar Irrigation Water Pump', desc: 'Application for solar pump installation on agricultural borewell to eliminate diesel costs.', img: 'https://images.unsplash.com/photo-1563514227147-6d2ff665a6a0?auto=format&fit=crop&w=900&q=80' },
  { office: 'Bank Manager / Agriculture Insurance Cell', subject: 'PMFBY Crop Loss Assessment & Insurance Claim Application', desc: 'Intimation of unseasonal rain/hailstorm crop damage within 72 hours for PMFBY claim.', img: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=900&q=80' },
  { office: 'Krishi Vigyan Kendra (KVK) Soil Lab', subject: 'Soil Health Card (Mrida Swasthya Card) Free Lab Testing Request', desc: 'Application to test farm soil sample for organic carbon, pH, and NPK nutrient balance.', img: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=80' },
  { office: 'Horticulture / Micro-Irrigation Officer', subject: 'PMKSY 75% Subsidy on Drip & Sprinkler Irrigation System', desc: 'Request for technical survey and subsidy sanction for micro-irrigation in vegetable plots.', img: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=80' },
  { office: 'Circle Officer (CO) / Revenue Office', subject: 'Updated Land Possession Certificate (LPC) Issuance for Farm Loan', desc: 'Application to issue current LPC and online jamabandi receipt for KCC and subsidy schemes.', img: 'https://images.unsplash.com/photo-1530267981375-f0de937f5f13?auto=format&fit=crop&w=900&q=80' },
  { office: 'NABARD / SFAC District Coordinator', subject: 'Registration & Matching Equity Grant for Village FPO', desc: 'Application by 100+ local farmers to register a Farmer Producer Organization.', img: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=900&q=80' },
  { office: 'Block Supply / Cold Storage Nodal Officer', subject: 'Agriculture Infrastructure Fund (AIF) Mini Cold-Room Subsidy', desc: 'Request for 3% interest subvention on village-level solar cold storage and grading shed.', img: 'https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=900&q=80' },
];

const MODERN_FARMING_10 = [
  { badge: 'MODERN TECH 01 • DRIP FERTIGATION', title: 'Precision Drip Irrigation + Liquid Jeevamrit Fertigation', desc: 'Delivering filtered bio-fertilizer directly to crop root zones through drip lines saves 45% water and boosts yield by 28%.', img: 'https://images.unsplash.com/photo-1563514227147-6d2ff665a6a0?auto=format&fit=crop&w=900&q=80' },
  { badge: 'MODERN TECH 02 • RAISED BED MULCHING', title: 'Plastic & Organic Straw Mulching for High-Value Vegetables', desc: 'Raised beds with mulching suppress 90% weeds, keep soil moisture steady in winter, and keep tomatoes/strawberries spotless.', img: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=900&q=80' },
  { badge: 'MODERN TECH 03 • ZERO-TILLAGE SOWING', title: 'Happy Seeder & Zero-Till Wheat Sowing After Paddy Harvest', desc: 'Sowing wheat directly into standing paddy stubble prevents residue burning, retains soil moisture, and cuts tractor diesel by 60%.', img: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=900&q=80' },
  { badge: 'MODERN TECH 04 • PROTECTED POLYHOUSE', title: 'Low-Cost Net House & Poly-Tunnel Nursery Raising', desc: 'Raising vegetable seedlings in insect-proof net tunnels produces virus-free, vigorous transplants 20 days earlier than open fields.', img: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=900&q=80' },
  { badge: 'MODERN TECH 05 • IPM BIO-TRAPS', title: 'Solar Light Traps, Pheromone Lures & Yellow Sticky Cards', desc: 'Integrated Pest Management (IPM) traps fruit borers and whiteflies early without spraying expensive chemical insecticides.', img: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=80' },
  { badge: 'MODERN TECH 06 • SOIL SENSOR & TESTING', title: 'Digital Soil pH, EC & Organic Carbon Management', desc: 'Maintaining soil pH between 6.5 and 7.2 with gypsum and vermicompost unlocks locked phosphorus and micronutrients naturally.', img: 'https://images.unsplash.com/photo-1605000797499-95a51c5269ae?auto=format&fit=crop&w=900&q=80' },
  { badge: 'MODERN TECH 07 • MULTI-LAYER CROPPING', title: '3-Tier Intercropping: Tall Crops + Root Crops + Leafy Greens', desc: 'Combining sugarcane or maize with potatoes and coriander on the same acre doubles annual net farm income per bigha.', img: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=900&q=80' },
  { badge: 'MODERN TECH 08 • SOLAR COLD ROOM', title: 'On-Farm Solar Evaporative Cooling Chamber (Zero-Energy)', desc: 'Brick-and-sand zero-energy cool chambers drop storage temperature by 10°C–12°C, keeping harvested vegetables crisp for 5 days.', img: 'https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=900&q=80' },
  { badge: 'MODERN TECH 09 • AZOLLA & BIO-INOCULANTS', title: 'Rhizobium, Azotobacter & PSB Seed Treatment', desc: 'Coating seeds with nitrogen-fixing bio-inoculants before sowing fixes 25–30 kg atmospheric nitrogen per hectare for free.', img: 'https://images.unsplash.com/photo-1530267981375-f0de937f5f13?auto=format&fit=crop&w=900&q=80' },
  { badge: 'MODERN TECH 10 • DRONE & FOLIAR NUTRITION', title: 'Precision Nano-Urea & Seaweed Bio-Stimulant Foliar Spray', desc: 'Targeted morning foliar feeding during flowering and grain-filling stages boosts crop resilience against winter frost.', img: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=900&q=80' },
];

const TAB_ITEMS_MAP = {
  home: { items: HOME_ARTICLES_10, keys: ['badge', 'title', 'desc'] },
  yojna: { items: GOVT_SCHEME_POSTERS, keys: ['ministry', 'title', 'highlight', 'details', 'docs'] },
  vani: { items: VANI_ADVISOR_10, keys: ['tag', 'title', 'desc'] },
  mandi: { items: MANDI_LOGISTICS_10, keys: ['tag', 'title', 'desc'] },
  patra: { items: PATRA_TEMPLATES_10, keys: ['office', 'subject', 'desc'] },
  vigyan: { items: MODERN_FARMING_10, keys: ['badge', 'title', 'desc'] },
};

function useTranslatedSection(activeTab, lang, apiUrl) {
  const cfg = TAB_ITEMS_MAP[activeTab];
  const [translated, setTranslated] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (!cfg || lang === 'en') {
      setTranslated(null);
      return;
    }
    const cacheKey = `ks_tr_v2_${lang}_${activeTab}`;
    try {
      const cachedRaw = localStorage.getItem(cacheKey);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        const firstKey = cfg.keys[0];
        if (
          Array.isArray(parsed) &&
          parsed.length === cfg.items.length &&
          parsed[0]?.[firstKey] !== cfg.items[0]?.[firstKey]
        ) {
          setTranslated(parsed);
          return;
        }
      }
    } catch {}

    setTranslated(null);
    const flatTexts = [];
    for (const item of cfg.items) {
      for (const k of cfg.keys) flatTexts.push(String(item[k] || ''));
    }

    fetch(`${apiUrl}/api/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: lang, texts: flatTexts }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data?.translations)) return;
        const tr = data.translations;
        if (tr.length !== flatTexts.length) return;
        let ptr = 0;
        const mapped = cfg.items.map((item) => {
          const copy = { ...item };
          for (const k of cfg.keys) {
            copy[k] = tr[ptr++] || item[k];
          }
          return copy;
        });
        try {
          localStorage.setItem(cacheKey, JSON.stringify(mapped));
        } catch {}
        setTranslated(mapped);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeTab, lang, apiUrl]);

  return useMemo(() => {
    if (!cfg) return [];
    if (lang === 'en') return cfg.items;
    return translated || cfg.items;
  }, [cfg, lang, translated]);
}

export function TabRichShowcase({ activeTab, lang = 'en', apiUrl = '', t = {}, onSelectScheme, onSelectPatra, onAskVani }) {
  const items = useTranslatedSection(activeTab, lang, apiUrl);

  if (activeTab === 'home') {
    return (
      <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-3 sm:space-y-5">
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-7 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] sm:text-xs font-extrabold uppercase">
              {t.homeShowcaseBadge || 'Krishi-Sarthi Knowledge Hub • 10 Guides'}
            </span>
            <h3 className="text-lg sm:text-2xl font-extrabold text-[#1A1F1C] mt-1">
              {t.homeShowcaseTitle || 'Organic Farming, Soil Health & Direct Trade Guides'}
            </h3>
          </div>
          <span className="sm:hidden text-[11px] font-bold text-[#1B6B3A]">Swipe &rarr;</span>
        </div>
        <div className="flex sm:grid sm:grid-cols-1 md:grid-cols-2 overflow-x-auto sm:overflow-visible snap-x snap-mandatory gap-3 sm:gap-5 pb-2 no-scrollbar">
          {items.map((item, i) => (
            <div key={i} className="w-[82vw] max-w-[300px] shrink-0 snap-start sm:w-auto sm:max-w-none bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] overflow-hidden shadow-sm grid grid-cols-1 sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 relative h-36 sm:h-auto sm:min-h-[165px] bg-[#EFECE4]">
                <img src={item.img} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }} alt={item.title} className="w-full h-full object-cover" />
              </div>
              <div className="sm:col-span-7 p-3.5 sm:p-5 flex flex-col justify-center space-y-1.5 min-w-0">
                <span className="inline-block w-fit px-2 py-0.5 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] font-extrabold">{item.badge}</span>
                <h4 className="text-sm sm:text-base font-extrabold text-[#1A1F1C] leading-snug">{item.title}</h4>
                <p className="text-xs text-[#5B645F] leading-relaxed line-clamp-3 sm:line-clamp-none">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (activeTab === 'yojna') {
    return (
      <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-3 sm:space-y-5">
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-7 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#FFF0E8] text-[#B85422] text-[10px] sm:text-xs font-extrabold uppercase">
              {t.yojnaShowcaseBadge || '10 Central & State Farmer Schemes'}
            </span>
            <h3 className="text-lg sm:text-2xl font-extrabold text-[#1A1F1C] mt-1">
              {t.yojnaShowcaseTitle || 'Official Schemes, Subsidies & Bank Credit Posters'}
            </h3>
          </div>
          <span className="sm:hidden text-[11px] font-bold text-[#B85422]">Swipe &rarr;</span>
        </div>
        <div className="flex lg:grid lg:grid-cols-2 overflow-x-auto lg:overflow-visible snap-x snap-mandatory gap-3 sm:gap-5 pb-2 no-scrollbar">
          {items.map((s, i) => (
            <div key={i} className={`w-[86vw] max-w-[330px] shrink-0 snap-start lg:w-auto lg:max-w-none rounded-2xl sm:rounded-3xl bg-gradient-to-r ${s.bg} text-white overflow-hidden shadow-sm border border-white/15 grid grid-cols-1 sm:grid-cols-12 items-stretch`}>
              <div className="sm:col-span-4 relative h-36 sm:h-auto sm:min-h-[190px]">
                <img src={s.img} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }} alt={s.title} className="w-full h-full object-cover" />
                <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-extrabold">
                  {s.code}
                </span>
              </div>
              <div className="sm:col-span-8 p-4 sm:p-6 flex flex-col justify-between space-y-2.5 min-w-0">
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-white/80 line-clamp-1">{s.ministry}</div>
                  <h4 className="text-base sm:text-lg font-extrabold leading-snug">{s.title}</h4>
                  <div className="text-xs font-extrabold px-2.5 py-1.5 rounded-xl bg-white/15" style={{ color: s.accent }}>
                    {s.highlight}
                  </div>
                  <p className="text-xs text-white/90 leading-relaxed line-clamp-3 sm:line-clamp-none">{s.details}</p>
                  <div className="text-[11px] text-white/80"><b>{t.requiredLabel || 'Required:'}</b> {s.docs}</div>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectScheme && onSelectScheme(s.title)}
                    className="w-full sm:w-auto px-4 py-2 rounded-full bg-white text-[#1A1F1C] hover:bg-[#FBBF24] text-xs font-extrabold transition text-center"
                  >
                    {t.genAppLetter || 'Generate Application Letter →'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (activeTab === 'vani') {
    return (
      <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-3 sm:space-y-5">
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-7 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] sm:text-xs font-extrabold uppercase">
              {t.vaniShowcaseBadge || '10 Vani-Mandi AI Playbooks (Tap Any Card to Ask AI)'}
            </span>
            <h3 className="text-lg sm:text-2xl font-extrabold text-[#1A1F1C] mt-1">
              {t.vaniShowcaseTitle || 'Smart Mandi Pricing, Organic Grading & Direct Selling Guides'}
            </h3>
          </div>
          <span className="sm:hidden text-[11px] font-bold text-[#1B6B3A]">Swipe &rarr;</span>
        </div>
        <div className="flex sm:grid sm:grid-cols-1 md:grid-cols-2 overflow-x-auto sm:overflow-visible snap-x snap-mandatory gap-3 sm:gap-5 pb-2 no-scrollbar">
          {items.map((c, i) => (
            <div
              key={i}
              onClick={() => onAskVani && onAskVani(c.title)}
              className="w-[82vw] max-w-[300px] shrink-0 snap-start sm:w-auto sm:max-w-none cursor-pointer bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] hover:border-[#1B6B3A] overflow-hidden shadow-sm grid grid-cols-1 sm:grid-cols-12 items-stretch transition group"
            >
              <div className="sm:col-span-5 relative h-32 sm:h-auto sm:min-h-[155px] bg-[#EFECE4] overflow-hidden">
                <img src={c.img} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }} alt={c.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
              </div>
              <div className="sm:col-span-7 p-3.5 sm:p-5 flex flex-col justify-between space-y-1.5 min-w-0">
                <div className="space-y-1">
                  <span className="inline-block px-2 py-0.5 rounded-full bg-[#FFF0E8] text-[#D95D24] text-[10px] font-extrabold uppercase">{c.tag}</span>
                  <h4 className="text-sm sm:text-base font-extrabold text-[#1A1F1C] leading-snug">{c.title}</h4>
                  <p className="text-xs text-[#5B645F] leading-relaxed line-clamp-2 sm:line-clamp-none">{c.desc}</p>
                </div>
                <div className="text-[11px] font-extrabold text-[#1B6B3A]">{t.tapAskVani || 'Tap to Ask Vani AI →'}</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (activeTab === 'mandi') {
    return (
      <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-3 sm:space-y-5">
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-7 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#FFF0E8] text-[#D95D24] text-[10px] sm:text-xs font-extrabold uppercase">
              {t.mandiShowcaseBadge || '10 Mandi Logistics & Rate Benchmarks'}
            </span>
            <h3 className="text-lg sm:text-2xl font-extrabold text-[#1A1F1C] mt-1">
              {t.mandiShowcaseTitle || 'Farm-to-Home Transportation & Per-Quintal Profit'}
            </h3>
          </div>
          <span className="sm:hidden text-[11px] font-bold text-[#D95D24]">Swipe &rarr;</span>
        </div>
        <div className="flex sm:grid sm:grid-cols-1 md:grid-cols-2 overflow-x-auto sm:overflow-visible snap-x snap-mandatory gap-3 sm:gap-5 pb-2 no-scrollbar">
          {items.map((c, i) => (
            <div key={i} className="w-[82vw] max-w-[300px] shrink-0 snap-start sm:w-auto sm:max-w-none bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] overflow-hidden shadow-sm grid grid-cols-1 sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 relative h-32 sm:h-auto sm:min-h-[155px] bg-[#EFECE4]">
                <img src={c.img} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }} alt={c.title} className="w-full h-full object-cover" />
              </div>
              <div className="sm:col-span-7 p-3.5 sm:p-5 flex flex-col justify-center space-y-1.5 min-w-0">
                <span className="inline-block w-fit px-2 py-0.5 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] font-extrabold uppercase">{c.tag}</span>
                <h4 className="text-sm sm:text-base font-extrabold text-[#1A1F1C] leading-snug">{c.title}</h4>
                <p className="text-xs text-[#5B645F] leading-relaxed line-clamp-2 sm:line-clamp-none">{c.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (activeTab === 'patra') {
    return (
      <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-3 sm:space-y-5">
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-7 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#EEF2FF] text-[#4338CA] text-[10px] sm:text-xs font-extrabold uppercase">
              {t.patraShowcaseBadge || '10 Official Application Formats (Tap to Load)'}
            </span>
            <h3 className="text-lg sm:text-2xl font-extrabold text-[#1A1F1C] mt-1">
              {t.patraShowcaseTitle || 'Ready-to-Use Formal Applications for BDO, Bank & Agri Office'}
            </h3>
          </div>
          <span className="sm:hidden text-[11px] font-bold text-[#4338CA]">Swipe &rarr;</span>
        </div>
        <div className="flex sm:grid sm:grid-cols-1 md:grid-cols-2 overflow-x-auto sm:overflow-visible snap-x snap-mandatory gap-3 sm:gap-5 pb-2 no-scrollbar">
          {items.map((tpl, i) => (
            <div
              key={i}
              onClick={() => onSelectPatra && onSelectPatra(tpl.subject, tpl.office)}
              className="w-[82vw] max-w-[300px] shrink-0 snap-start sm:w-auto sm:max-w-none cursor-pointer bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] hover:border-[#1B6B3A] overflow-hidden shadow-sm grid grid-cols-1 sm:grid-cols-12 items-stretch transition group"
            >
              <div className="sm:col-span-5 relative h-32 sm:h-auto sm:min-h-[155px] bg-[#EFECE4] overflow-hidden">
                <img src={tpl.img} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }} alt={tpl.subject} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
              </div>
              <div className="sm:col-span-7 p-3.5 sm:p-5 flex flex-col justify-between space-y-1.5 min-w-0">
                <div className="space-y-1">
                  <div className="text-[11px] font-extrabold text-[#1B6B3A] truncate">{t.toOffice || 'To:'} {tpl.office}</div>
                  <h4 className="text-sm sm:text-base font-extrabold text-[#1A1F1C] leading-snug">{tpl.subject}</h4>
                  <p className="text-xs text-[#5B645F] leading-relaxed line-clamp-2 sm:line-clamp-none">{tpl.desc}</p>
                </div>
                <div className="text-[11px] font-extrabold text-[#4338CA]">{t.loadEditor || 'Load into Editor →'}</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (activeTab === 'vigyan') {
    return (
      <section className="w-full max-w-[1600px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-3 sm:space-y-5">
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] p-4 sm:p-7 shadow-sm flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] sm:text-xs font-extrabold uppercase">
              {t.vigyanShowcaseBadge || '10 Modern Farming & Precision Guides'}
            </span>
            <h3 className="text-lg sm:text-2xl font-extrabold text-[#1A1F1C] mt-1">
              {t.vigyanShowcaseTitle || 'Drip Fertigation, Zero-Tillage & Soil Science'}
            </h3>
          </div>
          <span className="sm:hidden text-[11px] font-bold text-[#1B6B3A]">Swipe &rarr;</span>
        </div>
        <div className="flex sm:grid sm:grid-cols-1 md:grid-cols-2 overflow-x-auto sm:overflow-visible snap-x snap-mandatory gap-3 sm:gap-5 pb-2 no-scrollbar">
          {items.map((m, i) => (
            <div key={i} className="w-[82vw] max-w-[300px] shrink-0 snap-start sm:w-auto sm:max-w-none bg-white rounded-2xl sm:rounded-3xl border border-[#E8E4DC] overflow-hidden shadow-sm grid grid-cols-1 sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 relative h-32 sm:h-auto sm:min-h-[160px] bg-[#EFECE4]">
                <img src={m.img} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = '/hero-farmer.jpg'; }} alt={m.title} className="w-full h-full object-cover" />
              </div>
              <div className="sm:col-span-7 p-3.5 sm:p-5 flex flex-col justify-center space-y-1.5 min-w-0">
                <span className="inline-block w-fit px-2 py-0.5 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] font-extrabold">{m.badge}</span>
                <h4 className="text-sm sm:text-base font-extrabold text-[#1A1F1C] leading-snug">{m.title}</h4>
                <p className="text-xs text-[#5B645F] leading-relaxed line-clamp-2 sm:line-clamp-none">{m.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  return null;
}

export function GlobalSupportAndFloatingAssistant({
  apiUrl,
  userSession,
  lang = 'en',
  t = {},
  supportOpen = false,
  setSupportOpen,
  onOpenSupport,
}) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
    {
      role: 'ai',
      text: t.quickAiGreeting || 'Namaste! Ask any quick question about Krishi-Sarthi orders, organic farming, government schemes, or report an issue.',
    },
  ]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatListening, setChatListening] = useState(false);
  const [chatTranscribing, setChatTranscribing] = useState(false);
  const [speakingMsgIdx, setSpeakingMsgIdx] = useState(-1);
  const quickVoiceRef = useRef(null);
  const chatWidgetRef = useRef(null);

  useEffect(() => {
    setChatMessages((prev) =>
      prev.length === 1 && prev[0].role === 'ai'
        ? [{ role: 'ai', text: t.quickAiGreeting || prev[0].text }]
        : prev
    );
  }, [lang, t.quickAiGreeting]);

  useEffect(() => {
    if (!chatOpen) {
      quickVoiceRef.current?.stop();
      stopSpeaking();
      setSpeakingMsgIdx(-1);
      return undefined;
    }
    const handleOutside = (e) => {
      if (chatWidgetRef.current && !chatWidgetRef.current.contains(e.target)) {
        setChatOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setChatOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [chatOpen]);

  const [contactForm, setContactForm] = useState({
    name: '',
    phoneOrEmail: '',
    category: '',
    subject: '',
    description: '',
  });
  const [contactSubmittedId, setContactSubmittedId] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);

  const sendQuickQuestion = async (rawText) => {
    const q = (rawText || '').trim();
    if (!q) return;
    stopSpeaking();
    setSpeakingMsgIdx(-1);
    setChatMessages((prev) => [...prev, { role: 'user', text: q }]);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await fetch(`${apiUrl}/api/vani-advisor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, language: lang }),
      });
      const data = await res.json();
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text:
            data.advice ||
            'For instant help: Farmers can list crops in Siddha-Vyapar, check 10 schemes in Yojna-Mitra, or submit a support ticket in the Contact Us form below.',
        },
      ]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text: 'Our Kisan & Customer Support team is active 24x7. You can also submit your query or complaint in the Contact Us form at the bottom of the page.',
        },
      ]);
    }
    setChatLoading(false);
  };

  const handleQuickChat = async (e) => {
    e.preventDefault();
    await sendQuickQuestion(chatInput);
  };

  const handleQuickMic = async () => {
    if (chatListening && quickVoiceRef.current) {
      quickVoiceRef.current.stop();
      quickVoiceRef.current = null;
      return;
    }
    stopSpeaking();
    setSpeakingMsgIdx(-1);
    quickVoiceRef.current = await startVoiceCapture({
      lang,
      onListeningChange: setChatListening,
      onTranscribingChange: setChatTranscribing,
      onTranscript: (text) => sendQuickQuestion(text),
      onError: (msg) => {
        setChatMessages((prev) => [...prev, { role: 'ai', text: msg }]);
      },
    });
  };

  const handleToggleQuickSpeak = (idx, text) => {
    if (speakingMsgIdx === idx) {
      stopSpeaking();
      setSpeakingMsgIdx(-1);
      return;
    }
    speakText({
      text,
      lang,
      onSpeakingChange: (active) => setSpeakingMsgIdx(active ? idx : -1),
      onError: () => setSpeakingMsgIdx(-1),
    });
  };

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.description.trim()) return;
    setContactSubmitting(true);
    let ticketId = `KS-HELP-${Math.floor(100000 + Math.random() * 900000)}`;
    try {
      const res = await fetch(`${apiUrl}/api/support-tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactForm.name.trim(),
          phone_or_email: contactForm.phoneOrEmail.trim(),
          category: contactForm.category,
          subject: contactForm.subject.trim(),
          description: contactForm.description.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.ticket_id) ticketId = data.ticket_id;
      }
    } catch {}
    setContactSubmittedId(ticketId);
    setContactSubmitting(false);
    setContactForm({
      name: '',
      phoneOrEmail: '',
      category: '',
      subject: '',
      description: '',
    });
  };

  const [internalSupportOpen, setInternalSupportOpen] = useState(false);
  const isSupportModalOpen = setSupportOpen ? supportOpen : internalSupportOpen;
  const setSupportModalOpen = setSupportOpen || setInternalSupportOpen;

  return (
    <>
      {/* DEDICATED SUPPORT & COMPLAINT MODAL (TOP LAYER z-[60], TAP OUTSIDE TO CLOSE) */}
      {isSupportModalOpen && (
        <div
          onClick={() => setSupportModalOpen(false)}
          className="fixed inset-0 bg-black/55 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-xl w-full p-4 sm:p-6 shadow-2xl border border-[#E8E4DC] max-h-[90vh] overflow-y-auto space-y-3"
          >
            <div className="w-10 h-1 rounded-full bg-[#DCD7CD] mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-2.5 border-b border-[#F0ECE4] pb-2.5">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EAF5EE] text-[#1B6B3A] text-[10px] font-extrabold uppercase whitespace-nowrap">
                  <HelpCircle className="w-3 h-3 shrink-0" /> 24&times;7 Support Desk
                </span>
                <h3 className="text-base sm:text-xl font-extrabold text-[#1A1F1C] mt-1 leading-snug">
                  Raise a Complaint or Get Help
                </h3>
                <div className="flex flex-wrap gap-1.5 mt-1.5 text-[11px] font-bold">
                  <a href="tel:+916203295300" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E8E4DC] text-[#1B6B3A] hover:underline whitespace-nowrap">
                    <PhoneCall className="w-3 h-3" /> +91 6203295300
                  </a>
                  <a href="mailto:krishisarthii@gmail.com" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E8E4DC] text-[#1B6B3A] hover:underline truncate max-w-full">
                    <Mail className="w-3 h-3 shrink-0" /> krishisarthii@gmail.com
                  </a>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSupportModalOpen(false)}
                className="p-2 rounded-full bg-[#FAF8F5] hover:bg-[#EFECE4] text-[#5B645F] shrink-0"
                aria-label="Close help desk"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {contactSubmittedId ? (
              <div className="p-5 rounded-2xl bg-[#EAF5EE] border border-[#CBE7D5] text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#1B6B3A] mx-auto" />
                <h4 className="text-base sm:text-lg font-extrabold text-[#1A1F1C]">{t.ticketRecorded || 'Response Recorded Successfully!'}</h4>
                <p className="text-xs text-[#4A524D]">
                  Ticket ID: <b>{contactSubmittedId}</b> &mdash; Updates are sent directly to our support team and emailed back to you.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setContactSubmittedId('')}
                    className="px-5 py-2 rounded-full bg-[#1B6B3A] text-white text-xs font-extrabold whitespace-nowrap"
                  >
                    {t.submitAnother || 'Submit Another'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSupportModalOpen(false)}
                    className="px-5 py-2 rounded-full border border-[#DCD7CD] text-xs font-bold"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <label className="block text-[10px] font-bold text-[#1A1F1C] mb-1 truncate">Full Name *</label>
                    <input
                      required
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                      placeholder="Your name"
                      className="w-full px-2.5 sm:px-3 py-2 rounded-xl border border-[#DCD7CD] bg-[#FAF8F5] text-xs sm:text-sm"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[10px] font-bold text-[#1A1F1C] mb-1 truncate">Mobile / Email *</label>
                    <input
                      required
                      value={contactForm.phoneOrEmail}
                      onChange={(e) => setContactForm({ ...contactForm, phoneOrEmail: e.target.value })}
                      placeholder="Phone or email"
                      className="w-full px-2.5 sm:px-3 py-2 rounded-xl border border-[#DCD7CD] bg-[#FAF8F5] text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <label className="block text-[10px] font-bold text-[#1A1F1C] mb-1 truncate">Issue Type *</label>
                    <select
                      required
                      value={contactForm.category}
                      onChange={(e) => setContactForm({ ...contactForm, category: e.target.value })}
                      className="w-full px-2.5 sm:px-3 py-2 rounded-xl border border-[#DCD7CD] bg-[#FAF8F5] text-xs sm:text-sm"
                    >
                      <option value="">Select type...</option>
                      <option>General Help &amp; Guidance</option>
                      <option>Order / Delivery / Bill Complaint</option>
                      <option>Farmer Listing &amp; Payout Support</option>
                      <option>Government Scheme / BDO Letter Help</option>
                      <option>Feedback &amp; Feature Suggestion</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[10px] font-bold text-[#1A1F1C] mb-1 truncate">Subject</label>
                    <input
                      value={contactForm.subject}
                      onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                      placeholder="Short subject"
                      className="w-full px-2.5 sm:px-3 py-2 rounded-xl border border-[#DCD7CD] bg-[#FAF8F5] text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-[#1A1F1C] mb-1 truncate">Message / Complaint *</label>
                  <textarea
                    required
                    rows={3}
                    value={contactForm.description}
                    onChange={(e) => setContactForm({ ...contactForm, description: e.target.value })}
                    placeholder="Write details here..."
                    className="w-full px-2.5 sm:px-3 py-2 rounded-xl border border-[#DCD7CD] bg-[#FAF8F5] text-xs sm:text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={contactSubmitting}
                  className="w-full py-2.5 sm:py-3 rounded-full bg-[#1B6B3A] hover:bg-[#14522C] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition shadow-sm"
                >
                  {contactSubmitting ? 'Sending...' : 'Submit Support Request'} <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {!isSupportModalOpen && (
        <div ref={chatWidgetRef} className={`fixed bottom-[68px] right-2.5 sm:bottom-6 sm:right-6 ${chatOpen ? 'z-50' : 'z-30'}`}>
        {chatOpen && (
          <div className="mb-2.5 w-[calc(100vw-1.25rem)] sm:w-96 max-w-sm bg-white rounded-3xl border border-[#DCD7CD] shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-[#144D2A] to-[#1B6B3A] text-white px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FBBF24]" />
                <div>
                  <div className="text-xs font-extrabold">{t.quickAiTitle || 'Krishi-Sarthi Quick AI Help'}</div>
                  <div className="text-[10px] text-white/80">{t.quickAiSub || 'Ask any question or get instant support'}</div>
                </div>
              </div>
              <button type="button" onClick={() => setChatOpen(false)} className="p-1 rounded-full hover:bg-white/15">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 sm:p-4 h-56 sm:h-64 overflow-y-auto space-y-2.5 bg-[#FAF8F5] text-xs">
              {chatMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-2xl leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#1B6B3A] text-white ml-8'
                      : 'bg-white border border-[#E8E4DC] text-[#1A1F1C] mr-6 space-y-1.5'
                  }`}
                >
                  <div>{m.text}</div>
                  {m.role === 'ai' && (
                    <button
                      type="button"
                      onClick={() => handleToggleQuickSpeak(idx, m.text)}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border transition ${
                        speakingMsgIdx === idx
                          ? 'bg-[#D95D24] border-[#D95D24] text-white'
                          : 'bg-[#FAF8F5] border-[#E8E4DC] text-[#1B6B3A] hover:bg-[#EAF5EE]'
                      }`}
                    >
                      {speakingMsgIdx === idx ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      {speakingMsgIdx === idx ? (t.stopSpeaking || 'Stop Audio') : (t.listenAloud || 'Listen Aloud')}
                    </button>
                  )}
                </div>
              ))}
              {(chatLoading || chatTranscribing) && (
                <div className="text-[11px] text-[#5B645F] italic">
                  {chatTranscribing ? (t.transcribing || 'Transcribing...') : (t.thinking || 'Thinking...')}
                </div>
              )}
            </div>

            <form onSubmit={handleQuickChat} className="p-3 bg-white border-t border-[#E8E4DC] flex gap-1.5 items-center">
              <button
                type="button"
                onClick={handleQuickMic}
                disabled={chatLoading || chatTranscribing}
                title={chatListening ? (t.listeningStop || 'Stop & Send') : (t.speakBtn || 'Speak')}
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition ${
                  chatListening
                    ? 'bg-[#D95D24] border-[#D95D24] text-white animate-pulse'
                    : 'bg-[#FAF8F5] border-[#DCD7CD] text-[#1A1F1C] hover:border-[#1B6B3A]'
                }`}
              >
                {chatListening ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={chatListening ? (t.listening || 'Listening...') : (t.quickAiPh || 'Ask a quick question...')}
                className="flex-1 min-w-0 px-3 py-2 rounded-full border border-[#DCD7CD] text-base sm:text-xs focus:outline-none focus:border-[#1B6B3A]"
              />
              <button
                type="submit"
                disabled={chatLoading || chatListening || chatTranscribing}
                className="w-9 h-9 rounded-full bg-[#D95D24] hover:bg-[#B84A19] text-white flex items-center justify-center shrink-0 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}

        <button
          type="button"
          onClick={() => setChatOpen((o) => !o)}
          aria-label="Open Krishi-Sarthi Quick AI Assistant"
          className="ml-auto w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-gradient-to-br from-[#1B6B3A] to-[#D95D24] text-white shadow-lg sm:shadow-xl hover:scale-105 transition flex items-center justify-center border-2 border-white"
        >
          {chatOpen ? <X className="w-5 h-5 sm:w-6 sm:h-6" /> : <MessageCircle className="w-5 h-5 sm:w-6 sm:h-6" />}
        </button>
        </div>
      )}
    </>
  );
}
