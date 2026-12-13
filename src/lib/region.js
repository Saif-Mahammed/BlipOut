import { useShop } from "@/context/ShopContext";

const R = {
  te: { lang: "te", badge: "Our neighborhood", label: "For everyone", greet: "Welcome", words: ["Local stores, close to home", "Nearby and easy to reach", "Open now", "Find a street cart nearby", "Welcome — shop locally", "Fresh products, close by"], community: "Local neighborhood updates" },
  ta: { lang: "ta", badge: "Namma theru", label: "Ellarukkum", greet: "Vaanga", words: ["Namma theru, namma kadai", "Pakkathula dhaan irukku", "Ippo open", "Vandi enga irukku paarunga", "Vaanga, vaangunga", "Romba fresh, romba pakkam"], community: "Namma theru talk" },
  kn: { lang: "kn", badge: "Namma ooru", label: "Ellarigu", greet: "Banni", words: ["Namma beedi, namma angadi", "Hattirane ide", "Eega open", "Gaadi elli ide nodi", "Banni, kolli", "Tumba fresh, tumba hattira"], community: "Namma ooru talk" },
  ml: { lang: "ml", badge: "Nammude naadu", label: "Ellavarkkum", greet: "Varoo", words: ["Nammude theruvu, nammude kada", "Aduthu thanne undu", "Ippo open aanu", "Thattukada evide ennu nokku", "Varoo, vaangoo", "Nalla fresh, nalla aduthu"], community: "Nammude naadu talk" },
  mr: { lang: "mr", badge: "Aapli galli", label: "Sarvansathi", greet: "Ya", words: ["Aapli galli, aapli dukaan", "Jawalach aahe", "Aata open", "Gaadi kuthe aahe bagha", "Ya, ghya", "Ekdum fresh, ekdum jawal"], community: "Aapli galli talk" },
  bn: { lang: "bn", badge: "Amader para", label: "Sobar jonno", greet: "Esho", words: ["Amader para, amader dokan", "Kachhei ache", "Ekhon khola", "Thela kothay dekho", "Esho, kino", "Khub fresh, khub kachhe"], community: "Amader para talk" },
  hi: { lang: "hi", badge: "Apni gali", label: "Sabke liye", greet: "Aaiye", words: ["Apni gali, apni dukaan", "Bas paas mein hai", "Abhi khula hai", "Thela kahan hai, dekho", "Aao, le jao", "Ekdum fresh, ekdum paas"], community: "Apni gali talk" },
};

const CITIES = [
  ["Hyderabad", 17.38, 78.48, "te"], ["Visakhapatnam", 17.68, 83.21, "te"], ["Vijayawada", 16.5, 80.64, "te"], ["Warangal", 17.97, 79.59, "te"], ["Tirupati", 13.63, 79.42, "te"],
  ["Chennai", 13.08, 80.27, "ta"], ["Coimbatore", 11.0, 76.96, "ta"], ["Madurai", 9.93, 78.12, "ta"],
  ["Bengaluru", 12.97, 77.59, "kn"], ["Mysuru", 12.3, 76.64, "kn"], ["Hubballi", 15.36, 75.12, "kn"],
  ["Kochi", 9.93, 76.27, "ml"], ["Thiruvananthapuram", 8.52, 76.94, "ml"], ["Kozhikode", 11.26, 75.78, "ml"],
  ["Mumbai", 19.07, 72.88, "mr"], ["Pune", 18.52, 73.86, "mr"], ["Nagpur", 21.15, 79.09, "mr"],
  ["Kolkata", 22.57, 88.36, "bn"],
  ["Delhi", 28.61, 77.21, "hi"], ["Lucknow", 26.85, 80.95, "hi"], ["Jaipur", 26.91, 75.79, "hi"], ["Bhopal", 23.26, 77.41, "hi"], ["Patna", 25.59, 85.14, "hi"],
];

export const regionFor = (loc) => {
  if (loc?.lat == null) return { ...R.te, city: null };
  let best = null, d = Infinity;
  CITIES.forEach((c) => { const x = (c[1] - loc.lat) ** 2 + ((c[2] - loc.lng) * Math.cos((loc.lat * Math.PI) / 180)) ** 2; if (x < d) { d = x; best = c; } });
  const km = Math.sqrt(d) * 111;
  return km < 250 ? { ...R[best[3]], city: best[0] } : { ...R.hi, city: null };
};

export const useRegion = () => regionFor(useShop()?.location);
