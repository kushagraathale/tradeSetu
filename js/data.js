// TradeSetu sample data.
// Everything here is indicative sample data for the prototype: market figures are rounded
// approximations, and every importer is a fictional company. Swap in live sources
// (DGFT, ITC Trade Map, UN Comtrade, freight APIs) when wiring the real backend.
(function () {
  // ---------------------------------------------------------------- products (HS codes)
  // base: typical CIF price in USD/kg, cost: typical Indian production cost USD/kg,
  // incentive: RoDTEP/RoSCTL % of FOB, epc: Export Promotion Council that issues the RCMC.
  const PRODUCTS = [
    { id: "spices", hs: "0904", name: "Pepper & dried chilli", base: 3.4, cost: 2.86, incentive: 1.0, epc: "Spices Board", air: false, licence: "FSSAI licence" },
    { id: "basmati", hs: "1006.30", name: "Basmati rice", base: 1.22, cost: 1.02, incentive: 0.8, epc: "APEDA", air: false, licence: "FSSAI licence" },
    { id: "tees", hs: "6109", name: "Cotton T-shirts", base: 13.0, cost: 10.9, incentive: 6.0, epc: "AEPC", air: true, licence: null },
    { id: "pharma", hs: "3004", name: "Generic medicines", base: 36.0, cost: 29.5, incentive: 0.5, epc: "Pharmexcil", air: true, licence: "Drug manufacturing licence" },
    { id: "auto", hs: "8708", name: "Auto components", base: 7.8, cost: 6.5, incentive: 1.5, epc: "EEPC India", air: false, licence: null },
    { id: "shrimp", hs: "0306.17", name: "Frozen shrimp", base: 9.2, cost: 7.8, incentive: 2.5, epc: "MPEDA", air: false, licence: "EIC approval" },
    { id: "tea", hs: "0902", name: "Black tea", base: 4.6, cost: 3.85, incentive: 1.6, epc: "Tea Board", air: false, licence: "FSSAI licence" },
    { id: "textiles", hs: "6302", name: "Home textiles (bed & bath linen)", base: 8.5, cost: 7.1, incentive: 4.3, epc: "Texprocil", air: false, licence: null },
  ];

  // ---------------------------------------------------------------- countries
  // seaKm: sea distance from Nhava Sheva (JNPT); dir: which side of India the lane leaves from.
  // fta: India has a trade agreement in force or signed with this country.
  const COUNTRIES = {
    US: { name: "United States", flag: "🇺🇸", port: "New York / Newark", lat: 40.71, lng: -74.0, seaKm: 15400, dir: "west", fta: false, region: "North America" },
    AE: { name: "United Arab Emirates", flag: "🇦🇪", port: "Jebel Ali", lat: 25.2, lng: 55.27, seaKm: 1950, dir: "west", fta: "CEPA", region: "Middle East" },
    GB: { name: "United Kingdom", flag: "🇬🇧", port: "Felixstowe", lat: 51.51, lng: -0.13, seaKm: 11700, dir: "west", fta: "CETA", region: "Europe" },
    DE: { name: "Germany", flag: "🇩🇪", port: "Hamburg", lat: 53.55, lng: 9.99, seaKm: 12300, dir: "west", fta: false, region: "Europe" },
    NL: { name: "Netherlands", flag: "🇳🇱", port: "Rotterdam", lat: 51.92, lng: 4.48, seaKm: 11900, dir: "west", fta: false, region: "Europe" },
    SA: { name: "Saudi Arabia", flag: "🇸🇦", port: "Jeddah", lat: 21.49, lng: 39.19, seaKm: 3700, dir: "west", fta: false, region: "Middle East" },
    BD: { name: "Bangladesh", flag: "🇧🇩", port: "Chattogram", lat: 23.81, lng: 90.41, seaKm: 4700, dir: "east", fta: "SAFTA", region: "South Asia" },
    VN: { name: "Vietnam", flag: "🇻🇳", port: "Cat Lai (HCMC)", lat: 10.82, lng: 106.63, seaKm: 5400, dir: "east", fta: "AIFTA", region: "Southeast Asia" },
    JP: { name: "Japan", flag: "🇯🇵", port: "Tokyo", lat: 35.68, lng: 139.69, seaKm: 9800, dir: "east", fta: "CEPA", region: "East Asia" },
    AU: { name: "Australia", flag: "🇦🇺", port: "Sydney", lat: -33.87, lng: 151.21, seaKm: 11500, dir: "east", fta: "ECTA", region: "Oceania" },
    SG: { name: "Singapore", flag: "🇸🇬", port: "Singapore", lat: 1.35, lng: 103.82, seaKm: 4000, dir: "east", fta: "CECA", region: "Southeast Asia" },
    CA: { name: "Canada", flag: "🇨🇦", port: "Montreal", lat: 43.65, lng: -79.38, seaKm: 15900, dir: "west", fta: false, region: "North America" },
    FR: { name: "France", flag: "🇫🇷", port: "Le Havre", lat: 48.86, lng: 2.35, seaKm: 11500, dir: "west", fta: false, region: "Europe" },
    IT: { name: "Italy", flag: "🇮🇹", port: "Genoa", lat: 45.46, lng: 9.19, seaKm: 8800, dir: "west", fta: false, region: "Europe" },
    ZA: { name: "South Africa", flag: "🇿🇦", port: "Durban", lat: -29.86, lng: 31.02, seaKm: 7300, dir: "west", fta: false, region: "Africa" },
    NG: { name: "Nigeria", flag: "🇳🇬", port: "Lagos (Apapa)", lat: 6.52, lng: 3.38, seaKm: 11600, dir: "west", fta: false, region: "Africa" },
    KE: { name: "Kenya", flag: "🇰🇪", port: "Mombasa", lat: -1.29, lng: 36.82, seaKm: 4500, dir: "west", fta: false, region: "Africa" },
    BR: { name: "Brazil", flag: "🇧🇷", port: "Santos", lat: -23.55, lng: -46.63, seaKm: 14800, dir: "west", fta: false, region: "South America" },
    MY: { name: "Malaysia", flag: "🇲🇾", port: "Port Klang", lat: 3.14, lng: 101.69, seaKm: 3700, dir: "east", fta: "CECA", region: "Southeast Asia" },
    EG: { name: "Egypt", flag: "🇪🇬", port: "Alexandria", lat: 30.04, lng: 31.24, seaKm: 5800, dir: "west", fta: false, region: "Africa" },
    ID: { name: "Indonesia", flag: "🇮🇩", port: "Tanjung Priok", lat: -6.2, lng: 106.85, seaKm: 4700, dir: "east", fta: "AIFTA", region: "Southeast Asia" },
    ES: { name: "Spain", flag: "🇪🇸", port: "Valencia", lat: 39.47, lng: -0.38, seaKm: 8600, dir: "west", fta: false, region: "Europe" },
    MX: { name: "Mexico", flag: "🇲🇽", port: "Veracruz", lat: 19.43, lng: -99.13, seaKm: 17500, dir: "west", fta: false, region: "North America" },
  };

  // ---------------------------------------------------------------- market demand per product
  // [country, import value USD M/yr, 3-yr growth %, applied tariff %, India's share %, price factor]
  const MARKETS = {
    spices: [["US", 1180, 6.5, 0, 14, 1.12], ["AE", 310, 8.2, 0, 31, 0.98], ["GB", 260, 4.1, 0, 17, 1.1], ["DE", 340, 3.8, 0, 6, 1.09], ["NL", 210, 5.0, 0, 9, 1.05], ["SA", 190, 7.4, 5, 22, 1.0], ["MY", 230, 6.1, 0, 26, 0.95], ["VN", 160, 9.3, 0, 4, 0.88], ["BD", 240, 5.6, 0, 38, 0.86]],
    basmati: [["SA", 1450, 4.2, 0, 72, 1.04], ["AE", 690, 5.1, 0, 61, 1.0], ["US", 420, 6.8, 0, 68, 1.12], ["GB", 260, 3.4, 0, 55, 1.08], ["KE", 140, 11.2, 35, 44, 0.92], ["ZA", 120, 7.0, 0, 39, 0.95], ["NL", 110, 4.6, 0, 47, 1.06], ["CA", 130, 5.9, 0, 58, 1.1]],
    tees: [["US", 9200, 3.1, 16.5, 4, 1.15], ["DE", 3900, 1.8, 12, 5, 1.1], ["GB", 2600, 2.6, 0, 6, 1.12], ["FR", 2100, 2.0, 12, 4, 1.1], ["ES", 1800, 4.5, 12, 3, 1.05], ["AE", 690, 7.9, 0, 12, 0.95], ["AU", 980, 4.8, 0, 5, 1.08], ["CA", 1100, 2.9, 18, 3, 1.1], ["JP", 2400, 0.9, 0, 1, 1.14]],
    pharma: [["US", 62000, 5.2, 0, 6, 1.18], ["GB", 14500, 3.9, 0, 4, 1.08], ["NG", 980, 9.6, 5, 28, 0.82], ["ZA", 2100, 6.1, 0, 19, 0.88], ["KE", 640, 10.4, 0, 31, 0.8], ["BR", 7800, 4.4, 8, 3, 0.95], ["SA", 4200, 6.8, 0, 2, 1.04], ["AU", 6900, 3.5, 0, 2, 1.1], ["AE", 3100, 7.2, 0, 5, 1.02]],
    auto: [["US", 46000, 3.6, 2.5, 2, 1.1], ["DE", 38000, 1.9, 4.5, 1, 1.08], ["GB", 9800, 2.1, 0, 2, 1.05], ["IT", 8600, 2.4, 4.5, 2, 1.04], ["MX", 22000, 5.8, 0, 1, 0.98], ["BD", 640, 12.1, 10, 24, 0.85], ["AE", 2300, 6.6, 0, 6, 0.96], ["ID", 3100, 7.4, 5, 3, 0.92], ["NG", 1100, 8.2, 10, 9, 0.88]],
    shrimp: [["US", 6800, 2.2, 0, 38, 1.06], ["JP", 2300, 1.1, 0, 11, 1.18], ["VN", 1400, 6.8, 0, 22, 0.92], ["NL", 1050, 3.3, 12, 9, 1.08], ["ES", 1900, 1.5, 12, 6, 1.12], ["FR", 1300, 1.2, 12, 4, 1.14], ["GB", 980, 2.8, 0, 10, 1.1], ["AE", 390, 6.4, 0, 18, 0.98]],
    tea: [["AE", 420, 5.6, 0, 19, 1.0], ["US", 560, 3.1, 0, 7, 1.12], ["GB", 470, 0.8, 0, 13, 1.06], ["EG", 380, 4.4, 0, 6, 0.9], ["SA", 210, 5.2, 5, 9, 1.0], ["JP", 140, 2.1, 0, 5, 1.2], ["DE", 190, 1.6, 0, 8, 1.08], ["AU", 120, 2.7, 0, 9, 1.06]],
    textiles: [["US", 7200, 2.9, 6.7, 52, 1.1], ["GB", 1600, 2.2, 0, 21, 1.08], ["DE", 1900, 1.4, 12, 11, 1.07], ["AU", 840, 4.1, 0, 23, 1.06], ["FR", 1100, 1.7, 12, 9, 1.08], ["NL", 760, 2.3, 12, 13, 1.04], ["CA", 980, 2.6, 17, 17, 1.07], ["AE", 390, 6.9, 0, 15, 0.95], ["MX", 520, 5.3, 20, 6, 0.96]],
  };

  // ---------------------------------------------------------------- Indian gateways
  const PORTS = [
    { id: "JNPT", name: "Nhava Sheva (JNPT)", city: "Navi Mumbai", lat: 18.95, lng: 72.95, coast: "west", seaAdj: { west: 0, east: 0 }, extraDays: 0 },
    { id: "MUN", name: "Mundra", city: "Kutch, Gujarat", lat: 22.74, lng: 69.7, coast: "west", seaAdj: { west: -650, east: 900 }, extraDays: 0 },
    { id: "COK", name: "Cochin (Vallarpadam)", city: "Kochi", lat: 9.97, lng: 76.27, coast: "west", seaAdj: { west: 350, east: -1100 }, extraDays: 0 },
    { id: "MAA", name: "Chennai", city: "Chennai", lat: 13.1, lng: 80.3, coast: "east", seaAdj: { west: 2100, east: -2300 }, extraDays: 0 },
    { id: "VTZ", name: "Visakhapatnam", city: "Vizag", lat: 17.69, lng: 83.29, coast: "east", seaAdj: { west: 2600, east: -2100 }, extraDays: 0 },
    { id: "CCU", name: "Kolkata (Syama Prasad Mookerjee)", city: "Kolkata", lat: 22.54, lng: 88.31, coast: "east", seaAdj: { west: 3200, east: -2200 }, extraDays: 1.5 },
  ];
  const AIRPORTS = [
    { id: "DEL", name: "Delhi IGI air cargo", city: "Delhi", lat: 28.56, lng: 77.1 },
    { id: "BOM", name: "Mumbai CSMIA air cargo", city: "Mumbai", lat: 19.09, lng: 72.87 },
    { id: "BLR", name: "Bengaluru KIA air cargo", city: "Bengaluru", lat: 13.2, lng: 77.71 },
  ];
  // where the goods leave the factory
  const DISPATCH = [
    { id: "delhi", name: "Delhi NCR", lat: 28.61, lng: 77.21 },
    { id: "mumbai", name: "Mumbai", lat: 19.08, lng: 72.88 },
    { id: "ahmedabad", name: "Ahmedabad", lat: 23.02, lng: 72.57 },
    { id: "ludhiana", name: "Ludhiana", lat: 30.9, lng: 75.85 },
    { id: "tiruppur", name: "Tiruppur", lat: 11.11, lng: 77.34 },
    { id: "bengaluru", name: "Bengaluru", lat: 12.97, lng: 77.59 },
    { id: "chennai", name: "Chennai", lat: 13.08, lng: 80.27 },
    { id: "hyderabad", name: "Hyderabad", lat: 17.39, lng: 78.49 },
    { id: "kochi", name: "Kochi", lat: 9.93, lng: 76.27 },
    { id: "guntur", name: "Guntur", lat: 16.31, lng: 80.44 },
    { id: "kolkata", name: "Kolkata", lat: 22.57, lng: 88.36 },
  ];

  // ---------------------------------------------------------------- importers (all fictional)
  // [name, country, city, lat, lng, products, annual imports USD M, shipments/yr, verified, type, since, preferred payment]
  const RAW = [
    ["Hudson Pantry Imports", "US", "New York", 40.73, -73.99, ["spices", "tea"], 42, 64, true, "Distributor", 2009, "LC"],
    ["Pacific Basmati Traders", "US", "Los Angeles", 34.05, -118.24, ["basmati"], 28, 38, true, "Wholesaler", 2013, "Advance"],
    ["Lone Star Auto Parts Distributors", "US", "Houston", 29.76, -95.37, ["auto"], 96, 140, true, "Distributor", 2004, "LC"],
    ["Lakeshore Apparel Group", "US", "Chicago", 41.88, -87.63, ["tees", "textiles"], 61, 88, false, "Retail chain", 2016, "Escrow"],
    ["Evergreen Generics LLC", "US", "Newark", 40.74, -74.17, ["pharma"], 210, 120, true, "Distributor", 2007, "LC"],
    ["Gulf Coast Seafood Co.", "US", "Houston", 29.69, -95.2, ["shrimp"], 74, 96, true, "Processor", 2011, "LC"],
    ["Al Noor Foodstuff Trading", "AE", "Dubai", 25.27, 55.3, ["basmati", "spices", "tea"], 55, 150, true, "Wholesaler", 2002, "Advance"],
    ["Creek Textiles FZE", "AE", "Sharjah", 25.35, 55.42, ["tees", "textiles"], 18, 46, true, "Re-exporter", 2015, "Advance"],
    ["Desert Wheel Spares LLC", "AE", "Dubai", 25.12, 55.2, ["auto"], 23, 60, false, "Re-exporter", 2018, "Escrow"],
    ["Marina Pharma Distribution", "AE", "Dubai", 25.08, 55.14, ["pharma"], 39, 52, true, "Distributor", 2012, "LC"],
    ["Thames Spice Merchants", "GB", "London", 51.5, -0.08, ["spices", "tea"], 21, 40, true, "Wholesaler", 1998, "Advance"],
    ["Northern Threads Ltd", "GB", "Manchester", 53.48, -2.24, ["tees", "textiles"], 34, 58, true, "Brand", 2010, "Escrow"],
    ["Midlands Rice Co.", "GB", "Leicester", 52.64, -1.13, ["basmati"], 19, 30, false, "Packer", 2019, "LC"],
    ["Hanse Gewürz Import GmbH", "DE", "Hamburg", 53.55, 9.99, ["spices"], 27, 36, true, "Processor", 2001, "LC"],
    ["Rheinmotor Teile GmbH", "DE", "Frankfurt", 50.11, 8.68, ["auto"], 140, 110, true, "Manufacturer", 1995, "LC"],
    ["Elbe Textilhandel GmbH", "DE", "Hamburg", 53.57, 10.02, ["textiles", "tees"], 31, 44, false, "Wholesaler", 2014, "Escrow"],
    ["Maasvlakte Fresh & Frozen BV", "NL", "Rotterdam", 51.92, 4.48, ["shrimp", "spices"], 46, 70, true, "Distributor", 2006, "LC"],
    ["Red Sea Provisions Co.", "SA", "Jeddah", 21.49, 39.19, ["basmati", "spices"], 88, 160, true, "Wholesaler", 2003, "LC"],
    ["Najd Medical Supplies", "SA", "Riyadh", 24.71, 46.68, ["pharma"], 52, 48, true, "Distributor", 2010, "LC"],
    ["Buriganga Auto Traders", "BD", "Dhaka", 23.81, 90.41, ["auto"], 14, 72, false, "Wholesaler", 2017, "Advance"],
    ["Saigon Seafood Processing JSC", "VN", "Ho Chi Minh City", 10.82, 106.63, ["shrimp"], 33, 54, true, "Processor", 2012, "LC"],
    ["Kansai Ocean Foods K.K.", "JP", "Osaka", 34.69, 135.5, ["shrimp"], 58, 62, true, "Distributor", 1999, "LC"],
    ["Shibuya Leaf Tea Co.", "JP", "Tokyo", 35.66, 139.7, ["tea"], 9, 18, true, "Brand", 2008, "Advance"],
    ["Southern Cross Pantry Pty Ltd", "AU", "Sydney", -33.87, 151.21, ["spices", "basmati"], 16, 34, true, "Wholesaler", 2011, "Advance"],
    ["Yarra Home Linen Pty Ltd", "AU", "Melbourne", -37.81, 144.96, ["textiles"], 12, 22, false, "Retail chain", 2020, "Escrow"],
    ["Straits Commodity Hub Pte Ltd", "SG", "Singapore", 1.29, 103.85, ["spices", "tea", "basmati"], 37, 90, true, "Trader", 2005, "LC"],
    ["Maple Spice House Inc.", "CA", "Toronto", 43.65, -79.38, ["spices", "basmati"], 13, 26, true, "Wholesaler", 2014, "Advance"],
    ["Coastline Apparel Imports", "CA", "Vancouver", 49.28, -123.12, ["tees"], 22, 31, false, "Brand", 2018, "Escrow"],
    ["Comptoir Lumière SARL", "FR", "Paris", 48.86, 2.35, ["textiles", "tea"], 11, 19, true, "Retail chain", 2012, "Escrow"],
    ["Port Phocée Marée", "FR", "Marseille", 43.3, 5.37, ["shrimp"], 24, 41, true, "Distributor", 2007, "LC"],
    ["Lombarda Ricambi SpA", "IT", "Milan", 45.46, 9.19, ["auto"], 48, 57, true, "Distributor", 2000, "LC"],
    ["Zulu Coast Wholesalers", "ZA", "Durban", -29.86, 31.02, ["basmati", "spices"], 17, 42, true, "Wholesaler", 2009, "Advance"],
    ["Highveld Pharma (Pty) Ltd", "ZA", "Johannesburg", -26.2, 28.05, ["pharma"], 44, 39, true, "Distributor", 2006, "LC"],
    ["Eko Health Distributors Ltd", "NG", "Lagos", 6.52, 3.38, ["pharma"], 26, 44, false, "Distributor", 2016, "LC"],
    ["Lagoon Motor Parts Ltd", "NG", "Lagos", 6.45, 3.4, ["auto"], 15, 50, false, "Wholesaler", 2015, "Advance"],
    ["Tsavo Pharma Kenya Ltd", "KE", "Nairobi", -1.29, 36.82, ["pharma"], 19, 33, true, "Distributor", 2013, "LC"],
    ["Mombasa Grain & Spice Ltd", "KE", "Mombasa", -4.04, 39.67, ["basmati", "spices"], 12, 37, true, "Wholesaler", 2010, "Advance"],
    ["Paulista Farmacêutica Importadora", "BR", "São Paulo", -23.55, -46.63, ["pharma"], 63, 28, true, "Distributor", 2008, "LC"],
    ["Klang Valley Spices Sdn Bhd", "MY", "Kuala Lumpur", 3.14, 101.69, ["spices"], 14, 40, true, "Processor", 2011, "Advance"],
    ["Nile Delta Tea Importers", "EG", "Cairo", 30.04, 31.24, ["tea"], 21, 35, false, "Packer", 2012, "LC"],
    ["Nusantara Auto Komponen PT", "ID", "Jakarta", -6.2, 106.85, ["auto"], 29, 45, true, "Manufacturer", 2009, "LC"],
    ["Levante Mariscos SL", "ES", "Valencia", 39.47, -0.38, ["shrimp"], 31, 47, true, "Distributor", 2004, "LC"],
    ["Azteca Textil Importaciones", "MX", "Mexico City", 19.43, -99.13, ["tees", "textiles"], 16, 24, false, "Wholesaler", 2019, "Escrow"],
  ];

  const FIRST = ["Sarah", "Omar", "James", "Lena", "Daniel", "Fatima", "Kenji", "Amelia", "Luca", "Thandi", "Chidi", "Wanjiru", "Rafael", "Aisha", "Pieter", "Mei", "Carlos", "Hana", "Noah", "Sofia", "Yusuf", "Ines"];
  const LAST = ["Collins", "Haddad", "Turner", "Vogel", "Reyes", "Rahman", "Sato", "Clarke", "Bianchi", "Nkosi", "Okafor", "Mwangi", "Souza", "Karim", "de Vries", "Tan", "Méndez", "Ito", "Brooks", "Rossi", "Aziz", "Moreau"];
  const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  const IMPORTERS = RAW.map((r, i) => {
    const [name, cc, city, lat, lng, products, importM, shipments, verified, type, since, pay] = r;
    const domain = slug(name).split("-").slice(0, 2).join("") + ".example";
    const first = FIRST[(i * 7) % FIRST.length], last = LAST[(i * 5 + 3) % LAST.length];
    const score = Math.min(98, Math.round(58 + (verified ? 18 : 0) + Math.min(14, importM / 8) + Math.min(8, (2026 - since) / 3)));
    const reply = verified ? 1 + (i % 3) : 3 + (i % 4);
    const hist = [];
    for (let m = 0; m < 12; m++) hist.push(Math.max(1, Math.round((shipments / 12) * (0.7 + 0.6 * Math.abs(Math.sin(i * 1.7 + m * 0.9))))));
    return {
      id: slug(name), name, cc, city, lat, lng, products, importM, shipments, verified, type, since, pay, score, reply, hist,
      contact: { name: `${first} ${last}`, role: ["Head of Procurement", "Sourcing Manager", "Import Director", "Category Buyer"][i % 4], email: `sourcing@${domain}`, phone: "+" + ["1", "971", "44", "49", "31", "966", "880", "84", "81", "61", "65", "1", "33", "39", "27", "234", "254", "55", "60", "20", "62", "34", "52"][Object.keys(COUNTRIES).indexOf(cc)] + " ••• ••• " + String(1000 + ((i * 377) % 9000)) },
      indianSuppliers: 2 + (i % 6),
      moq: { spices: "5 t", basmati: "25 t", tees: "3,000 pcs", pharma: "1 batch", auto: "2,000 pcs", shrimp: "1 × 40ft reefer", tea: "4 t", textiles: "2,500 pcs" }[products[0]],
    };
  });

  const EPCS = ["Spices Board", "APEDA", "AEPC", "Pharmexcil", "EEPC India", "MPEDA", "Tea Board", "Texprocil", "FIEO"];
  const BANKS = ["State Bank of India", "HDFC Bank", "ICICI Bank", "Axis Bank", "Bank of Baroda", "Kotak Mahindra Bank", "Punjab National Bank", "Yes Bank"];
  const STATES = { "07": "Delhi", "27": "Maharashtra", "24": "Gujarat", "03": "Punjab", "33": "Tamil Nadu", "29": "Karnataka", "36": "Telangana", "32": "Kerala", "37": "Andhra Pradesh", "19": "West Bengal", "09": "Uttar Pradesh", "08": "Rajasthan" };

  window.TS_DATA = { PRODUCTS, COUNTRIES, MARKETS, PORTS, AIRPORTS, DISPATCH, IMPORTERS, EPCS, BANKS, STATES };
})();
