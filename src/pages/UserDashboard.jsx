import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getDistance } from "geolib";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useClerk, useUser } from "@/lib/auth";
import { useNavigate } from "react-router-dom";
import { APP_NAME, ROUTES, STORAGE_KEYS } from "@/lib/app-config";
import {
  getBackendHealth,
  getOrders as getBackendOrders,
  getPublicProducts,
  getPublicStores,
  getSessionProfile,
  getSessionBootstrap,
  getWalletSummary,
  createOrder as createBackendOrder,
  updateSessionProfile,
} from "@/lib/api";
import {
  DEMO_LINKED_STORE_ID,
  DEMO_SYNC_EVENT,
  getDemoPastOrders,
  getDemoScheduledOrders,
  getDemoStoreInventory,
  getDemoStoreSettings,
  getDemoStoreOrders,
  getDemoUserProfile,
  getDemoWalletBalance,
  initializeInvestorDemoState,
  setDemoPastOrders,
  setDemoScheduledOrders,
  setDemoStoreOrders,
  setDemoUserProfile,
  setDemoWalletBalance,
} from "@/lib/demo-state";

// Improved iconography and UI elements
import {
  Sun,
  Moon,
  Bell,
  User,
  Store,
  ShoppingBag,
  Clock,
  MapPin,
  Star,
  Filter,
  ChevronRight,
  ChevronLeft,
  Send,
  Search,
  ShoppingCart,
  Eye,
  Settings,
  Heart,
  Package,
  X,
  Menu,
  Home,
  Calendar,
  Sparkles,
  FileText,
  ArrowRight,
  Zap,
  MessageSquare,
  ChevronDown,
  Loader,
  Calendar as CalendarIcon,
  PlusCircle,
  Share,
  Truck,
  ShieldCheck,
  Bookmark,
  Check,
  HelpCircle,
  Info,
  RefreshCw,
  HeartPulse,
  LogOut,
  Coffee,
  Shirt,
  Cpu,
  Smartphone,
  ShoppingBasket,
  Mail,
  Pencil,
  ThumbsUp,
  Trash2,
} from "lucide-react";

// Fix for Leaflet marker icon issue
import icon from "leaflet/dist/images/marker-icon.png";
import iconShadow from "leaflet/dist/images/marker-shadow.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";

// Create a custom store marker icon
const createStoreIcon = (storeType) => {
  const iconMap = {
    grocery: "https://cdn-icons-png.flaticon.com/128/3724/3724763.png",
    restaurant: "https://cdn-icons-png.flaticon.com/128/2424/2424940.png",
    fashion: "https://cdn-icons-png.flaticon.com/128/2331/2331970.png",
    electronics: "https://cdn-icons-png.flaticon.com/128/3659/3659899.png",
    beauty: "https://cdn-icons-png.flaticon.com/128/1005/1005769.png",
    health: "https://cdn-icons-png.flaticon.com/128/2376/2376100.png",
  };

  return L.icon({
    iconUrl: iconMap[storeType] || icon,
    shadowUrl: iconShadow,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32],
  });
};

// Fix Leaflet default icon
let DefaultIcon = L.icon({
  iconUrl: icon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
  shadowSize: [41, 41],
});

L.Marker.prototype.options.icon = DefaultIcon;

// Leaflet map recenter component
const SetViewOnChange = ({ center }) => {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.setView(center, map.getZoom(), { animate: false });
    }
  }, [center, map]);
  return null;
};

const getSeededPlaceholderImage = (seed, width = 900, height = 700) =>
  `https://picsum.photos/seed/${encodeURIComponent(seed)}/${width}/${height}`;

const withUnsplashParams = (url) => {
  if (!url) {
    return url;
  }

  if (!url.includes("images.unsplash.com")) {
    return url;
  }

  const fallbackSeed = url.split("/photo-")[1]?.split("?")[0] || url;
  return getSeededPlaceholderImage(fallbackSeed, 1200, 900);
};

const handleCardImageError = (event, seed) => {
  const fallbackUrl = getSeededPlaceholderImage(seed);
  if (event.currentTarget.src !== fallbackUrl) {
    event.currentTarget.src = fallbackUrl;
  }
};

const readStoredJson = (key, fallback) => {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeStoredJson = (key, value) => {
  if (typeof window !== "undefined") {
    localStorage.setItem(key, JSON.stringify(value));
  }
};

// Enhanced weather data with real-time simulated conditions
const weatherData = {
  cloudy: {
    condition: "Cloudy",
    temperature: "24°C",
    windSpeed: "15 km/h",
    visibility: "Good",
  },
  rainy: {
    condition: "Light Rain",
    temperature: "22°C",
    windSpeed: "18 km/h",
    visibility: "Moderate",
  },
  sunny: {
    condition: "Sunny",
    temperature: "28°C",
    windSpeed: "10 km/h",
    visibility: "Excellent",
  },
  windy: {
    condition: "Windy",
    temperature: "25°C",
    windSpeed: "30 km/h",
    visibility: "Good",
  },
  foggy: {
    condition: "Foggy",
    temperature: "21°C",
    windSpeed: "8 km/h",
    visibility: "Poor",
  },
  stormy: {
    condition: "Thunderstorms",
    temperature: "20°C",
    windSpeed: "35 km/h",
    visibility: "Poor",
  },
};

// Sample store listings with more details and types
const baseStoreListings = [
  {
    id: 1,
    name: "Fresh Basket Market",
    location: { latitude: 13.6347, longitude: 79.4212 },
    openStatus: 85,
    eta: "4 min",
    rating: 4.8,
    priceRange: "₹₹",
    range: "1.2 km",
    distance: 1.2,
    specialization: "Fresh produce, organic foods",
    storeType: "grocery",
    openHours: "8:00 AM - 9:00 PM",
    delivery: "Available",
    paymentOptions: "Cash, Card, UPI",
    model: "Supermarket",
    description:
      "Family-owned supermarket with a wide range of fresh produce and groceries.",
    ownerDashboardLinked: true,
    owner: "Raj Kumar",
    ownerRating: 4.7,
    businessYears: 7,
    maintenanceStatus: "Excellent",
    imageUrl: "https://cdn-icons-png.flaticon.com/128/3724/3724763.png",
    popularFor: "Fresh vegetables",
    discounts: ["20% off on fruits", "Buy 1 Get 1 on dairy"],
    weatherCondition: weatherData.sunny,
    availableTimes: ["08:00-21:00"],
    offers: "10% off for new customers",
    products: [
      {
        id: 101,
        name: "Fresh Organic Apples",
        price: "₹180/kg",
        category: "Fruits",
        image: "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6",
      },
      {
        id: 102,
        name: "Premium Basmati Rice",
        price: "₹110/kg",
        category: "Grains",
        image: "https://images.unsplash.com/photo-1586201375761-83865001e31c",
      },
      {
        id: 103,
        name: "Farm Fresh Eggs",
        price: "₹80/dozen",
        category: "Dairy",
        image: "https://picsum.photos/seed/blipout-eggs/640/640",
      },
      {
        id: 104,
        name: "Organic Tomatoes",
        price: "₹60/kg",
        category: "Vegetables",
        image: "https://images.unsplash.com/photo-1524593166156-312f362cada0",
      },
      {
        id: 105,
        name: "Fresh Milk",
        price: "₹65/liter",
        category: "Dairy",
        image: "https://images.unsplash.com/photo-1563636619-e9143da7973b",
      },
      {
        id: 106,
        name: "Organic Spinach",
        price: "₹40/bunch",
        category: "Vegetables",
        image: "https://images.unsplash.com/photo-1576045057995-568f588f82fb",
      },
      {
        id: 107,
        name: "Whole Wheat Bread",
        price: "₹45/loaf",
        category: "Bakery",
        image: "https://images.unsplash.com/photo-1589367920969-ab8e050bbb04",
      },
      {
        id: 108,
        name: "Artisanal Cheese Selection",
        price: "₹350/pack",
        category: "Dairy",
        image: "https://images.unsplash.com/photo-1610725663727-08072dd87688",
      },
      {
        id: 109,
        name: "Cold-Pressed Coconut Oil",
        price: "₹290/bottle",
        category: "Oils",
        image: "https://images.unsplash.com/photo-1630438994394-bb35174adb40",
      },
      {
        id: 110,
        name: "Organic Honey",
        price: "₹210/jar",
        category: "Condiments",
        image: "https://images.unsplash.com/photo-1587049352851-8d4e89133924",
      },
      {
        id: 111,
        name: "Quinoa",
        price: "₹180/500g",
        category: "Grains",
        image:
          "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80",
      },
      {
        id: 112,
        name: "Assorted Organic Nuts",
        price: "₹420/box",
        category: "Dry Fruits",
        image: "https://images.unsplash.com/photo-1567774809292-26808903ad0a",
      },
    ],
    reviews: [
      {
        user: "John D.",
        rating: 5,
        comment: "Fresh vegetables and great service!",
      },
      {
        user: "Emma S.",
        rating: 4,
        comment: "Good variety, slightly higher prices.",
      },
    ],
  },
  {
    id: 2,
    name: "Tech World Electronics",
    location: { latitude: 13.6379, longitude: 79.4321 },
    openStatus: 90,
    eta: "6 min",
    rating: 4.6,
    priceRange: "₹₹₹",
    range: "1.5 km",
    distance: 1.5,
    specialization: "Electronics, gadgets, accessories",
    storeType: "electronics",
    openHours: "10:00 AM - 8:00 PM",
    delivery: "Available (free over ₹5000)",
    paymentOptions: "Cash, Card, EMI, UPI",
    model: "Electronics Store",
    description:
      "One-stop shop for all your electronic needs with authorized service center.",
    owner: "Vishal Sharma",
    ownerRating: 4.9,
    businessYears: 12,
    maintenanceStatus: "Good",
    imageUrl: "https://cdn-icons-png.flaticon.com/128/3659/3659899.png",
    popularFor: "Mobile phones, laptops",
    discounts: ["EMI options available", "Extended warranty deals"],
    weatherCondition: weatherData.cloudy,
    availableTimes: ["10:00-20:00"],
    offers: "Free screen guard with every phone",
    products: [
      {
        id: 201,
        name: "Samsung Galaxy S25",
        price: "₹58,999",
        category: "Smartphones",
        image: "https://images.unsplash.com/photo-1598327105666-5b89351aff97",
      },
      {
        id: 202,
        name: "Apple MacBook Air",
        price: "₹92,900",
        category: "Laptops",
        image: "https://images.unsplash.com/photo-1517336714731-489689fd1ca8",
      },
      {
        id: 203,
        name: "Sony WH-1000XM5 Headphones",
        price: "₹24,990",
        category: "Audio",
        image: "https://images.unsplash.com/photo-1546435770-a3e426bf472b",
      },
      {
        id: 204,
        name: "Xiaomi Smart TV",
        price: "₹36,999",
        category: "TVs",
        image: "https://images.unsplash.com/photo-1593305841991-05c297ba4575",
      },
      {
        id: 205,
        name: "Logitech MX Master Mouse",
        price: "₹6,495",
        category: "Accessories",
        image: "https://images.unsplash.com/photo-1605773527852-c546a8584ea3",
      },
      {
        id: 206,
        name: "Apple iPad Pro",
        price: "₹79,990",
        category: "Tablets",
        image: "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0",
      },
      {
        id: 207,
        name: "Dell XPS 15 Laptop",
        price: "₹1,45,900",
        category: "Laptops",
        image: "https://images.unsplash.com/photo-1593642702749-b7d2a804fbcf",
      },
      {
        id: 208,
        name: "Apple Watch Series 9",
        price: "₹42,900",
        category: "Wearables",
        image: "https://images.unsplash.com/photo-1546868871-7041f2a55e12",
      },
      {
        id: 209,
        name: "Google Pixel 8 Pro",
        price: "₹76,999",
        category: "Smartphones",
        image: "https://images.unsplash.com/photo-1598965402089-741aedf42efd",
      },
      {
        id: 210,
        name: "Nintendo Switch OLED",
        price: "₹28,999",
        category: "Gaming",
        image: "https://images.unsplash.com/photo-1662997297683-8814e86f5585",
      },
      {
        id: 211,
        name: "Bose QuietComfort Earbuds",
        price: "₹21,990",
        category: "Audio",
        image: "https://images.unsplash.com/photo-1590658268037-1bb2b6538ef6",
      },
      {
        id: 212,
        name: "DJI Mini 4 Pro Drone",
        price: "₹86,900",
        category: "Cameras",
        image: "https://images.unsplash.com/photo-1506947411487-a56738267384",
      },
      {
        id: 213,
        name: "Canon EOS R5 Camera",
        price: "₹3,29,990",
        category: "Cameras",
        image: "https://images.unsplash.com/photo-1512790182412-b19e6d62bc39",
      },
      {
        id: 214,
        name: "Anker PowerCore+ Power Bank",
        price: "₹3,995",
        category: "Accessories",
        image: "https://images.unsplash.com/photo-1609091839311-d857398dad60",
      },
      {
        id: 215,
        name: "Samsung 49\" Curved Monitor",
        price: "₹89,999",
        category: "Monitors",
        image: "https://images.unsplash.com/photo-1616763355548-1b606f439f86",
      },
    ],
    reviews: [
      {
        user: "Robert B.",
        rating: 5,
        comment: "Amazing range of products and helpful staff!",
      },
      { user: "Jake T.", rating: 4, comment: "Good service but a bit pricey." },
    ],
  },
  {
    id: 3,
    name: "Spice Route Restaurant",
    location: { latitude: 13.642, longitude: 79.425 },
    openStatus: 78,
    eta: "5 min",
    rating: 4.9,
    priceRange: "₹₹",
    range: "1.0 km",
    distance: 1.0,
    specialization: "South Indian, North Indian, Chinese",
    storeType: "restaurant",
    openHours: "11:00 AM - 11:00 PM",
    delivery: "Available",
    paymentOptions: "Cash, Card, UPI",
    model: "Family Restaurant",
    description:
      "Authentic multi-cuisine restaurant with cozy ambiance and outdoor seating.",
    owner: "Priya Nair",
    ownerRating: 4.8,
    businessYears: 5,
    maintenanceStatus: "Excellent",
    imageUrl: "https://cdn-icons-png.flaticon.com/128/2424/2424940.png",
    popularFor: "Biryani, South Indian Thali",
    discounts: ["Happy hours 3-6 PM", "10% off on takeaway"],
    weatherCondition: weatherData.windy,
    availableTimes: ["11:00-23:00"],
    offers: "Free dessert on orders above ₹500",
    products: [
      {
        id: 301,
        name: "Hyderabadi Chicken Biryani",
        price: "₹280",
        category: "Main Course",
        image: "https://picsum.photos/seed/blipout-facewash/640/640",
      },
      {
        id: 302,
        name: "Masala Dosa",
        price: "₹120",
        category: "South Indian",
        image: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc",
      },
      {
        id: 303,
        name: "Butter Chicken",
        price: "₹320",
        category: "North Indian",
        image: "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398",
      },
      {
        id: 304,
        name: "Veg Thali",
        price: "₹220",
        category: "Combo Meals",
        image: getSeededPlaceholderImage("blipout-veg-thali"),
      },
      {
        id: 305,
        name: "Schezwan Noodles",
        price: "₹180",
        category: "Chinese",
        image: getSeededPlaceholderImage("blipout-schezwan-noodles"),
      },
      {
        id: 306,
        name: "Chole Bhature",
        price: "₹160",
        category: "North Indian",
        image: getSeededPlaceholderImage("blipout-chole-bhature"),
      },
      {
        id: 307,
        name: "Idli Sambar",
        price: "₹90",
        category: "South Indian",
        image: "https://images.unsplash.com/photo-1610192244261-3f33de3f55e4",
      },
      {
        id: 308,
        name: "Paneer Tikka Masala",
        price: "₹240",
        category: "North Indian",
        image: "https://images.unsplash.com/photo-1565557623262-b51c2513a641",
      },
      {
        id: 309,
        name: "Mango Lassi",
        price: "₹70",
        category: "Beverages",
        image: "https://images.unsplash.com/photo-1605084867117-c5ea7496e891",
      },
      {
        id: 310,
        name: "Chicken Manchurian",
        price: "₹220",
        category: "Chinese",
        image: "https://images.unsplash.com/photo-1522784081430-8ac6a122cbc8",
      },
      {
        id: 311,
        name: "Mutton Rogan Josh",
        price: "₹350",
        category: "North Indian",
        image: "https://images.unsplash.com/photo-1543353071-873f17a7a088",
      },
      {
        id: 312,
        name: "Rava Uttapam",
        price: "₹130",
        category: "South Indian",
        image: "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d6",
      },
      {
        id: 313,
        name: "Gulab Jamun (2 pcs)",
        price: "₹60",
        category: "Desserts",
        image: "https://images.unsplash.com/photo-1601303516532-a3c3d57ff68b",
      },
      {
        id: 314,
        name: "Chocolate Brownie with Ice Cream",
        price: "₹150",
        category: "Desserts",
        image: "https://images.unsplash.com/photo-1592394533824-9440ae19b3fb",
      },
      {
        id: 315,
        name: "Special Family Combo",
        price: "₹999",
        category: "Combo Meals",
        image: "https://images.unsplash.com/photo-1600335895229-6e75511892c8",
      },
    ],
    reviews: [
      {
        user: "Sarah P.",
        rating: 5,
        comment: "Best biryani in town, lovely ambiance!",
      },
      {
        user: "Miguel A.",
        rating: 5,
        comment: "Great food and quick service.",
      },
    ],
  },
  {
    id: 4,
    name: "Fashion Trends",
    location: { latitude: 13.639, longitude: 79.428 },
    openStatus: 95,
    eta: "5 min",
    rating: 4.7,
    priceRange: "₹₹",
    range: "1.8 km",
    distance: 1.8,
    specialization: "Men's, women's, and children's clothing",
    storeType: "fashion",
    openHours: "10:00 AM - 9:00 PM",
    delivery: "Available",
    paymentOptions: "Cash, Card, UPI",
    model: "Retail Clothing Store",
    description:
      "Trendy fashion store with latest styles and seasonal collections.",
    owner: "Aisha Khan",
    ownerRating: 4.5,
    businessYears: 8,
    maintenanceStatus: "Good",
    imageUrl: "https://cdn-icons-png.flaticon.com/128/2331/2331970.png",
    popularFor: "Casual wear, accessories",
    discounts: ["End of season sale", "Student discounts"],
    weatherCondition: weatherData.sunny,
    availableTimes: ["10:00-21:00"],
    offers: "Buy 2 Get 1 Free on selected items",
    products: [
      {
        id: 401,
        name: "Men's Casual Shirt",
        price: "₹1,299",
        category: "Men's Wear",
        image: "https://images.unsplash.com/photo-1603252109303-2751441dd157",
      },
      {
        id: 402,
        name: "Women's Floral Dress",
        price: "₹1,799",
        category: "Women's Wear",
        image: "https://images.unsplash.com/photo-1612336307429-8a898d10e223",
      },
      {
        id: 403,
        name: "Kids' Summer Collection",
        price: "₹899",
        category: "Kids' Wear",
        image: "https://images.unsplash.com/photo-1522771930-78848d9293e8",
      },
      {
        id: 404,
        name: "Leather Belt",
        price: "₹799",
        category: "Accessories",
        image: "https://images.unsplash.com/photo-1604644401890-0bd678c83788",
      },
      {
        id: 405,
        name: "Designer Sunglasses",
        price: "₹1,499",
        category: "Accessories",
        image: "https://images.unsplash.com/photo-1511499767150-a48a237f0083",
      },
    ],
    reviews: [
      {
        user: "Jennifer L.",
        rating: 5,
        comment: "Excellent collection and affordable!",
      },
      {
        user: "Fashion Enthusiast",
        rating: 4,
        comment: "Good variety, helpful staff.",
      },
    ],
  },
  {
    id: 5,
    name: "BeautyGlow Cosmetics",
    location: { latitude: 13.637, longitude: 79.415 },
    openStatus: 82,
    eta: "7 min",
    rating: 4.5,
    priceRange: "₹₹₹",
    range: "1.4 km",
    distance: 1.4,
    specialization: "Cosmetics, skincare, fragrances",
    storeType: "beauty",
    openHours: "10:30 AM - 8:30 PM",
    delivery: "Available",
    paymentOptions: "Cash, Card, UPI",
    model: "Beauty Store",
    description:
      "Premium beauty store with international and local brands, offering consultations.",
    owner: "Nisha Reddy",
    ownerRating: 4.9,
    businessYears: 6,
    maintenanceStatus: "Excellent",
    imageUrl: "https://cdn-icons-png.flaticon.com/128/1005/1005769.png",
    popularFor: "Makeup, skincare",
    discounts: ["Free makeover with purchase", "Loyalty program"],
    weatherCondition: weatherData.foggy,
    availableTimes: ["10:30-20:30"],
    offers: "Complimentary skincare add-on on select orders",
    products: [
      {
        id: 501,
        name: "MAC Lipstick",
        price: "₹1,950",
        category: "Makeup",
        image: "https://images.unsplash.com/photo-1586495777744-4413f21062fa",
      },
      {
        id: 502,
        name: "Estée Lauder Night Serum",
        price: "₹5,500",
        category: "Skincare",
        image: "https://images.unsplash.com/photo-1567721913486-6585f069b332",
      },
      {
        id: 503,
        name: "Versace Perfume",
        price: "₹7,200",
        category: "Fragrances",
        image: "https://picsum.photos/seed/blipout-smartphone/640/640",
      },
      {
        id: 504,
        name: "Himalaya Face Wash",
        price: "₹250",
        category: "Skincare",
        image: "https://images.unsplash.com/photo-1556760544-74068565f05c",
      },
      {
        id: 505,
        name: "Maybelline Foundation",
        price: "₹750",
        category: "Makeup",
        image: "https://picsum.photos/seed/blipout-laptop/640/640",
      },
    ],
    reviews: [
      {
        user: "Beauty Inc.",
        rating: 5,
        comment: "Amazing collection of international brands!",
      },
      {
        user: "Makeup Lover",
        rating: 4,
        comment: "Great products but slightly expensive.",
      },
    ],
  },
  {
    id: 6,
    name: "HealthFirst Pharmacy",
    location: { latitude: 13.644, longitude: 79.419 },
    openStatus: 88,
    eta: "9 min",
    rating: 4.4,
    priceRange: "₹₹",
    range: "1.6 km",
    distance: 1.6,
    specialization: "Medicines, health supplements, medical equipment",
    storeType: "health",
    openHours: "24 hours",
    delivery: "Available",
    paymentOptions: "Cash, Card, UPI",
    model: "Pharmacy",
    description:
      "24-hour pharmacy with prescription and OTC medications, health consultation available.",
    owner: "Dr. Suresh Patel",
    ownerRating: 4.6,
    businessYears: 15,
    maintenanceStatus: "Good",
    imageUrl: "https://cdn-icons-png.flaticon.com/128/2376/2376100.png",
    popularFor: "Medicines, health consultation",
    discounts: ["10% off for senior citizens", "Health card benefits"],
    weatherCondition: weatherData.sunny,
    availableTimes: ["00:00-23:59"],
    offers: "Free health check-up with purchase above ₹1000",
    products: [
      {
        id: 601,
        name: "Multivitamin Tablets",
        price: "₹450",
        category: "Supplements",
        image: "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae",
      },
      {
        id: 602,
        name: "BP Monitor",
        price: "₹2,100",
        category: "Medical Equipment",
        image: "https://picsum.photos/seed/blipout-cereal/640/640",
      },
      {
        id: 603,
        name: "Paracetamol",
        price: "₹25",
        category: "Medicines",
        image: "https://picsum.photos/seed/blipout-juice/640/640",
      },
      {
        id: 604,
        name: "First Aid Kit",
        price: "₹650",
        category: "Healthcare",
        image: "https://images.unsplash.com/photo-1603398938378-e54eab446dde",
      },
      {
        id: 605,
        name: "Hand Sanitizer",
        price: "₹85",
        category: "Hygiene",
        image: "https://images.unsplash.com/photo-1584483720412-ce931f4aefa8",
      },
    ],
    reviews: [
      {
        user: "Health Conscious",
        rating: 4,
        comment: "Good range of medicines and helpful staff.",
      },
      {
        user: "Regular Customer",
        rating: 5,
        comment: "Excellent consultation services!",
      },
    ],
  },
];

// AI-generated personalized chat suggestions
const chatSuggestions = [
  "Find grocery stores near me",
  "Show me deals on electronics",
  "Where can I buy organic produce?",
  "Best restaurants within 2km",
  "Show me high-rated stores",
  "Pharmacies open 24 hours",
  "Fashion stores with discounts",
  "Best place for South Indian food",
  "Find electronics stores with EMI",
  "Compare prices for smartphones",
  "Cosmetics stores near me",
  "Health supplements available nearby",
];

// User profile data with enhanced metadata
const userProfileData = {
  name: "Customer",
  email: "customer@blipout.com",
  phone: "+91 90000 00000",
  address: "Primary saved delivery address",
  preferredPayment: "Credit Card",
  savedLocations: [
    {
      name: "Home",
      address: "Primary saved address",
      coords: { lat: 13.63, lng: 79.42 },
    },
    {
      name: "Office",
      address: "Work address",
      coords: { lat: 13.638, lng: 79.425 },
    },
    {
      name: "Gym",
      address: "Secondary saved address",
      coords: { lat: 13.635, lng: 79.423 },
    },
  ],
  preferences: {
    preferredStoreType: "grocery",
    notificationsEnabled: true,
    darkModePreferred: false,
    language: "English",
    currency: "INR",
    dietaryPreferences: ["Vegetarian"],
    searchRadius: 5,
  },
  statistics: {
    totalOrders: 8,
    totalSpent: "₹17,355",
    favoriteStore: "Most ordered nearby store",
    averageRating: 4.8,
    topCategories: ["Groceries", "Electronics", "Restaurant"],
    lastActive: "Today",
  },
  membershipTier: "Gold",
  membershipBenefits: ["Priority Orders", "10% Discount", "Free Delivery"],
  joinedDate: "February 2026",
  upcomingOrders: [
    {
      id: "BZ-4567",
      item: "Weekly Groceries",
      date: "2026-04-09",
      status: "Scheduled",
    },
    {
      id: "BZ-7890",
      item: "Electronics",
      date: "2026-04-11",
      status: "Scheduled",
    },
  ],
  recentSearches: [
    "organic vegetables",
    "samsung phones",
    "restaurants near me",
    "face wash",
  ],
};

// Enhanced notifications with rich context
const notifications = [
  {
    id: 1,
    type: "order",
    title: "Order Confirmed",
    message: "Your order has been confirmed and is being processed",
    time: "12 mins ago",
    read: false,
    actionable: true,
    actionText: "Track Order",
    orderId: "BZ-4567",
  },
  {
    id: 2,
    type: "promotion",
    title: "Weekend Offer",
    message: "Get 15% off on all stores this weekend!",
    time: "2 hours ago",
    read: true,
    actionable: true,
    actionText: "View Offers",
  },
  {
    id: 3,
    type: "system",
    title: "System Maintenance",
    message: "Scheduled maintenance from 2AM-4AM tonight",
    time: "5 hours ago",
    read: true,
    actionable: false,
  },
  {
    id: 4,
    type: "account",
    title: "Profile Updated",
    message: "Your account details have been updated successfully",
    time: "1 day ago",
    read: true,
    actionable: false,
  },
  {
    id: 5,
    type: "order",
    title: "New Store Added",
    message: "A new nearby store is now available for discovery in your area.",
    time: "2 days ago",
    read: true,
    actionable: true,
    actionText: "Explore Store",
    storeId: 2,
  },
];

// Sample scheduled deliveries
const scheduledOrders = [
  {
    id: "BO-1234",
    date: "2026-04-09",
    time: "10:00-12:00",
    item: "Birthday Gift",
    store: "Fashion Trends",
    status: "Confirmed",
    address: "Saved address",
    storeId: 4,
    items: [
      { name: "Men's Casual Shirt", quantity: 1, price: "₹1,299" },
      { name: "Designer Sunglasses", quantity: 1, price: "₹1,499" },
    ],
    totalAmount: "₹2,798",
    paymentMethod: "Credit Card",
    instructions: "Gift wrap the items please.",
  },
  {
    id: "BO-5678",
    date: "2026-04-11",
    time: "14:00-16:00",
    item: "Electronics",
    store: "Tech World Electronics",
    status: "Pending",
    address: "Work address",
    storeId: 2,
    items: [
      { name: "Sony WH-1000XM5 Headphones", quantity: 1, price: "₹24,990" },
    ],
    totalAmount: "₹24,990",
    paymentMethod: "UPI",
    instructions: "Call before delivery.",
  },
  {
    id: "BO-9012",
    date: "2026-04-13",
    time: "09:00-11:00",
    item: "Medicine Delivery",
    store: "HealthFirst Pharmacy",
    status: "Confirmed",
    address: "Primary saved address",
    storeId: 6,
    items: [
      { name: "Multivitamin Tablets", quantity: 2, price: "₹450" },
      { name: "First Aid Kit", quantity: 1, price: "₹650" },
    ],
    totalAmount: "₹1,550",
    paymentMethod: "Cash on Delivery",
    instructions: "Leave with security if not available.",
  },
];

// Past orders with complete details
const pastOrders = [
  {
    id: "BO-1234",
    date: "2026-04-02",
    store: "Fresh Basket Market",
    status: "Delivered",
    amount: "₹649",
    item: "Groceries",
    address: "Primary saved address",
    storeId: 1,
    items: [
      { name: "Fresh Organic Apples", quantity: 2, price: "₹180/kg" },
      { name: "Premium Basmati Rice", quantity: 1, price: "₹110/kg" },
      { name: "Farm Fresh Eggs", quantity: 1, price: "₹80/dozen" },
    ],
    deliveryPerson: "Ramesh K.",
    deliveryRating: 5,
    orderRating: 4.5,
    feedback: "Great quality products, timely delivery!",
  },
  {
    id: "BO-0987",
    date: "2026-03-29",
    store: "Tech World Electronics",
    status: "Delivered",
    amount: "₹12,999",
    item: "Smartphone",
    address: "Work address",
    storeId: 2,
    items: [
      { name: "Anker PowerCore+ Power Bank", quantity: 1, price: "₹3,995" },
      { name: "Logitech MX Master Mouse", quantity: 1, price: "₹6,495" },
      { name: "Screen Protector", quantity: 2, price: "₹499" },
    ],
    deliveryPerson: "Sunil T.",
    deliveryRating: 4,
    orderRating: 5,
    feedback: "Amazing products, exactly as described.",
  },
  {
    id: "BO-5678",
    date: "2026-03-25",
    store: "Fashion Trends",
    status: "In Transit",
    amount: "₹2,499",
    item: "Clothing",
    address: "Event Center, Gandhi Rd",
    storeId: 4,
    items: [
      { name: "Women's Floral Dress", quantity: 1, price: "₹1,799" },
      { name: "Leather Belt", quantity: 1, price: "₹799" },
    ],
    deliveryPerson: "Kavita R.",
    deliveryEta: "Today, 6:00 PM",
    trackingNumber: "MB-TRK-12345",
    orderNotes: "Gift wrapped as requested.",
  },
  {
    id: "BO-2468",
    date: "2026-03-18",
    store: "Spice Route Restaurant",
    status: "Delivered",
    amount: "₹749",
    item: "Food Delivery",
    address: "Primary saved address",
    storeId: 3,
    items: [
      { name: "Hyderabadi Chicken Biryani", quantity: 1, price: "₹280" },
      { name: "Butter Chicken", quantity: 1, price: "₹320" },
      { name: "Mango Lassi", quantity: 2, price: "₹70" },
    ],
    deliveryPerson: "Ahmed M.",
    deliveryRating: 5,
    orderRating: 5,
    feedback: "Food was hot and fresh. Amazing taste!",
  },
  {
    id: "BO-1357",
    date: "2026-03-10",
    store: "HealthFirst Pharmacy",
    status: "Delivered",
    amount: "₹459",
    item: "Medicines",
    address: "Government Office, Main Rd",
    storeId: 6,
    items: [
      { name: "Multivitamin Tablets", quantity: 1, price: "₹450" },
      { name: "Hand Sanitizer", quantity: 1, price: "₹85" },
    ],
    deliveryPerson: "Priya S.",
    deliveryRating: 4.5,
    orderRating: 4,
    feedback: "Quick delivery, products as described.",
  },
];

// Enhanced UI Component with Performance Optimizations
const UserDashboard = () => {
  initializeInvestorDemoState();
  const { signOut } = useClerk();
  const { user } = useUser();
  const navigate = useNavigate();
  const assistantName = "BlipOut Assistant";

  // Handle logout function with enhanced error handling and state management
  const handleLogout = useCallback(async () => {
    try {
      // Show a logout message
      const logoutMessage = document.createElement("div");
      logoutMessage.className =
        "fixed top-4 right-4 bg-[#bce5ff] text-[#2b3939] px-5 py-3 rounded-xl border border-[#bce5ff]/50 font-medium shadow-md z-50";
      logoutMessage.textContent = "Signing you out...";
      document.body.appendChild(logoutMessage);

      // Clear user data from localStorage
      localStorage.removeItem(STORAGE_KEYS.USER_ROLE);

      // Clear any stored tokens or session data
      sessionStorage.clear();

      // Use Clerk's signOut method
      await signOut();

      // Update the logout message
      logoutMessage.textContent = "Successfully logged out";
      logoutMessage.className =
        "fixed top-4 right-4 bg-emerald-100 text-emerald-800 px-5 py-3 rounded-xl border border-emerald-200 font-medium shadow-md z-50";

      // Remove the message after 3 seconds
      setTimeout(() => {
        if (document.body.contains(logoutMessage)) {
          document.body.removeChild(logoutMessage);
        }
      }, 3000);

      // Navigate to home page
      navigate(ROUTES.HOME);
    } catch (error) {
      console.error("Error signing out:", error);
      // Show error message
      const errorMessage = document.createElement("div");
      errorMessage.className =
        "fixed top-4 right-4 bg-[#fdd6fd] text-[#2b3939] px-5 py-3 rounded-xl border border-[#fdd6fd]/50 font-medium shadow-md z-50";
      errorMessage.textContent = "Error signing out. Please try again.";
      document.body.appendChild(errorMessage);

      // Remove the error message after 3 seconds
      setTimeout(() => {
        if (document.body.contains(errorMessage)) {
          document.body.removeChild(errorMessage);
        }
      }, 3000);
    }
  }, [signOut, navigate]);

  // State variables with optimized organization
  const [username, setUsername] = useState(
    user?.firstName || user?.fullName || userProfileData.name
  );
  const [backendProfile, setBackendProfile] = useState(null);
  const [backendOnline, setBackendOnline] = useState(false);
  const [backendCatalog, setBackendCatalog] = useState({
    addressId: null,
    storesByName: {},
    productsByKey: {},
    publicStores: [],
    publicProducts: [],
  });
  const [profileOverrides, setProfileOverrides] = useState(() =>
    getDemoUserProfile({})
  );
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    preferredPayment: "",
  });
  const [demoWalletBalance, setDemoWalletBalanceState] = useState(() =>
    getDemoWalletBalance()
  );
  const [scheduledOrdersState, setScheduledOrdersState] = useState(() =>
    getDemoScheduledOrders(scheduledOrders)
  );
  const [pastOrdersState, setPastOrdersState] = useState(() =>
    getDemoPastOrders(pastOrders)
  );
  const [favoriteStoreIds, setFavoriteStoreIds] = useState(() =>
    readStoredJson(STORAGE_KEYS.DEMO_FAVORITE_STORES, [])
  );
  const [storeReviewsMap, setStoreReviewsMap] = useState(() =>
    readStoredJson(STORAGE_KEYS.DEMO_STORE_REVIEWS, {})
  );
  const [demoStoreSettingsState, setDemoStoreSettingsState] = useState(() =>
    getDemoStoreSettings(null)
  );
  const [demoStoreInventoryState, setDemoStoreInventoryState] = useState(() =>
    getDemoStoreInventory([])
  );

  const currentUserProfile = useMemo(
    () => ({
      ...userProfileData,
      ...profileOverrides,
      name:
        profileOverrides?.name ||
        backendProfile?.full_name ||
        user?.fullName ||
        user?.firstName ||
        userProfileData.name,
      email:
        profileOverrides?.email ||
        backendProfile?.email ||
        user?.primaryEmailAddress?.emailAddress ||
        userProfileData.email,
      phone:
        profileOverrides?.phone ||
        user?.phone ||
        user?.phone_number ||
        userProfileData.phone,
      address: profileOverrides?.address || userProfileData.address,
      preferredPayment:
        profileOverrides?.preferredPayment || userProfileData.preferredPayment,
      membershipTier: "Member",
    }),
    [backendProfile, profileOverrides, user]
  );
  const userProfileInitial = useMemo(
    () => currentUserProfile.name?.trim()?.charAt(0)?.toUpperCase() || "C",
    [currentUserProfile.name]
  );

  const buildEmojiPlaceholderImage = useCallback((emoji) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" rx="60" fill="#f5ede3"/><text x="50%" y="53%" dominant-baseline="middle" text-anchor="middle" font-size="240">${emoji || "📦"}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, []);

  const resolvedStoreListings = useMemo(() => {
    const freshBasketStaticStore = baseStoreListings.find((store) => store.id === DEMO_LINKED_STORE_ID);
    const freshBasketBackendStore = backendCatalog.publicStores.find(
      (store) => store.business_name === "Fresh Basket Market"
    );
    const demoStoreSettings = demoStoreSettingsState;
    const demoStoreInventory = demoStoreInventoryState;

    if (!freshBasketStaticStore) {
      return baseStoreListings;
    }

    const backendProducts = backendCatalog.publicProducts
      .filter((product) => product.store_name === "Fresh Basket Market")
      .map((product) => ({
        id: `${product.id}`,
        name: product.name,
        price: `₹${Number(product.price || 0).toLocaleString("en-IN")}`,
        category: product.category_name || "Groceries",
        image: product.image_url,
        description: product.description,
        storeId: DEMO_LINKED_STORE_ID,
      }));

    const syncedProducts =
      demoStoreInventory.length > 0
        ? demoStoreInventory.map((product) => ({
            id: `${product.id}`,
            name: product.name,
            price: `₹${String(product.price || "").replace(" units", "")}`,
            category: product.category || "Groceries",
            image:
              product.imageUrl?.trim() || buildEmojiPlaceholderImage(product.image),
            description:
              product.description || `${product.name} from Fresh Basket Market`,
            storeId: DEMO_LINKED_STORE_ID,
          }))
        : backendProducts;

    const syncedStoreName =
      demoStoreSettings?.name ||
      freshBasketBackendStore?.business_name ||
      freshBasketStaticStore.name;
    const syncedAddress =
      demoStoreSettings?.address ||
      freshBasketBackendStore?.address_line_1 ||
      freshBasketStaticStore.address;
    const syncedOpenHours =
      demoStoreSettings?.operatingHours || freshBasketStaticStore.openHours;
    const syncedPhone =
      demoStoreSettings?.phone || freshBasketStaticStore.phone;
    const syncedEmail =
      demoStoreSettings?.email || freshBasketStaticStore.email;

    return baseStoreListings.map((store) =>
      store.id === DEMO_LINKED_STORE_ID
        ? {
            ...store,
            name: syncedStoreName,
            description:
              freshBasketBackendStore?.description || store.description,
            address: syncedAddress,
            phone: syncedPhone,
            email: syncedEmail,
            openHours: syncedOpenHours,
            offers: demoStoreSettings?.offers || store.offers,
            discounts: demoStoreSettings?.discounts || store.discounts,
            location: {
              latitude: Number(
                freshBasketBackendStore?.latitude || store.location.latitude
              ),
              longitude: Number(
                freshBasketBackendStore?.longitude || store.location.longitude
              ),
            },
            products: syncedProducts.length > 0 ? syncedProducts : store.products,
          }
        : store
    );
  }, [
    backendCatalog.publicProducts,
    backendCatalog.publicStores,
    buildEmojiPlaceholderImage,
    demoStoreInventoryState,
    demoStoreSettingsState,
  ]);

  const storeListings = resolvedStoreListings;

  const toCatalogKey = useCallback(
    (storeName, productName) =>
      `${String(storeName || "")
        .trim()
        .toLowerCase()}::${String(productName || "")
        .trim()
        .toLowerCase()}`,
    []
  );

  const mapBackendOrdersToDashboard = useCallback(
    (orders, storesById, resolvedAddress) => {
      const scheduled = [];
      const past = [];

      orders.forEach((order) => {
        const storeName =
          storesById[order.store_id]?.business_name ||
          storesById[order.store_id]?.name ||
          "Local store";
        const orderCard = {
          id: order.order_number || order.id,
          backendOrderId: order.id,
          date:
            order.placed_at?.slice(0, 10) ||
            order.created_at?.slice(0, 10) ||
            new Date().toISOString().slice(0, 10),
          time:
            order.status === "pending"
              ? "Within 30-45 mins"
              : order.status === "confirmed"
                ? "Confirmed"
                : order.status.replaceAll("_", " "),
          item: "Store order",
          store: storeName,
          status:
            order.status === "pending"
              ? "Pending"
              : order.status === "confirmed"
                ? "Confirmed"
                : order.status === "delivered"
                  ? "Delivered"
                  : order.status === "cancelled"
                    ? "Cancelled"
                    : order.status.replaceAll("_", " "),
          address: resolvedAddress,
          storeId: Number(storesById[order.store_id]?.frontend_id || DEMO_LINKED_STORE_ID),
          items: [],
          totalAmount: `₹${Number(order.grand_total || 0).toLocaleString("en-IN")}`,
          paymentMethod:
            order.payment_method === "wallet"
              ? "Wallet"
              : order.payment_method === "cash_on_delivery"
                ? "Cash on Delivery"
                : "Gateway",
          instructions: "Placed through the BlipOut backend demo flow.",
          ownerDashboardLinked:
            storesById[order.store_id]?.business_name === "Fresh Basket Market",
        };

        if (["delivered", "cancelled"].includes(order.status)) {
          past.push({
            ...orderCard,
            amount: orderCard.totalAmount,
          });
        } else {
          scheduled.push(orderCard);
        }
      });

      return { scheduled, past };
    },
    []
  );

  const syncBackendData = useCallback(async () => {
    const [healthResponse, profileResponse, bootstrapResponse, storesResponse, productsResponse, ordersResponse] =
      await Promise.all([
        getBackendHealth(),
        getSessionProfile("customer"),
        getSessionBootstrap("customer"),
        getPublicStores(),
        getPublicProducts(),
        getBackendOrders({}, "customer"),
      ]);

    const backendStores = storesResponse?.data || [];
    const storesById = Object.fromEntries(
      backendStores.map((store) => [
        store.id,
        {
          ...store,
          frontend_id:
            store.business_name === "Fresh Basket Market"
              ? DEMO_LINKED_STORE_ID
              : null,
        },
      ])
    );

    const productsByKey = {};
    (productsResponse?.data || []).forEach((product) => {
      productsByKey[toCatalogKey(product.store_name, product.name)] = {
        productId: product.id,
        storeId: product.store_id,
      };
    });

    const walletBalance = Number(
      bootstrapResponse?.data?.wallet?.wallet?.current_balance ??
        getDemoWalletBalance()
    );
    const nextWalletBalance = Number.isFinite(walletBalance)
      ? walletBalance
      : getDemoWalletBalance();

    setBackendOnline(Boolean(healthResponse?.success));
    setBackendProfile(profileResponse?.data?.profile || null);
    setBackendCatalog({
      addressId: bootstrapResponse?.data?.addresses?.[0]?.id || null,
      storesByName: Object.fromEntries(
        backendStores.map((store) => [store.business_name, store.id])
      ),
      productsByKey,
      publicStores: backendStores,
      publicProducts: productsResponse?.data || [],
    });

    setDemoWalletBalanceState(nextWalletBalance);
    setDemoWalletBalance(nextWalletBalance);

    const primaryAddress = bootstrapResponse?.data?.addresses?.[0];
    const resolvedAddress = primaryAddress
      ? `${primaryAddress.address_line_1}, ${primaryAddress.locality}`
      : "Primary saved address";
    if (primaryAddress) {
      const nextAddress = `${primaryAddress.address_line_1}${primaryAddress.address_line_2 ? `, ${primaryAddress.address_line_2}` : ""}, ${primaryAddress.locality}`;
      const nextSavedLocationAddress = `${primaryAddress.address_line_1}, ${primaryAddress.locality}`;

      setProfileOverrides((prev) => {
        if (
          prev.address === nextAddress &&
          prev.savedLocations?.[0]?.address === nextSavedLocationAddress
        ) {
          return prev;
        }

        return {
          ...prev,
          address: nextAddress,
          savedLocations: [
            {
              name: primaryAddress.label || "Home",
              address: nextSavedLocationAddress,
              coords: {
                lat: Number(primaryAddress.latitude || 13.63),
                lng: Number(primaryAddress.longitude || 79.42),
              },
            },
          ],
        };
      });
    }

    const mappedOrders = mapBackendOrdersToDashboard(
      ordersResponse?.data || [],
      storesById,
      resolvedAddress
    );

    setScheduledOrdersState(mappedOrders.scheduled);
    setPastOrdersState(mappedOrders.past);
    setDemoScheduledOrders(mappedOrders.scheduled);
    setDemoPastOrders(mappedOrders.past);
  }, [mapBackendOrdersToDashboard, toCatalogKey]);

  // Location and map states
  const [userLocation, setUserLocation] = useState(null);
  const [nearbyStores, setNearbyStores] = useState([]);
  const [selectedStore, setSelectedStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mapCenter, setMapCenter] = useState(null);

  // UI states
  const [showUserProfile, setShowUserProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("home");

  // Search and filtering states
  const [searchTerm, setSearchTerm] = useState("");
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState(null);
  const [sortOption, setSortOption] = useState("relevance");
  const [showFilters, setShowFilters] = useState(false);

  // Product and store viewing states
  const [showProductView, setShowProductView] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showStoreDetails, setShowStoreDetails] = useState(false);
  const [storeDetailsId, setStoreDetailsId] = useState(null);

  // Chat states
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    {
      id: 1,
      type: "bot",
      text: `Hi ${user?.firstName || currentUserProfile.name}! I'm the ${assistantName}. I can help you discover nearby stores, compare products, and keep track of local orders.`,
      timestamp: new Date(),
    },
  ]);
  const [currentMessage, setCurrentMessage] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const chatContainerRef = useRef(null);

  // Advanced personalization states
  const [userPreferences, setUserPreferences] = useState({
    favoriteCategories: currentUserProfile.preferences.preferredStoreType ? [currentUserProfile.preferences.preferredStoreType] : [],
    recentSearches: [],
    viewedProducts: [],
    interactionHistory: [],
    timeOfDay: new Date().getHours() < 12 ? "morning" :
               new Date().getHours() < 17 ? "afternoon" : "evening",
    mood: "neutral", // neutral, happy, busy
    responseStyle: "friendly", // friendly, professional, concise
    aiSuggestions: true
  });

  // Chat context tracking for improved AI responses
  const [chatContext, setChatContext] = useState({
    currentTopic: null, // current conversation topic
    lastMentionedStore: null,
    lastMentionedProduct: null,
    conversationStage: "greeting", // greeting, exploring, recommending, checkout
    consecutiveQueries: 0,
    intentConfidence: {
      searching: 0,
      buying: 0,
      exploring: 0,
      needsHelp: 0
    }
  });

  useEffect(() => {
    let isMounted = true;

    async function syncBackendSession() {
      try {
        await syncBackendData();

        if (!isMounted) {
          return;
        }
      } catch {
        if (!isMounted) {
          return;
        }

        setBackendOnline(false);
        setBackendProfile(null);
      }
    }

    syncBackendSession();

    return () => {
      isMounted = false;
    };
  }, [syncBackendData]);

  useEffect(() => {
    const refreshFromBackend = () => {
      syncBackendData().catch(() => {});
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshFromBackend();
      }
    };

    window.addEventListener("focus", refreshFromBackend);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", refreshFromBackend);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [syncBackendData]);

  useEffect(() => {
    const syncDemoState = () => {
      setFavoriteStoreIds(readStoredJson(STORAGE_KEYS.DEMO_FAVORITE_STORES, []));
      setStoreReviewsMap(readStoredJson(STORAGE_KEYS.DEMO_STORE_REVIEWS, {}));
      setDemoStoreSettingsState(getDemoStoreSettings(null));
      setDemoStoreInventoryState(getDemoStoreInventory([]));

      if (backendOnline) {
        return;
      }

      setProfileOverrides(getDemoUserProfile({}));
      setDemoWalletBalanceState(getDemoWalletBalance());
      setScheduledOrdersState(getDemoScheduledOrders(scheduledOrders));
      setPastOrdersState(getDemoPastOrders(pastOrders));
    };

    window.addEventListener(DEMO_SYNC_EVENT, syncDemoState);
    window.addEventListener("storage", syncDemoState);

    return () => {
      window.removeEventListener(DEMO_SYNC_EVENT, syncDemoState);
      window.removeEventListener("storage", syncDemoState);
    };
  }, [backendOnline, resolvedStoreListings]);

  useEffect(() => {
    if (showProductModal || showStoreDetails) {
      setShowUserProfile(false);
      setShowNotifications(false);
    }
  }, [showProductModal, showStoreDetails]);

  const showDemoToast = useCallback((message, tone = "success") => {
    const toast = document.createElement("div");
    const themeMap = {
      success:
        "bg-emerald-100 text-emerald-800 border border-emerald-200",
      error: "bg-rose-100 text-rose-800 border border-rose-200",
      info: "bg-[#f2e2d3] text-[#7e4f3b] border border-[#e4c5b3]",
    };

    toast.className = `fixed right-4 top-4 z-[80] rounded-2xl px-5 py-3 text-sm font-medium shadow-lg ${themeMap[tone] || themeMap.info}`;
    toast.textContent = message;
    document.body.appendChild(toast);

    window.setTimeout(() => {
      if (document.body.contains(toast)) {
        document.body.removeChild(toast);
      }
    }, 2800);
  }, [resolvedStoreListings]);

  const openOrdersTab = useCallback(() => {
    setShowProductModal(false);
    setSelectedProduct(null);
    setShowStoreDetails(false);
    setStoreDetailsId(null);
    setActiveTab("orders");
  }, []);

  const handleOpenOrderDetails = useCallback(
    (order) => {
      openOrdersTab();
      showDemoToast(
        `${order.item} is available in the Orders tab for tracking and status updates.`,
        "info"
      );
    },
    [openOrdersTab, showDemoToast]
  );

  const toggleFavoriteStore = useCallback((storeId) => {
    setFavoriteStoreIds((prev) => {
      const next = prev.includes(storeId)
        ? prev.filter((id) => id !== storeId)
        : [...prev, storeId];
      writeStoredJson(STORAGE_KEYS.DEMO_FAVORITE_STORES, next);
      window.dispatchEvent(new Event(DEMO_SYNC_EVENT));
      showDemoToast(
        prev.includes(storeId)
          ? "Store removed from favorites."
          : "Store saved to favorites."
      );
      return next;
    });
  }, [showDemoToast]);

  const submitStoreReview = useCallback((storeId, rating, comment) => {
    const trimmedComment = comment.trim();
    if (!trimmedComment) {
      showDemoToast("Add a short review before submitting.", "error");
      return false;
    }

    setStoreReviewsMap((prev) => {
      const next = {
        ...prev,
        [storeId]: [
          {
            user: currentUserProfile.name,
            rating,
            comment: trimmedComment,
          },
          ...(prev[storeId] || []),
        ],
      };
      writeStoredJson(STORAGE_KEYS.DEMO_STORE_REVIEWS, next);
      window.dispatchEvent(new Event(DEMO_SYNC_EVENT));
      return next;
    });
    showDemoToast("Review submitted.");
    return true;
  }, [currentUserProfile.name, showDemoToast]);

  const openProfileEditor = useCallback(() => {
    setProfileDraft({
      name: currentUserProfile.name,
      email: currentUserProfile.email,
      phone: currentUserProfile.phone,
      address: currentUserProfile.address,
      preferredPayment: currentUserProfile.preferredPayment,
    });
    setShowProfileEditor(true);
  }, [
    currentUserProfile.address,
    currentUserProfile.email,
    currentUserProfile.name,
    currentUserProfile.phone,
    currentUserProfile.preferredPayment,
  ]);

  const saveProfileDetails = useCallback(async () => {
    const nextProfile = {
      ...profileOverrides,
      name: profileDraft.name.trim() || currentUserProfile.name,
      email: profileDraft.email.trim() || currentUserProfile.email,
      phone: profileDraft.phone.trim() || currentUserProfile.phone,
      address: profileDraft.address.trim() || currentUserProfile.address,
      preferredPayment:
        profileDraft.preferredPayment.trim() || currentUserProfile.preferredPayment,
    };

    setProfileOverrides(nextProfile);
    setDemoUserProfile(nextProfile);

    try {
      await updateSessionProfile(
        {
          fullName: nextProfile.name,
          email: nextProfile.email,
          phone: nextProfile.phone,
        },
        "customer"
      );
    } catch {
      // Keep demo profile changes locally even if the backend save is unavailable.
    }

    setShowProfileEditor(false);
    showDemoToast("Profile updated successfully.");
  }, [
    currentUserProfile.address,
    currentUserProfile.email,
    currentUserProfile.name,
    currentUserProfile.phone,
    currentUserProfile.preferredPayment,
    profileDraft.address,
    profileDraft.email,
    profileDraft.name,
    profileDraft.phone,
    profileDraft.preferredPayment,
    profileOverrides,
    showDemoToast,
  ]);

  // Performance-optimized fetch user location and initialize data
  useEffect(() => {
    // Show loading state
    setLoading(true);

    // Function to handle geolocation success
    const handleLocationSuccess = (position) => {
      const userCoords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };

      setUserLocation(userCoords);
      setMapCenter([userCoords.latitude, userCoords.longitude]);

      // Calculate distances and filter stores
      const filteredStores = resolvedStoreListings
        .map((store) => ({
          ...store,
          distance: (getDistance(userCoords, store.location) / 1000).toFixed(1),
        }))
        // Filter to only nearby stores (within 10km)
        .filter((store) => parseFloat(store.distance) <= 10)
        // Sort by distance
        .sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));

      setNearbyStores(filteredStores);
      setLoading(false);
    };

    // Function to handle geolocation errors
    const handleLocationError = () => {
      console.warn("Geolocation not available or permission denied");

      // Fallback launch seed location until live store coverage is available
      const fallbackLocation = {
        latitude: 13.63,
        longitude: 79.42,
      };

      setUserLocation(fallbackLocation);
      setMapCenter([fallbackLocation.latitude, fallbackLocation.longitude]);

      // Calculate distances using fallback location
      const filteredStores = resolvedStoreListings
        .map((store) => ({
          ...store,
          distance: (
            getDistance(fallbackLocation, store.location) / 1000
          ).toFixed(1),
        }))
        .filter((store) => parseFloat(store.distance) <= 10)
        .sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));

      setNearbyStores(filteredStores);
      setLoading(false);
    };

    // First check if geolocation is available
    if (navigator.geolocation) {
      // Get current position with options
      navigator.geolocation.getCurrentPosition(
        handleLocationSuccess,
        handleLocationError,
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 600000
        }
      );
    } else {
      // Geolocation not supported
      handleLocationError();
    }

    // Responsive design: Listen for screen size changes
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsMobileMenuOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);

    // Apply any saved preferences from localStorage
    const savedPreferences = localStorage.getItem(STORAGE_KEYS.USER_PREFERENCES);
    if (savedPreferences) {
      try {
        const parsedPreferences = JSON.parse(savedPreferences);
        setUserPreferences(prevPrefs => ({
          ...prevPrefs,
          ...parsedPreferences
        }));
      } catch (e) {
        console.error("Error parsing saved preferences:", e);
      }
    }

    // Cleanup function
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // Save user preferences to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.USER_PREFERENCES, JSON.stringify({
        favoriteCategories: userPreferences.favoriteCategories,
        aiSuggestions: userPreferences.aiSuggestions,
        responseStyle: userPreferences.responseStyle
      }));
    } catch (e) {
      console.error("Error saving preferences:", e);
    }
  }, [
    userPreferences.favoriteCategories,
    userPreferences.aiSuggestions,
    userPreferences.responseStyle
  ]);

  // Custom useEffect for auto-scrolling chat with smooth animation
  useEffect(() => {
    if (chatContainerRef.current) {
      const scrollOptions = {
        top: chatContainerRef.current.scrollHeight,
        behavior: 'smooth'
      };
      chatContainerRef.current.scrollTo(scrollOptions);
    }
  }, [chatMessages]);

  // Enhanced search with shop grouping, categorization, and relevance scoring
  const handleSearch = useCallback((term) => {
    setSearchTerm(term);

    if (!term.trim()) {
      setFilteredProducts([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);

    // Track search in user preferences
    if (term.trim().length > 2) {
      setUserPreferences(prev => {
        const newRecentSearches = [
          term.trim(),
          ...prev.recentSearches.filter(s => s !== term.trim())
        ].slice(0, 5);

        return {
          ...prev,
          recentSearches: newRecentSearches
        };
      });
    }

    // Comprehensive search across all store products with enhanced context
    const results = [];
    const storesWithMatchingProducts = new Map(); // Track stores with matching products

    // First pass: Find all matching products and calculate relevance scores
    resolvedStoreListings.forEach((store) => {
      if (store.products) {
        // Check store matches
        const storeNameMatches = store.name.toLowerCase().includes(term.toLowerCase());
        const storeTypeMatches = store.storeType.toLowerCase().includes(term.toLowerCase()) ||
                               store.specialization.toLowerCase().includes(term.toLowerCase());

        // Track matching products for this store
        const matchingProducts = [];

        store.products.forEach((product) => {
          // Multi-factor product matching with weighted relevance
          let relevanceScore = 0;

          // Exact product name match (highest relevance)
          if (product.name.toLowerCase() === term.toLowerCase()) {
            relevanceScore += 30;
          }
          // Product name contains search term
          else if (product.name.toLowerCase().includes(term.toLowerCase())) {
            relevanceScore += 20;
          }

          // Category match
          if (product.category.toLowerCase().includes(term.toLowerCase())) {
            relevanceScore += 15;
          }

          // Word-by-word matching for multi-word searches
          const searchWords = term.toLowerCase().split(/\s+/).filter(w => w.length > 2);
          searchWords.forEach(word => {
            if (product.name.toLowerCase().includes(word)) {
              relevanceScore += 5;
            }
            if (product.category.toLowerCase().includes(word)) {
              relevanceScore += 3;
            }
          });

          // Store matches also contribute to product relevance
          if (storeNameMatches) relevanceScore += 10;
          if (storeTypeMatches) relevanceScore += 8;

          // Consider products with relevance > 0 as matches
          if (relevanceScore > 0) {
            const enhancedProduct = {
              ...product,
              storeName: store.name,
              storeId: store.id,
              storeType: store.storeType,
              storeImage: store.imageUrl,
              storeDistance: store.distance,
              storeRating: store.rating,
              relevanceScore
            };

            results.push(enhancedProduct);
            matchingProducts.push(enhancedProduct);
          }
        });

        // If this store has matching products, add it to our Map
        if (matchingProducts.length > 0) {
          // Calculate store's overall relevance based on best product match
          const storeRelevanceScore = Math.max(
            storeNameMatches ? 25 : 0,
            storeTypeMatches ? 20 : 0,
            ...matchingProducts.map(p => p.relevanceScore)
          );

          storesWithMatchingProducts.set(store.id, {
            store,
            matchingProducts,
            relevanceScore: storeRelevanceScore
          });
        }
      }
    });

    // Sort results by relevance score (descending)
    results.sort((a, b) => b.relevanceScore - a.relevanceScore);

    // Add store grouping metadata to the results
    const groupedResults = {
      allProducts: results,
      storeGroups: Array.from(storesWithMatchingProducts.values())
        .sort((a, b) => b.relevanceScore - a.relevanceScore)
    };

    setFilteredProducts(groupedResults);
  }, []);

  // Filter search results by category
  const getFilteredResults = useCallback(() => {
    if (!filteredProducts.allProducts) return { allProducts: [], storeGroups: [] };

    // Apply category filter
    let filteredResults = filteredProducts.allProducts;
    if (categoryFilter) {
      filteredResults = filteredResults.filter(product =>
        product.category.toLowerCase().includes(categoryFilter.toLowerCase()) ||
        product.storeType === categoryFilter
      );
    }

    // Apply sorting
    switch(sortOption) {
      case 'price-low':
        filteredResults = [...filteredResults].sort((a, b) => {
          const priceA = parsePriceString(a.price);
          const priceB = parsePriceString(b.price);
          return priceA - priceB;
        });
        break;
      case 'price-high':
        filteredResults = [...filteredResults].sort((a, b) => {
          const priceA = parsePriceString(a.price);
          const priceB = parsePriceString(b.price);
          return priceB - priceA;
        });
        break;
      case 'rating':
        filteredResults = [...filteredResults].sort((a, b) =>
          b.storeRating - a.storeRating
        );
        break;
      case 'distance':
        filteredResults = [...filteredResults].sort((a, b) =>
          parseFloat(a.storeDistance) - parseFloat(b.storeDistance)
        );
        break;
      case 'relevance':
      default:
        // Already sorted by relevance
        break;
    }

    // Recalculate store groups based on filtered products
    const storeMap = new Map();
    filteredResults.forEach(product => {
      if (!storeMap.has(product.storeId)) {
        const store = resolvedStoreListings.find(s => s.id === product.storeId);
        storeMap.set(product.storeId, {
          store,
          matchingProducts: [],
          relevanceScore: product.relevanceScore
        });
      }
      storeMap.get(product.storeId).matchingProducts.push(product);
    });

    const updatedStoreGroups = Array.from(storeMap.values())
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    return {
      allProducts: filteredResults,
      storeGroups: updatedStoreGroups
    };
  }, [filteredProducts, categoryFilter, sortOption, resolvedStoreListings]);

  // Helper function to parse price strings into comparable numbers
  const parsePriceString = (priceStr) => {
    if (!priceStr) return 0;
    // Remove currency symbol, commas, and other non-numeric characters
    const numericStr = priceStr.replace(/[^0-9.]/g, '');
    return parseFloat(numericStr) || 0;
  };

  const placeWalletOrder = useCallback(async (product, quantity = 1) => {
    const orderTotal = parsePriceString(product.price) * quantity;

    if (orderTotal <= 0) {
      showDemoToast("This item cannot be paid from the wallet right now.", "error");
      return false;
    }

    if (demoWalletBalance < orderTotal) {
      showDemoToast("Not enough wallet balance for this demo payment.", "error");
      return false;
    }

    const backendProduct =
      backendCatalog.productsByKey[toCatalogKey(product.storeName, product.name)];

    if (backendOnline && backendCatalog.addressId && backendProduct) {
      try {
        await createBackendOrder(
          {
            storeId: backendProduct.storeId,
            addressId: backendCatalog.addressId,
            paymentMethod: "wallet",
            walletAmount: orderTotal,
            distanceKm: Number(product.storeDistance || 1.4),
            items: [{ productId: backendProduct.productId, quantity }],
          },
          "customer"
        );

        await syncBackendData();
        setShowProductModal(false);
        setSelectedProduct(null);
        showDemoToast(
          `${product.name} ordered successfully through the live local backend.`
        );
        return true;
      } catch (error) {
        console.error(
          "Backend wallet order failed, falling back to local demo sync.",
          error
        );
      }
    }

    const orderId = `BO-${Date.now().toString().slice(-6)}`;
    const store = resolvedStoreListings.find((entry) => entry.id === product.storeId);
    const savedAddress =
      currentUserProfile.savedLocations?.[0]?.address || currentUserProfile.address;
    const walletBalanceNext = Math.max(0, demoWalletBalance - orderTotal);
    const priority =
      orderTotal >= 700 ? "High" : orderTotal >= 300 ? "Medium" : "Low";

    const customerOrder = {
      id: orderId,
      date: new Date().toISOString().slice(0, 10),
      time: "Within 30-45 mins",
      item: product.name,
      store: product.storeName,
      status: "Pending",
      address: savedAddress,
      storeId: product.storeId,
      items: [
        {
          name: product.name,
          quantity,
          price: product.price,
        },
      ],
      totalAmount: `₹${orderTotal.toLocaleString("en-IN")}`,
      paymentMethod: "Wallet",
      instructions: "Placed through BlipOut demo wallet.",
      isDemo: true,
      ownerDashboardLinked: product.storeId === DEMO_LINKED_STORE_ID,
    };

    const storeOrder = {
      id: orderId,
      customer: currentUserProfile.name,
      location: userLocation
        ? [userLocation.latitude, userLocation.longitude]
        : [13.6347, 79.4212],
      status: "Pending",
      distance: `${store?.distance || 1.4} km`,
      price: orderTotal,
      priority,
      type: product.category,
      quantity: `${quantity} item${quantity > 1 ? "s" : ""}`,
      createdAt: new Date().toISOString(),
      eta: "25 min",
      customerPhone: currentUserProfile.phone,
      address: savedAddress,
      specialInstructions: "Paid via demo wallet",
      storeId: product.storeId,
      storeName: product.storeName,
      item: product.name,
      items: customerOrder.items,
      paymentMethod: "Wallet",
      totalAmount: customerOrder.totalAmount,
      payoutStatus: "Wallet captured from customer",
      isDemo: true,
    };

    const nextScheduledOrders = [customerOrder, ...scheduledOrdersState];
    const nextStoreOrders =
      product.storeId === DEMO_LINKED_STORE_ID
        ? [storeOrder, ...getDemoStoreOrders([])]
        : getDemoStoreOrders([]);

    setDemoWalletBalance(walletBalanceNext);
    setDemoWalletBalanceState(walletBalanceNext);
    setScheduledOrdersState(nextScheduledOrders);
    setDemoScheduledOrders(nextScheduledOrders);
    if (product.storeId === DEMO_LINKED_STORE_ID) {
      setDemoStoreOrders(nextStoreOrders);
    }
    setShowProductModal(false);
    setSelectedProduct(null);
    showDemoToast(
      product.storeId === DEMO_LINKED_STORE_ID
        ? `${product.name} ordered successfully. Wallet balance is now ₹${walletBalanceNext.toLocaleString("en-IN")}. It is now visible in the store-owner demo dashboard.`
        : `${product.name} ordered successfully. Wallet balance is now ₹${walletBalanceNext.toLocaleString("en-IN")}. Store-owner demo sync is linked to Fresh Basket Market.`
    );
    return true;
  }, [
    backendCatalog.addressId,
    backendCatalog.productsByKey,
    backendOnline,
    currentUserProfile.address,
    currentUserProfile.name,
    currentUserProfile.phone,
    currentUserProfile.savedLocations,
    demoWalletBalance,
    parsePriceString,
    scheduledOrdersState,
    showDemoToast,
    syncBackendData,
    toCatalogKey,
    storeListings,
    userLocation,
  ]);

  // Product details view handler
  const viewProductDetails = useCallback((product) => {
    setShowUserProfile(false);
    setShowNotifications(false);
    setIsMobileMenuOpen(false);
    setShowStoreDetails(false);
    setStoreDetailsId(null);
    setSelectedProduct(product);
    setShowProductModal(true);

    // Track for personalization
    setUserPreferences(prev => {
      const updatedViewedProducts = [
        {
          id: product.id,
          name: product.name,
          storeId: product.storeId,
          category: product.category,
          timestamp: new Date()
        },
        ...prev.viewedProducts.filter(p => p.id !== product.id)
      ].slice(0, 10);

      // Update favorite categories based on viewed products
      let updatedCategories = [...prev.favoriteCategories];
      const storeType = storeListings.find(s => s.id === product.storeId)?.storeType;

      if (storeType && !updatedCategories.includes(storeType)) {
        updatedCategories = [storeType, ...updatedCategories].slice(0, 3);
      }

      return {
        ...prev,
        viewedProducts: updatedViewedProducts,
        favoriteCategories: updatedCategories
      };
    });
  }, []);

  // Store details view handler
  const viewStoreDetails = useCallback((storeId) => {
    setShowUserProfile(false);
    setShowNotifications(false);
    setIsMobileMenuOpen(false);
    setShowProductModal(false);
    setSelectedProduct(null);
    setStoreDetailsId(storeId);
    setShowStoreDetails(true);
    // Update map center to store location
    const store = storeListings.find(s => s.id === storeId);
    if (store) {
      setMapCenter([store.location.latitude, store.location.longitude]);
    }
  }, []);

  // Enhanced intelligent chatbot with personalization and context awareness
  const handleSendMessage = useCallback((e) => {
    if (e) e.preventDefault();

    if (!currentMessage.trim()) return;

    // Track user's message
    const userMsg = {
      id: chatMessages.length + 1,
      type: "user",
      text: currentMessage,
      timestamp: new Date(),
    };

    setChatMessages(prev => [...prev, userMsg]);
    setCurrentMessage("");
    setIsTyping(true);

    // Add typing indicator immediately with realistic typing speed
    const typingIndicator = {
      id: 'typing-indicator',
      type: 'typing',
      timestamp: new Date(),
    };

    setChatMessages(prev => [...prev, typingIndicator]);

    // Update chat context and user preferences based on message
    const updateChatContext = (msg) => {
      const msgLower = msg.toLowerCase();
      const newContext = {...chatContext};

      // Update conversation stage
      if (newContext.conversationStage === "greeting" &&
          !msgLower.includes("hello") && !msgLower.includes("hi") && !msgLower.includes("hey")) {
        newContext.conversationStage = "exploring";
      }

      // Track consecutive queries for engagement level
      newContext.consecutiveQueries += 1;

      // Detect intent with confidence scores
      if (msgLower.includes("buy") || msgLower.includes("purchase") || msgLower.includes("order")) {
        newContext.intentConfidence.buying = Math.min(1, newContext.intentConfidence.buying + 0.4);
      }

      if (msgLower.includes("find") || msgLower.includes("search") || msgLower.includes("looking for")) {
        newContext.intentConfidence.searching = Math.min(1, newContext.intentConfidence.searching + 0.4);
      }

      if (msgLower.includes("recommend") || msgLower.includes("suggest") || msgLower.includes("what's good")) {
        newContext.intentConfidence.exploring = Math.min(1, newContext.intentConfidence.exploring + 0.4);
      }

      if (msgLower.includes("help") || msgLower.includes("confused") || msgLower.includes("don't understand")) {
        newContext.intentConfidence.needsHelp = Math.min(1, newContext.intentConfidence.needsHelp + 0.4);
      }

      // Track mentioned products and stores to maintain conversation flow
      storeListings.forEach(store => {
        if (msgLower.includes(store.name.toLowerCase())) {
          newContext.lastMentionedStore = store.id;
        }

        if (store.products) {
          store.products.forEach(product => {
            if (msgLower.includes(product.name.toLowerCase())) {
              newContext.lastMentionedProduct = {
                productId: product.id,
                storeId: store.id
              };
            }
          });
        }
      });

      // Detect topic with improved categorization
      const topics = {
        'price': ['price', 'cost', 'expensive', 'cheap', 'discount', 'deal', 'offer', 'promotion', 'affordable', 'budget'],
        'availability': ['available', 'in stock', 'when', 'hours', 'open', 'closed', 'delivery', 'pickup', 'collection'],
        'comparison': ['better', 'best', 'difference', 'compare', 'versus', 'vs', 'similar', 'alternative', 'recommendation'],
        'recommendations': ['recommend', 'suggest', 'best option', 'what should i', 'which one', 'favorite', 'popular'],
        'specifications': ['specs', 'details', 'features', 'quality', 'size', 'color', 'made of', 'material', 'ingredients', 'components']
      };

      for (const [topic, keywords] of Object.entries(topics)) {
        if (keywords.some(keyword => msgLower.includes(keyword))) {
          newContext.currentTopic = topic;
          break;
        }
      }

      setChatContext(newContext);

      // Update user preferences with enhanced mood detection
      const newPreferences = {...userPreferences};

      // Update mood based on message sentiment with expanded keyword lists
      const positiveWords = ['love', 'great', 'amazing', 'awesome', 'good', 'like', 'thanks', 'perfect', 'excellent', 'wonderful', 'fantastic', 'helpful', 'appreciate', 'nice', 'brilliant'];
      const negativeWords = ['bad', 'worst', 'hate', 'terrible', 'annoying', 'useless', 'disappointing', 'not working', 'problem', 'issue', 'confused', 'difficult', 'frustrating', 'confusing', 'broken'];

      if (positiveWords.some(word => msgLower.includes(word))) {
        newPreferences.mood = "happy";
      } else if (negativeWords.some(word => msgLower.includes(word))) {
        newPreferences.mood = "frustrated";
      }

      // Track category interests with expanded categorization
      for (const [category, keywords] of Object.entries({
        'grocery': ['groceries', 'vegetable', 'fruit', 'food', 'fresh', 'organic', 'market', 'supermarket', 'produce', 'dairy', 'meat'],
        'electronics': ['phone', 'laptop', 'gadget', 'tech', 'electronic', 'computer', 'digital', 'device', 'smart', 'camera', 'audio'],
        'restaurant': ['food', 'meal', 'dinner', 'lunch', 'breakfast', 'eat', 'restaurant', 'dining', 'cuisine', 'takeout', 'delivery'],
        'fashion': ['clothes', 'dress', 'outfit', 'shirt', 'pant', 'jean', 'fashion', 'apparel', 'wear', 'clothing', 'accessory', 'style'],
        'beauty': ['makeup', 'cosmetic', 'beauty', 'skincare', 'lipstick', 'perfume', 'spa', 'salon', 'treatment', 'fragrance', 'facial'],
        'health': ['medicine', 'healthcare', 'vitamin', 'pharmacy', 'medical', 'supplement', 'fitness', 'wellness', 'health', 'prescription', 'drug']
      })) {
        if (keywords.some(keyword => msgLower.includes(keyword)) &&
            !newPreferences.favoriteCategories.includes(category)) {
          newPreferences.favoriteCategories.push(category);
          if (newPreferences.favoriteCategories.length > 3) {
            newPreferences.favoriteCategories.shift(); // Keep only 3 most recent interests
          }
        }
      }

      // Add to interaction history for better personalization
      newPreferences.interactionHistory.push({
        message: msg,
        timestamp: new Date(),
        context: {...newContext}
      });

      if (newPreferences.interactionHistory.length > 20) {
        newPreferences.interactionHistory.shift(); // Keep only last 20 interactions
      }

      setUserPreferences(newPreferences);
    };

    // Process user message to build context
    updateChatContext(currentMessage);

    // Calculate realistic response time based on message length and complexity
    const baseResponseTime = 300; // base time in ms
    const wordsPerSecond = 5; // simulated AI thinking speed
    const messageWordCount = currentMessage.split(' ').length;
    const messageComplexity = currentMessage.includes('?') ? 1.5 : 1; // Questions take longer to process
    const thinkingTime = Math.min(1500, baseResponseTime + (messageWordCount / wordsPerSecond * 100 * messageComplexity));

    // Generate intelligent response with enhanced personalization
    setTimeout(() => {
      // Remove typing indicator before adding response
      setChatMessages(prev => prev.filter(msg => msg.id !== 'typing-indicator'));

      const generatePersonalizedResponse = (msg) => {
        msg = msg.toLowerCase();

        // Personalization factors
        const timeGreeting = userPreferences.timeOfDay === "morning" ? "Good morning" :
                            userPreferences.timeOfDay === "afternoon" ? "Good afternoon" : "Good evening";

        const personalizedGreeting = chatContext.consecutiveQueries > 5 ?
                                    `${timeGreeting}, ${username}! It's nice to be chatting with you again.` :
                                    `${timeGreeting}, ${username}!`;

        // Use user's mood to adjust tone
        const moodAdjustment = userPreferences.mood === "happy" ? "I'm glad you're enjoying this! " :
                              userPreferences.mood === "frustrated" ? "I understand this might be frustrating. Let me help you better. " : "";

        // Check for product search intent with expanded keywords
        const productKeywords = [
          "find", "search", "looking for", "where", "need", "want", "show me", "get", "buy", "purchase",
          "interested in", "recommend", "suggest", "best", "good", "available", "nearby"
        ];

        const hasSearchIntent = productKeywords.some(keyword => msg.includes(keyword));

        // Check specific store references
        const storeMatches = storeListings.filter(store =>
          msg.includes(store.name.toLowerCase())
        );

        // Enhanced product category detection with weighted matching
        const productCategories = {
          'grocery': ['groceries', 'vegetable', 'fruit', 'food', 'fresh', 'organic', 'produce', 'dairy', 'meat', 'bakery', 'bread', 'snack', 'supermarket', 'grocery'],
          'electronics': ['phone', 'laptop', 'gadget', 'tech', 'electronic', 'computer', 'device', 'headphone', 'speaker', 'tv', 'television', 'camera', 'tablet', 'smart', 'wireless', 'bluetooth', 'digital'],
          'restaurant': ['food', 'meal', 'dinner', 'lunch', 'breakfast', 'eat', 'restaurant', 'hungry', 'cafe', 'biryani', 'dosa', 'thali', 'cuisine', 'dish', 'menu', 'order', 'delivery', 'takeout', 'dining'],
          'fashion': ['clothes', 'dress', 'outfit', 'shirt', 'pant', 'jean', 'fashion', 'wear', 'accessory', 'shoe', 'apparel', 'clothing', 'style', 'trend', 'collection', 'designer', 'casual', 'formal', 'attire'],
          'beauty': ['makeup', 'cosmetic', 'beauty', 'skincare', 'lipstick', 'perfume', 'fragrance', 'nail', 'facial', 'cream', 'lotion', 'hair', 'salon', 'spa', 'treatment', 'mask', 'serum'],
          'health': ['medicine', 'healthcare', 'vitamin', 'pharmacy', 'medical', 'supplement', 'drug', 'prescription', 'health', 'wellness', 'fitness', 'nutrition', 'organic', 'natural', 'remedy', 'medication']
        };

        // Use weighted matching for category detection
        let categoryScores = {};
        for (const [category, keywords] of Object.entries(productCategories)) {
          categoryScores[category] = 0;
          keywords.forEach(keyword => {
            if (msg.includes(keyword)) {
              categoryScores[category] += 1;

              // Extra weight if this is in user's favorites
              if (userPreferences.favoriteCategories.includes(category)) {
                categoryScores[category] += 0.5;
              }
            }
          });
        }

        // Find the category with highest score
        let highestScore = 0;
        let categoryMatch = null;
        for (const [category, score] of Object.entries(categoryScores)) {
          if (score > highestScore) {
            highestScore = score;
            categoryMatch = category;
          }
        }

        // Only consider it a match if score exceeds threshold
        if (highestScore < 0.5) {
          categoryMatch = null;
        }

        // Find stores by category with smart sorting
        let storesByCategory = [];
        if (categoryMatch) {
          storesByCategory = storeListings
            .filter(store => store.storeType === categoryMatch)
            .sort((a, b) => {
              // Multi-factor ranking algorithm
              // Start with distance (closer is better)
              let scoreA = -parseFloat(a.distance);
              let scoreB = -parseFloat(b.distance);

              // Add rating weight (higher is better)
              scoreA += a.rating * 0.8;
              scoreB += b.rating * 0.8;

              // Add open status weight (more open is better)
              scoreA += (a.openStatus / 100) * 0.5;
              scoreB += (b.openStatus / 100) * 0.5;

              // Prefer stores with discounts if user mentioned deals
              if (msg.includes('deal') || msg.includes('discount') || msg.includes('offer')) {
                scoreA += (a.discounts?.length || 0) * 0.3;
                scoreB += (b.discounts?.length || 0) * 0.3;
              }

              return scoreB - scoreA;
            });
        }

        // Advanced product search with fuzzy matching and context awareness
        let potentialProducts = [];
        storeListings.forEach(store => {
          if (store.products) {
            store.products.forEach(product => {
              let matchScore = 0;

              // Check for exact name inclusion
              if (msg.includes(product.name.toLowerCase())) {
                matchScore += 5;
              }

              // Check for partial name match with word boundary awareness
              const productWords = product.name.toLowerCase().split(/\s+/);
              const msgWords = msg.toLowerCase().split(/\s+/);

              productWords.forEach(pWord => {
                if (pWord.length > 3 && msgWords.some(mWord => mWord === pWord || mWord.includes(pWord))) {
                  matchScore += 2;
                }
              });

              // Check for category match
              if (product.category.toLowerCase().includes(msg) ||
                  msgWords.some(word => product.category.toLowerCase().includes(word))) {
                matchScore += 3;
              }

              // Context-based matches
              if (categoryMatch && store.storeType === categoryMatch) {
                matchScore += 1;
              }

              // Prioritize products from stores the user has interacted with
              if (chatContext.lastMentionedStore === store.id) {
                matchScore += 2;
              }

              // If the user has a preferred price range and mentions it
              if ((msg.includes('cheap') || msg.includes('affordable')) &&
                  product.price.includes('₹') && !product.price.includes('₹₹₹')) {
                matchScore += 1.5;
              }

              // If looking for premium/high quality products
              if ((msg.includes('premium') || msg.includes('high quality') || msg.includes('best')) &&
                  product.price.includes('₹₹₹')) {
                matchScore += 1.5;
              }

              if (matchScore > 0) {
                potentialProducts.push({
                  ...product,
                  storeName: store.name,
                  storeId: store.id,
                  storeImage: store.imageUrl,
                  storeDistance: store.distance,
                  matchScore: matchScore
                });
              }
            });
          }
        });

        // Sort products by match score
        potentialProducts.sort((a, b) => b.matchScore - a.matchScore);

        // Context-sensitive greetings and basic interactions
        if (msg.includes("hello") || msg.includes("hi") || msg.includes("hey")) {
          return {
            text: `${personalizedGreeting} How can I assist your shopping today? I'm here to help you find exactly what you need.`,
            actionable: false
          };
        } else if (msg.includes("thanks") || msg.includes("thank you")) {
          // Check if we should suggest something else based on user history
          let suggestion = "";
          if (chatContext.lastMentionedProduct && userPreferences.favoriteCategories.length > 0) {
            const category = userPreferences.favoriteCategories[0];
            suggestion = ` Based on your interests, would you like to explore more ${category} items?`;
          }

          return {
            text: `You're welcome, ${username}! It's my pleasure to assist you.${suggestion} Is there anything else I can help with?`,
            actionable: userPreferences.favoriteCategories.length > 0,
            action: () => {
              const category = userPreferences.favoriteCategories[0];
              const filteredStores = storeListings.filter(s => s.storeType === category);
              if (filteredStores.length > 0) {
                viewStoreDetails(filteredStores[0].id);
              }
            },
            actionText: userPreferences.favoriteCategories.length > 0 ?
              `Explore ${userPreferences.favoriteCategories[0].charAt(0).toUpperCase() + userPreferences.favoriteCategories[0].slice(1)}` : ""
          };
        } else if (msg.includes("bye")) {
          return {
            text: `Goodbye, ${username}! Have a wonderful ${userPreferences.timeOfDay}. I'll be here when you need me again!`,
            actionable: false
          };
        } else if (msg.includes("how are you") || msg.includes("how do you") || msg.includes("who are you")) {
          return {
            text: `I'm the ${assistantName}. I can help with nearby stores, product discovery, order tracking, and quick recommendations based on what you browse.`,
            actionable: true,
            action: () => {
              setChatMessages(prev => [...prev, {
                id: Date.now(),
                type: "bot",
                text: "I can help with finding stores, searching for products, getting recommendations, checking deals, and more. What would you like to explore today?",
                timestamp: new Date(),
                actionable: false
              }]);
            },
            actionText: "Tell me more about what you can do"
          };
        } else if (potentialProducts.length > 0) {
          // Found specific products with context awareness
          const product = potentialProducts[0];

          // Check if there are multiple similar products to suggest options
          const similarProducts = potentialProducts.filter(p =>
            p.category === product.category && p.storeId === product.storeId && p.id !== product.id
          ).slice(0, 2);

          let additionalText = "";
          if (similarProducts.length > 0) {
            additionalText = ` I also found ${similarProducts.length} similar ${similarProducts.length === 1 ? 'product' : 'products'} that might interest you.`;
          }

          // Update viewedProducts in preferences
          const updatedPreferences = {...userPreferences};
          if (!updatedPreferences.viewedProducts.some(p => p.id === product.id)) {
            updatedPreferences.viewedProducts.push({
              id: product.id,
              name: product.name,
              storeId: product.storeId,
              timestamp: new Date()
            });

            if (updatedPreferences.viewedProducts.length > 10) {
              updatedPreferences.viewedProducts.shift();
            }
          }
          setUserPreferences(updatedPreferences);

          // Get store details for more informed response
          const store = storeListings.find(s => s.id === product.storeId);
          let storeDetails = "";

          if (store) {
            // Mention any relevant store information based on user's context
            if (chatContext.currentTopic === 'availability') {
              storeDetails = ` The store is open ${store.openHours} and is ${store.distance}km away.`;
            } else if (chatContext.currentTopic === 'price') {
              storeDetails = ` The store offers ${store.discounts?.length > 0 ? `discounts like "${store.discounts[0]}"` : "various payment options"}.`;
            }
          }

          return {
            text: `${moodAdjustment}I found "${product.name}" at ${product.storeName}! It's priced at ${product.price} and the store is just ${product.storeDistance}km away.${storeDetails}${additionalText} Would you like to see more details?`,
            actionable: true,
            action: () => viewProductDetails({
              ...product,
              storeImage: storeListings.find(s => s.id === product.storeId).imageUrl
            }),
            actionText: "View Product",
            secondaryAction: similarProducts.length > 0 ? () => {
              setChatMessages(prev => [...prev, {
                id: Date.now(),
                type: "bot",
                text: "Here are similar products you might like:",
                timestamp: new Date()
              }]);

              // Delay to simulate natural conversation
              setTimeout(() => {
                setChatMessages(prev => [...prev, {
                  id: Date.now() + 1,
                  type: "product-suggestions",
                  products: similarProducts.map(p => ({
                    ...p,
                    storeImage: storeListings.find(s => s.id === p.storeId).imageUrl
                  })),
                  timestamp: new Date()
                }]);
              }, 500);
            } : null,
            secondaryActionText: similarProducts.length > 0 ? "See Similar Products" : null
          };
        } else if (storeMatches.length > 0) {
          // User mentioned a specific store with enhanced context
          const store = storeMatches[0];

          // Check if we have user's favorite category
          let relevantProducts = [];
          if (userPreferences.favoriteCategories.length > 0 && store.products) {
            const favoriteCategory = userPreferences.favoriteCategories[0];
            relevantProducts = store.products.filter(p =>
              p.category.toLowerCase().includes(favoriteCategory) ||
              productCategories[favoriteCategory]?.some(keyword =>
                p.name.toLowerCase().includes(keyword) ||
                p.category.toLowerCase().includes(keyword)
              )
            ).slice(0, 3);
          }

          let personalizedText = "";
          if (relevantProducts.length > 0) {
            personalizedText = ` Based on your interests, they have ${relevantProducts.length} ${userPreferences.favoriteCategories[0]} items that might interest you, like "${relevantProducts[0].name}".`;
          }

          // Check if there's a specific topic the user is asking about
          let topicResponse = "";
          if (chatContext.currentTopic === 'price') {
            topicResponse = ` Their price range is ${store.priceRange} and they offer payment via ${store.paymentOptions}.`;
            if (store.discounts && store.discounts.length > 0) {
              topicResponse += ` They currently have discounts including "${store.discounts[0]}".`;
            }
          } else if (chatContext.currentTopic === 'availability') {
            topicResponse = ` They're ${store.openHours} today with ${store.delivery} delivery options.`;
          } else if (chatContext.currentTopic === 'specifications') {
            topicResponse = ` This ${store.model} specializes in ${store.specialization} and has been in business for ${store.businessYears} years with maintenance rated as ${store.maintenanceStatus}.`;
          }

          return {
            text: `${moodAdjustment}${store.name} is ${store.distance}km away from you. They specialize in ${store.specialization} and are rated ${store.rating}/5.${topicResponse}${personalizedText} Would you like to explore their products?`,
            actionable: true,
            action: () => viewStoreDetails(store.id),
            actionText: "View Store",
            secondaryAction: relevantProducts.length > 0 ? () => {
              const product = {
                ...relevantProducts[0],
                storeName: store.name,
                storeId: store.id,
                storeImage: store.imageUrl
              };
              viewProductDetails(product);
            } : null,
            secondaryActionText: relevantProducts.length > 0 ? `View "${relevantProducts[0].name}"` : null
          };
        } else if (categoryMatch && storesByCategory.length > 0) {
          // Found stores matching a category with user preferences in mind
          const topStore = storesByCategory[0];

          // Find best time to visit based on weather and user's preferred times
          const currentHour = new Date().getHours();
          let bestTimeToVisit = "";

          if (topStore.availableTimes && topStore.availableTimes.length > 0) {
            const availableTimeSlots = topStore.availableTimes.map(timeRange => {
              const [start, end] = timeRange.split('-').map(t => parseInt(t.split(':')[0]));
              return { start, end };
            });

            // Find time slot that's not too crowded based on current time
            const idealTimeSlot = availableTimeSlots.find(slot => {
              // Avoid peak hours (lunch and dinner for restaurants, etc.)
              return slot.start <= currentHour && currentHour <= slot.end &&
                     !(currentHour >= 12 && currentHour <= 14) &&
                     !(currentHour >= 18 && currentHour <= 20);
            });

            if (idealTimeSlot) {
              bestTimeToVisit = ` The best time to visit would be ${idealTimeSlot.start}:00-${idealTimeSlot.end}:00 to avoid crowds.`;
            }
          }

          // Add weather information if available
          let weatherInfo = "";
          if (topStore.weatherCondition) {
            weatherInfo = ` The weather there is currently ${topStore.weatherCondition.condition.toLowerCase()} with ${topStore.weatherCondition.temperature}.`;
          }

          // Add popular products if available
          let popularInfo = "";
          if (topStore.popularFor) {
            popularInfo = ` They're known for their ${topStore.popularFor}.`;
          }

          return {
            text: `For ${categoryMatch} items, I recommend ${topStore.name}. They're rated ${topStore.rating}/5 and just ${topStore.distance}km away.${popularInfo}${weatherInfo}${bestTimeToVisit} Would you like to check them out?`,
            actionable: true,
            action: () => viewStoreDetails(topStore.id),
            actionText: "View Store",
            secondaryAction: () => {
              // Show all stores of this category
              setChatMessages(prev => [...prev, {
                id: Date.now(),
                type: "bot",
                text: `Here are all the ${categoryMatch} stores nearby:`,
                timestamp: new Date()
              }]);

              // Delay to simulate natural conversation
              setTimeout(() => {
                setChatMessages(prev => [...prev, {
                  id: Date.now() + 1,
                  type: "store-suggestions",
                  stores: storesByCategory,
                  timestamp: new Date()
                }]);
              }, 500);
            },
            secondaryActionText: "See All Stores"
          };
        } else if (hasSearchIntent) {
          // User wants to search but we don't know what for - offer personalized suggestions
          let suggestionText = "";

          if (userPreferences.favoriteCategories.length > 0) {
            const topCategory = userPreferences.favoriteCategories[0];
            suggestionText = ` Based on your interests, would you like to explore ${topCategory} items?`;
          } else if (userPreferences.viewedProducts.length > 0) {
            const recentProduct = userPreferences.viewedProducts[userPreferences.viewedProducts.length - 1];
            const productStore = storeListings.find(s => s.id === recentProduct.storeId);
            suggestionText = ` I noticed you were interested in ${recentProduct.name} earlier. Would you like to continue exploring ${productStore.name}?`;
          } else if (userPreferences.recentSearches.length > 0) {
            suggestionText = ` Recently, you've searched for "${userPreferences.recentSearches[0]}". Would you like to search for something similar?`;
          }

          return {
            text: `${moodAdjustment}I'd be happy to help you find what you're looking for! Could you tell me more specifically what kind of product or store you're interested in?${suggestionText}`,
            actionable: suggestionText.length > 0,
            action: suggestionText.length > 0 ? () => {
              if (userPreferences.favoriteCategories.length > 0) {
                const category = userPreferences.favoriteCategories[0];
                const stores = storeListings.filter(s => s.storeType === category);
                if (stores.length > 0) {
                  viewStoreDetails(stores[0].id);
                }
              } else if (userPreferences.viewedProducts.length > 0) {
                const recentProduct = userPreferences.viewedProducts[userPreferences.viewedProducts.length - 1];
                const store = storeListings.find(s => s.id === recentProduct.storeId);
                viewStoreDetails(store.id);
              } else if (userPreferences.recentSearches.length > 0) {
                handleSearch(userPreferences.recentSearches[0]);
                setIsSearching(true);
              }
            } : null,
            actionText: userPreferences.favoriteCategories.length > 0 ?
              `Explore ${userPreferences.favoriteCategories[0]}` :
              userPreferences.viewedProducts.length > 0 ?
              "Continue Exploring" :
              userPreferences.recentSearches.length > 0 ?
              `Search for "${userPreferences.recentSearches[0]}"` : null
          };
        } else if (msg.includes("deal") || msg.includes("discount") || msg.includes("offer")) {
          // Personalized deals based on user preferences
          let personalizedDeals = "";

          if (userPreferences.favoriteCategories.length > 0) {
            const favCategory = userPreferences.favoriteCategories[0];
            const relevantStores = storeListings.filter(s => s.storeType === favCategory);

            if (relevantStores.length > 0) {
              const store = relevantStores[0];
              if (store.discounts && store.discounts.length > 0) {
                personalizedDeals = ` Since you're interested in ${favCategory}, you might like this special offer from ${store.name}: "${store.discounts[0]}".`;
              } else if (store.offers) {
                personalizedDeals = ` Since you're interested in ${favCategory}, you might like this special offer from ${store.name}: "${store.offers}".`;
              }
            }
          }

          // Find stores with the best discounts across all categories
          const storesWithDiscounts = storeListings
            .filter(store => (store.discounts && store.discounts.length > 0) || store.offers)
            .sort((a, b) => {
              const aDiscountCount = a.discounts?.length || 0;
              const bDiscountCount = b.discounts?.length || 0;
              return bDiscountCount - aDiscountCount;
            })
            .slice(0, 3);

          let dealsText = "";
          if (storesWithDiscounts.length > 0) {
            dealsText = " Here are some current deals: ";
            storesWithDiscounts.forEach((store, index) => {
              if (index > 0) dealsText += " ";
              dealsText += `${store.name} has ${store.discounts ? `"${store.discounts[0]}"` : `"${store.offers}"`}${index < storesWithDiscounts.length - 1 ? "," : "."}`;
            });
          }

          return {
            text: `${moodAdjustment}I found some great deals for you!${dealsText}${personalizedDeals} Which one interests you?`,
            actionable: personalizedDeals.length > 0 || storesWithDiscounts.length > 0,
            action: () => {
              if (personalizedDeals.length > 0) {
                const category = userPreferences.favoriteCategories[0];
                const stores = storeListings.filter(s => s.storeType === category);
                if (stores.length > 0) {
                  viewStoreDetails(stores[0].id);
                }
              } else if (storesWithDiscounts.length > 0) {
                viewStoreDetails(storesWithDiscounts[0].id);
              }
            },
            actionText: personalizedDeals.length > 0 ?
              `View ${userPreferences.favoriteCategories[0].charAt(0).toUpperCase() + userPreferences.favoriteCategories[0].slice(1)} Deals` :
              storesWithDiscounts.length > 0 ?
              `View ${storesWithDiscounts[0].name} Deals` : "View All Deals",
            secondaryAction: storesWithDiscounts.length > 1 ? () => {
              setChatMessages(prev => [...prev, {
                id: Date.now(),
                type: "bot",
                text: "Here are stores with current offers:",
                timestamp: new Date()
              }]);

              setTimeout(() => {
                setChatMessages(prev => [...prev, {
                  id: Date.now() + 1,
                  type: "store-suggestions",
                  stores: storesWithDiscounts,
                  timestamp: new Date()
                }]);
              }, 500);
            } : null,
            secondaryActionText: storesWithDiscounts.length > 1 ? "See All Deals" : null
          };
        } else {
          // Truly intelligent personalized recommendation
          let recommendationText = "";
          let actionTarget = null;

          // Analyze user's context to make the best recommendation
          if (chatContext.intentConfidence.buying > 0.5) {
            // User is in buying mode - recommend based on category interest
            if (userPreferences.favoriteCategories.length > 0) {
              const category = userPreferences.favoriteCategories[0];
              const stores = storeListings.filter(s => s.storeType === category);
              if (stores.length > 0) {
                const store = stores[0];
                recommendationText = `Based on your interests, I'd recommend checking out ${store.name} for your ${category} needs. They have excellent options and are rated ${store.rating}/5.`;
                actionTarget = store.id;
              }
            }
          } else if (chatContext.intentConfidence.exploring > 0.5) {
            // User is exploring - recommend something new but relevant
            const viewedCategories = new Set(userPreferences.viewedProducts.map(p => {
              const store = storeListings.find(s => s.id === p.storeId);
              return store ? store.storeType : null;
            }).filter(Boolean));

            // Find an unviewed category with sophisticated algorithm
            const allCategories = ['grocery', 'electronics', 'restaurant', 'fashion', 'beauty', 'health'];
            const unviewedCategories = allCategories.filter(c => !viewedCategories.has(c));

            if (unviewedCategories.length > 0) {
              // Calculate category scores to find the best match
              const categoryScores = {};

              unviewedCategories.forEach(category => {
                // Start with base score
                let score = 1;

                // Boost score for categories that match time of day
                const currentHour = new Date().getHours();
                if (category === 'restaurant' && (currentHour >= 11 && currentHour <= 14 || currentHour >= 18 && currentHour <= 21)) {
                  score += 1;
                }

                // Boost score for categories that have high-rated stores nearby
                const categoryStores = storeListings.filter(s => s.storeType === category);
                if (categoryStores.some(s => parseFloat(s.distance) < 2 && s.rating >= 4.5)) {
                  score += 0.8;
                }

                // Boost score for categories that have deals
                if (categoryStores.some(s => s.discounts?.length > 0 || s.offers)) {
                  score += 0.5;
                }

                categoryScores[category] = score;
              });

              // Pick the highest scoring category
              const bestCategory = Object.entries(categoryScores)
                .sort((a, b) => b[1] - a[1])
                .map(entry => entry[0])[0];

              if (bestCategory) {
                const stores = storeListings
                  .filter(s => s.storeType === bestCategory)
                  .sort((a, b) => b.rating - a.rating);

                if (stores.length > 0) {
                  const store = stores[0];
                  recommendationText = `I think you might enjoy exploring something new! Have you considered checking out ${store.name}? They offer excellent ${bestCategory} options with a rating of ${store.rating}/5.`;
                  actionTarget = store.id;
                }
              }
            }
          } else if (chatContext.consecutiveQueries > 3) {
            // User has been chatting for a while - offer smart recommendation based on time of day
            const currentHour = new Date().getHours();
            let contextualRecommendation = "";

            if (currentHour >= 7 && currentHour < 11) {
              // Breakfast time
              const restaurants = storeListings.filter(s => s.storeType === 'restaurant');
              if (restaurants.length > 0) {
                const restaurant = restaurants[0];
                contextualRecommendation = `It's breakfast time! Would you like to check out ${restaurant.name}? They have excellent breakfast options.`;
                actionTarget = restaurant.id;
              }
            } else if (currentHour >= 11 && currentHour < 15) {
              // Lunch time
              const restaurants = storeListings.filter(s => s.storeType === 'restaurant');
              if (restaurants.length > 0) {
                const restaurant = restaurants[0];
                contextualRecommendation = `Perfect timing for lunch! ${restaurant.name} has some great lunch specials right now.`;
                actionTarget = restaurant.id;
              }
            } else if (currentHour >= 17 && currentHour < 22) {
              // Dinner time
              const restaurants = storeListings.filter(s => s.storeType === 'restaurant');
              if (restaurants.length > 0) {
                const restaurant = restaurants[0];
                contextualRecommendation = `It's dinner time! Would you like to explore the menu at ${restaurant.name}? They have excellent dinner options.`;
                actionTarget = restaurant.id;
              }
            } else {
              // Shopping time for other categories
              const stores = storeListings.filter(s => s.storeType !== 'restaurant');
              if (stores.length > 0) {
                const store = stores[Math.floor(Math.random() * stores.length)];
                contextualRecommendation = `This is a great time to explore ${store.name} for your ${store.storeType} needs. They have excellent options available.`;
                actionTarget = store.id;
              }
            }

            if (contextualRecommendation) {
              recommendationText = contextualRecommendation;
            }
          }

          // If we still don't have a recommendation, fall back to user preferences
          if (!recommendationText) {
            const userPreferredType = userPreferences.favoriteCategories.length > 0 ?
                                     userPreferences.favoriteCategories[0] :
                                     currentUserProfile.preferences.preferredStoreType;

            const recommendedStores = storeListings.filter(store =>
              store.storeType === userPreferredType
            );

            if (recommendedStores.length > 0) {
              // Use advanced ranking algorithm to find best store
              const rankedStores = recommendedStores.map(store => {
                // Calculate a composite score
                let score = 0;

                // Distance factor (closer is better, max 3 points)
                score += Math.max(0, 3 - parseFloat(store.distance));

                // Rating factor (0-5 points)
                score += store.rating;

                // Open status factor (0-1 point)
                score += store.openStatus / 100;

                // Discount/offers factor (0-1 point)
                score += store.discounts?.length > 0 || store.offers ? 1 : 0;

                return { store, score };
              }).sort((a, b) => b.score - a.score);

              const store = rankedStores[0].store;
              recommendationText = `Based on your preferences, I think you might like ${store.name}. They specialize in ${store.specialization} and are rated ${store.rating}/5. Would you like to see what they offer?`;
              actionTarget = store.id;
            } else {
              // Ultimate fallback - just recommend something interesting
              const randomStore = storeListings[Math.floor(Math.random() * storeListings.length)];
              recommendationText = `I found ${randomStore.name} that might interest you. They specialize in ${randomStore.specialization} and have a rating of ${randomStore.rating}/5. Would you like to check them out?`;
              actionTarget = randomStore.id;
            }
          }

          return {
            text: `${moodAdjustment}${recommendationText}`,
            actionable: actionTarget !== null,
            action: actionTarget !== null ? () => viewStoreDetails(actionTarget) : null,
            actionText: "View Store"
          };
        }
      };

      const response = generatePersonalizedResponse(currentMessage);

      // Generate unique ID for message
      const msgId = Date.now();

      const botMsg = {
        id: msgId,
        type: "bot",
        text: response.text,
        timestamp: new Date(),
        actionable: response.actionable,
        action: response.action,
        actionText: response.actionText,
        secondaryAction: response.secondaryAction,
        secondaryActionText: response.secondaryActionText
      };

      setChatMessages(prev => [...prev.filter(msg => msg.id !== 'typing-indicator'), botMsg]);
      setIsTyping(false);

      // Proactive suggestion if user has been inactive for a while (simulated here)
      if (chatContext.consecutiveQueries > 5 && userPreferences.aiSuggestions) {
        setTimeout(() => {
          // Add typing indicator for natural feel
          setChatMessages(prev => [...prev, {
            id: 'proactive-typing',
            type: 'typing',
            timestamp: new Date()
          }]);

          // Then add proactive suggestion
          setTimeout(() => {
            setChatMessages(prev => {
              // Remove typing indicator
              const filtered = prev.filter(msg => msg.id !== 'proactive-typing');

              // Generate personalized suggestion based on user preferences
              let suggestion = "";
              let action = null;
              let actionText = "";

              if (userPreferences.favoriteCategories.length > 0) {
                const category = userPreferences.favoriteCategories[0];
                const stores = storeListings.filter(s => s.storeType === category);
                if (stores.length > 0) {
                  suggestion = `By the way, I noticed you're interested in ${category}. Would you like to check out our latest collection at ${stores[0].name}?`;
                  action = () => viewStoreDetails(stores[0].id);
                  actionText = "View Collection";
                }
              } else if (userPreferences.viewedProducts.length > 0) {
                const recentProduct = userPreferences.viewedProducts[userPreferences.viewedProducts.length - 1];
                const store = storeListings.find(s => s.id === recentProduct.storeId);
                if (store) {
                  suggestion = `I see you were looking at ${recentProduct.name} earlier. Would you like to continue exploring ${store.name}?`;
                  action = () => viewStoreDetails(store.id);
                  actionText = "Continue Exploring";
                }
              } else {
                // Time-based suggestion
                const currentHour = new Date().getHours();
                if (currentHour >= 11 && currentHour <= 14) {
                  const restaurants = storeListings.filter(s => s.storeType === 'restaurant');
                  if (restaurants.length > 0) {
                    suggestion = `It's lunchtime! Would you like to check out some nearby restaurants like ${restaurants[0].name}?`;
                    action = () => viewStoreDetails(restaurants[0].id);
                    actionText = "View Restaurants";
                  }
                } else if (currentHour >= 17 && currentHour <= 21) {
                  const restaurants = storeListings.filter(s => s.storeType === 'restaurant');
                  if (restaurants.length > 0) {
                    suggestion = `Dinner time is approaching! Would you like to explore some dining options like ${restaurants[0].name}?`;
                    action = () => viewStoreDetails(restaurants[0].id);
                    actionText = "View Restaurants";
                  }
                }
              }

              if (suggestion) {
                return [...filtered, {
                  id: Date.now() + 1000,
                  type: "bot",
                  text: suggestion,
                  timestamp: new Date(),
                  actionable: action !== null,
                  action: action,
                  actionText: actionText,
                  isProactive: true
                }];
              }

              return filtered;
            });
          }, 800);
        }, 5000); // Wait 5 seconds before proactive suggestion
      }
    }, thinkingTime);
  }, [chatMessages, chatContext, currentMessage, username, userPreferences, storeListings, setChatMessages, viewStoreDetails, viewProductDetails, handleSearch]);

  const handleSuggestionClick = useCallback((suggestion) => {
    setCurrentMessage(suggestion);

    // Auto-send after a short delay
    setTimeout(() => {
      const fakeEvent = { preventDefault: () => {} };
      handleSendMessage(fakeEvent);
    }, 300);
  }, [handleSendMessage]);

  // Enhanced UI Components with Accessibility and Performance Optimizations

  // Card component with enhanced variants
  const Card = useCallback(({ children, className = "", variant = "default", onClick }) => {
    const variantClasses = {
      default: "bg-[linear-gradient(180deg,rgba(255,252,248,0.98),rgba(248,243,237,0.92))] border border-[#171b1a]/8",
      elevated: "bg-[linear-gradient(180deg,rgba(255,252,248,1),rgba(248,243,237,0.94))] border border-[#171b1a]/8 shadow-[0_18px_42px_rgba(24,25,24,0.07)]",
      highlight: "bg-[linear-gradient(180deg,rgba(255,252,248,1),rgba(248,243,237,0.94))] border border-[#a5633f]/30 shadow-[0_18px_42px_rgba(24,25,24,0.08)]",
      primary: "bg-[linear-gradient(180deg,#fbf6ef_0%,#f2e5d7_100%)] border border-[#d9c5b4]/60",
      secondary: "bg-[linear-gradient(180deg,#fff8f0_0%,#f6e7da_100%)] border border-[#e4cbbd]/60",
      accent: "bg-[linear-gradient(180deg,#f7efe6_0%,#efe1d6_100%)] border border-[#dbc8bb]/60",
    };

    return (
      <div
        className={`rounded-2xl shadow-sm overflow-hidden transition-all duration-200 ${variantClasses[variant]} ${onClick ? "cursor-pointer hover:shadow-md" : ""} ${className}`}
        onClick={onClick}
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
      >
        {children}
      </div>
    );
  }, []);

  // Chat typing indicator component with enhanced animation
  const TypingIndicator = useCallback(() => (
    <div className="flex items-center space-x-1 py-2 px-3 rounded-2xl bg-gray-100 w-fit">
      <motion.div
        className="w-2 h-2 bg-gray-400 rounded-full"
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 0.6, repeat: Infinity, repeatType: "loop", delay: 0 }}
      />
      <motion.div
        className="w-2 h-2 bg-gray-400 rounded-full"
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 0.6, repeat: Infinity, repeatType: "loop", delay: 0.15 }}
      />
      <motion.div
        className="w-2 h-2 bg-gray-400 rounded-full"
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 0.6, repeat: Infinity, repeatType: "loop", delay: 0.3 }}
      />
    </div>
  ), []);

  // Enhanced Button component with variants and accessibility
  const Button = useCallback(({
    children,
    onClick,
    variant = "primary",
    className = "",
    icon,
    fullWidth = false,
    disabled = false,
    size = "md",
    type = "button",
    ariaLabel
  }) => {
    const baseClasses = "rounded-2xl transition-all duration-150 flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-offset-2";

    const variantClasses = {
      primary: "bg-[#1f2b27] hover:bg-[#2b3a35] text-[#f8f1ea] shadow-sm focus:ring-[#1f2b27]",
      secondary: "bg-[linear-gradient(180deg,#fffaf4_0%,#f4e8db_100%)] hover:bg-[#f5ecdf] text-[#1f2b27] border border-[#d9c5b4] focus:ring-[#d9c5b4]",
      success: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm focus:ring-emerald-500",
      outlined: "bg-white/90 hover:bg-[#f7efe5] text-[#1f2b27] border border-[#1f2b27]/20 focus:ring-[#a5633f]",
      danger: "bg-red-500 hover:bg-red-600 text-white shadow-sm focus:ring-red-500",
      ghost: "bg-transparent hover:bg-[#f5eadf] text-[#1f2b27]",
      accent1: "bg-[#efe0d2] hover:bg-[#e8d3c3] text-[#8f553b] focus:ring-[#efe0d2]",
      accent2: "bg-[#e8ddd2] hover:bg-[#dfd0c2] text-[#5c4f47] focus:ring-[#e8ddd2]",
    };

    const sizeClasses = {
      sm: "px-2 py-1 text-xs",
      md: "px-4 py-2 text-sm",
      lg: "px-5 py-2.5 text-base",
      xl: "px-6 py-3 text-lg"
    };

    const disabledClasses = disabled ? "opacity-50 cursor-not-allowed" : "hover:scale-[1.02] active:scale-[0.98]";

    return (
      <button
        type={type}
        onClick={disabled ? undefined : onClick}
        disabled={disabled}
        className={`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${disabledClasses} ${fullWidth ? "w-full" : ""} ${className}`}
        aria-label={ariaLabel || children}
      >
        {icon && <span className="mr-2">{icon}</span>}
        {children}
      </button>
    );
  }, []);

  // Badge component with enhanced variants
  const Badge = useCallback(({ text, variant = "primary", size = "small", icon, className = "" }) => {
    const variantColors = {
      primary: "bg-[#1f2b27] text-[#f8f1ea]",
      secondary: "bg-[#f4e7da] text-[#5d4e45]",
      success: "bg-emerald-600 text-white",
      warning: "bg-amber-500 text-white",
      danger: "bg-red-500 text-white",
      info: "bg-blue-500 text-white",
      accent1: "bg-[#efe0d2] text-[#8f553b]",
      accent2: "bg-[#e8ddd2] text-[#5d4e45]",
      grocery: "bg-[#d9ebe4] text-[#35524b]",
      restaurant: "bg-[#efe0d2] text-[#8f553b]",
      electronics: "bg-[#dfe7e4] text-[#40554f]",
      fashion: "bg-[#f2e3d4] text-[#9a6749]",
      beauty: "bg-[#eaded8] text-[#70564a]",
      health: "bg-[#dcebe3] text-[#3f5e55]",
      outline: "bg-transparent border border-[#1f2b27]/18 text-[#5d4e45]",
    };

    const sizeClasses = {
      small: "text-xs px-2 py-0.5",
      medium: "text-sm px-2.5 py-1",
      large: "px-3 py-1.5",
    };

    return (
      <span
        className={`${variantColors[variant] || variantColors.primary} ${
          sizeClasses[size]
        } rounded-full flex items-center justify-center font-medium whitespace-nowrap ${className}`}
      >
        {icon && <span className="mr-1">{icon}</span>}
        {text}
      </span>
    );
  }, []);

  // Store Card Component with enhanced interactivity and loading states
  const StoreCard = useCallback(({ store, onViewDetails, isLoading }) => {
    if (isLoading) {
      return (
        <Card className="h-full animate-pulse">
          <div className="p-4">
            <div className="flex justify-between items-start">
              <div className="flex items-center">
                <div className="w-12 h-12 mr-3 rounded-xl bg-gray-200" />
                <div>
                  <div className="h-5 w-32 bg-gray-200 rounded mb-2" />
                  <div className="h-4 w-24 bg-gray-200 rounded" />
                </div>
              </div>
              <div className="h-6 w-16 bg-gray-200 rounded-full" />
            </div>
            <div className="mt-4 h-4 w-full bg-gray-200 rounded" />
            <div className="mt-2 h-4 w-5/6 bg-gray-200 rounded" />
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-24 w-full bg-gray-200 rounded-xl" />
              ))}
            </div>
            <div className="mt-4 flex justify-between gap-2">
              <div className="h-10 w-full bg-gray-200 rounded-xl" />
              <div className="h-10 w-full bg-gray-200 rounded-xl" />
            </div>
          </div>
        </Card>
      );
    }

    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        whileHover={{ y: -4 }}
      >
        <Card className="h-full">
          <div className="p-4">
            <div className="flex justify-between items-start">
              <div className="flex items-center">
                <div className="relative">
                  <img
                    src={store.imageUrl}
                    alt={store.name}
                    className="w-12 h-12 mr-3 rounded-xl p-1 bg-[#f8f6f0] shadow-sm object-contain"
                    loading="lazy"
                    onError={(event) =>
                      handleCardImageError(event, store.name || `store-${store.id}`)
                    }
                  />
                  <div
                    className="absolute bottom-0 right-0 w-3 h-3 rounded-full"
                    style={{
                      backgroundColor: store.openStatus > 85 ? '#4ade80' :
                                      store.openStatus > 70 ? '#facc15' : '#ef4444',
                      border: '1px solid white'
                    }}
                    title={`${store.openStatus > 85 ? 'Open' :
                            store.openStatus > 70 ? 'Closing Soon' : 'Limited Hours'}`}
                  />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-[#2b3939] line-clamp-1">
                    {store.name}
                  </h3>
                  <div className="flex items-center mt-1">
                    <div className="flex items-center text-amber-500">
                      <Star size={14} fill="currentColor" />
                      <span className="ml-1 text-sm font-medium">
                        {store.rating}
                      </span>
                    </div>
                    <span className="mx-2 text-gray-300">•</span>
                    <span className="text-sm text-gray-600 flex items-center">
                      <MapPin size={12} className="mr-1" />
                      {store.distance} km
                    </span>
                  </div>
                </div>
              </div>
              <Badge
                text={store.storeType.charAt(0).toUpperCase() + store.storeType.slice(1)}
                variant={store.storeType}
                size="medium"
              />
            </div>

            <div className="flex items-center justify-between mt-4 text-sm text-gray-600">
              <div className="flex items-center">
                <Clock size={14} className="mr-1" />
                <span>{store.openHours}</span>
              </div>
              <div className="flex items-center">
                <Truck size={14} className="mr-1" />
                <span>{store.delivery}</span>
              </div>
            </div>

            <p className="mt-3 text-sm text-gray-600 line-clamp-2">
              {store.description}
            </p>

            {store.products && (
              <div className="mt-4">
                <h4 className="text-sm font-medium text-[#2b3939] mb-2 flex items-center">
                  <ShoppingBasket size={14} className="mr-1" />
                  Popular Products
                </h4>
                <div className="flex space-x-2 overflow-x-auto pb-2 scrollbar-thin hide-scrollbar">
                  {store.products.slice(0, 3).map((product) => (
                    <motion.div
                      key={product.id}
                      className="flex-shrink-0 w-24 cursor-pointer"
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() =>
                        viewProductDetails({
                          ...product,
                          storeName: store.name,
                          storeId: store.id,
                          storeImage: store.imageUrl,
                        })
                      }
                    >
                      <div className="h-24 w-24 rounded-xl bg-[#f8f6f0] flex items-center justify-center overflow-hidden">
                        <img
                          src={withUnsplashParams(product.image)}
                          alt={product.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                          onError={(event) =>
                            handleCardImageError(event, product.name || `product-${product.id}`)
                          }
                        />
                      </div>
                      <p className="text-xs text-[#2b3939] mt-1 truncate">
                        {product.name}
                      </p>
                      <p className="text-xs font-medium text-[#2b3939]">
                        {product.price}
                      </p>
                    </motion.div>
                  ))}
                  <motion.div
                    className="flex-shrink-0 w-24 cursor-pointer"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => onViewDetails(store.id)}
                  >
                    <div className="h-24 w-24 rounded-xl bg-[#f8f6f0] flex items-center justify-center">
                      <p className="text-[#2b3939] text-xs font-medium">
                        View All
                      </p>
                    </div>
                  </motion.div>
                </div>
              </div>
            )}

            {store.discounts && store.discounts.length > 0 && (
              <div className="mt-3 bg-[#f8f6f0] rounded-xl p-2 text-xs">
                <div className="flex items-center font-medium text-[#2b3939] mb-1">
                  <Zap size={12} className="mr-1 text-amber-500" />
                  Current offers
                </div>
                <p className="text-gray-600 truncate">{store.discounts[0]}</p>
              </div>
            )}

            <div className="mt-4 flex justify-between gap-2">
              <Button
                variant="outlined"
                className="flex-1 py-2 text-sm"
                onClick={() => onViewDetails(store.id)}
                icon={<Eye size={14} />}
              >
                View Store
              </Button>
              <Button
                variant="primary"
                className="flex-1 py-2 text-sm"
                icon={<MessageSquare size={14} />}
                onClick={() => {
                  setChatOpen(true);
                  setCurrentMessage(`Tell me more about ${store.name}`);
                  setTimeout(() => {
                    const fakeEvent = { preventDefault: () => {} };
                    handleSendMessage(fakeEvent);
                  }, 300);
                }}
              >
                Chat
              </Button>
            </div>
          </div>
        </Card>
      </motion.div>
    );
  }, [viewProductDetails, handleSendMessage]);

  // Product Card Component with enhanced animation and loading state
  const ProductCard = useCallback(({ product, onClick, isLoading }) => {
    if (isLoading) {
      return (
        <div className="rounded-2xl bg-white shadow-md overflow-hidden border border-gray-100 animate-pulse">
          <div className="h-48 bg-gray-200"></div>
          <div className="p-3">
            <div className="flex justify-between items-start">
              <div>
                <div className="h-5 w-32 bg-gray-200 rounded mb-2"></div>
                <div className="h-4 w-24 bg-gray-200 rounded"></div>
              </div>
              <div className="h-5 w-16 bg-gray-200 rounded"></div>
            </div>
            <div className="flex items-center mt-2">
              <div className="w-5 h-5 rounded-full bg-gray-200 mr-1"></div>
              <div className="h-3 w-20 bg-gray-200 rounded"></div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <motion.div
        className="rounded-2xl bg-white shadow-md overflow-hidden border border-gray-100 cursor-pointer transition-all hover:shadow-lg"
        onClick={() => onClick(product)}
        whileHover={{ y: -4, boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)' }}
        whileTap={{ scale: 0.98 }}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        >
        <div className="group h-48 overflow-hidden relative">
          <img
            src={withUnsplashParams(product.image)}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
            loading="lazy"
            onError={(event) =>
              handleCardImageError(event, product.name || `product-${product.id}`)
            }
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
          <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <button className="p-1.5 bg-white rounded-full shadow-md text-[#2b3939]">
              <Eye size={16} />
            </button>
          </div>
        </div>
        <div className="p-3">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-medium text-[#2b3939] line-clamp-1">{product.name}</h3>
              <p className="text-sm text-gray-600">{product.category}</p>
            </div>
            <p className="font-semibold text-[#2b3939]">{product.price}</p>
          </div>
          <div className="flex items-center mt-2">
            <img
              src={withUnsplashParams(product.storeImage)}
              alt={product.storeName}
              className="w-5 h-5 rounded-full mr-1"
              loading="lazy"
              onError={(event) =>
                handleCardImageError(event, product.storeName || `store-${product.storeId}`)
              }
            />
            <span className="text-xs text-gray-500 truncate">{product.storeName}</span>
          </div>
        </div>
      </motion.div>
    );
  }, []);

  // Product Modal Component with enhanced UX and animations
  const ProductModal = useCallback(({ product, onClose }) => {
    if (!product) return null;

    const store = storeListings.find((s) => s.id === product.storeId);
    const [quantity, setQuantity] = useState(1);

    // Find similar products
    const similarProducts = useMemo(() => {
      if (!store || !store.products) return [];

      return store.products
        .filter(p =>
          p.id !== product.id &&
          (p.category === product.category ||
           p.name.toLowerCase().includes(product.name.toLowerCase().split(' ')[0])))
        .slice(0, 4);
    }, [product, store]);

    return (
      <motion.div
        className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="relative w-full max-w-2xl max-h-[90vh] overflow-auto bg-white rounded-2xl shadow-xl"
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0 }}
          transition={{ type: "spring", damping: 25 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white text-gray-800 hover:bg-gray-200 shadow-md focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>

          <div className="h-64 md:h-80 overflow-hidden relative">
            <img
              src={withUnsplashParams(product.image)}
              alt={product.name}
              className="w-full h-full object-cover"
              onError={(event) =>
                handleCardImageError(event, product.name || `product-${product.id}`)
              }
            />
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent h-24 pointer-events-none">
              <div className="absolute bottom-4 left-4">
                <Badge
                  text={product.category}
                  variant="primary"
                  size="medium"
                  className="shadow-md"
                />
              </div>
            </div>
          </div>

          <div className="p-6">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="text-2xl font-semibold text-[#2b3939]">
                  {product.name}
                </h2>
                <div className="flex items-center mt-1">
                  <span className="text-gray-500 text-sm flex items-center">
                    <Store size={14} className="mr-1" />
                    from {product.storeName}
                  </span>
                </div>
              </div>
              <div className="text-xl font-bold text-[#2b3939]">
                {product.price}
              </div>
            </div>

            <div className="mt-6 space-y-6">
              <div>
                <h3 className="text-lg font-medium text-[#2b3939] mb-2 flex items-center">
                  <FileText size={18} className="mr-2" />
                  Product Details
                </h3>
                <p className="text-gray-600">
                  This premium quality {product.name.toLowerCase()} is available
                  at {product.storeName}, located just {store?.distance}km away.
                  {store?.offers && ` Special offer: ${store.offers}`}
                </p>

                <div className="mt-4 flex items-center">
                  <div className="flex items-center space-x-2 mr-4">
                    <button
                      className="w-8 h-8 rounded-full flex items-center justify-center border border-gray-300 text-gray-600 hover:bg-gray-100"
                      onClick={() => setQuantity(q => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="w-8 text-center font-medium">{quantity}</span>
                    <button
                      className="w-8 h-8 rounded-full flex items-center justify-center border border-gray-300 text-gray-600 hover:bg-gray-100"
                      onClick={() => setQuantity(q => q + 1)}
                      aria-label="Increase quantity"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                  <div className="font-medium">
                    Total: {product.price.includes('/') ?
                      product.price :
                      `₹${(parsePriceString(product.price) * quantity).toLocaleString('en-IN')}`
                    }
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-medium text-[#2b3939] mb-2 flex items-center">
                  <Store size={18} className="mr-2" />
                  Store Information
                </h3>
                <div className="flex items-center bg-[#f8f6f0] rounded-xl p-3">
                  <img
                    src={withUnsplashParams(product.storeImage)}
                    alt={product.storeName}
                    className="w-12 h-12 rounded-xl mr-4 p-1 bg-white shadow-sm"
                    onError={(event) =>
                      handleCardImageError(event, product.storeName || `store-${product.storeId}`)
                    }
                  />
                  <div className="flex-1">
                    <div className="flex justify-between">
                      <p className="font-medium text-[#2b3939]">
                        {product.storeName}
                      </p>
                      <div className="flex items-center text-amber-500">
                        <Star size={14} fill="currentColor" />
                        <span className="ml-1">{store?.rating}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-2 text-xs text-gray-600">
                      <span className="flex items-center">
                        <MapPin size={12} className="mr-1" />
                        {store?.distance}km
                      </span>
                      <span className="flex items-center">
                        <Clock size={12} className="mr-1" />
                        {store?.openHours}
                      </span>
                      <span className="flex items-center">
                        <Truck size={12} className="mr-1" />
                        {store?.delivery}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {similarProducts.length > 0 && (
                <div>
                  <h3 className="text-lg font-medium text-[#2b3939] mb-2 flex items-center">
                    <ShoppingBag size={18} className="mr-2" />
                    Similar Products
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {similarProducts.map(p => (
                      <motion.div
                        key={p.id}
                        className="rounded-xl overflow-hidden border border-gray-100 cursor-pointer"
                        whileHover={{ y: -2, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                        onClick={() => {
                          setSelectedProduct({
                            ...p,
                            storeName: store.name,
                            storeId: store.id,
                            storeImage: store.imageUrl,
                          });
                        }}
                      >
                        <div className="h-24 overflow-hidden">
                          <img
                            src={withUnsplashParams(p.image)}
                            alt={p.name}
                            className="w-full h-full object-cover"
                            loading="lazy"
                            onError={(event) =>
                              handleCardImageError(event, p.name || `product-${p.id}`)
                            }
                          />
                        </div>
                        <div className="p-2">
                          <p className="text-xs font-medium line-clamp-1">{p.name}</p>
                          <p className="text-xs text-gray-600">{p.price}</p>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              {store?.offers && (
                <div className="bg-[#ffeefa] rounded-xl p-4">
                  <h3 className="text-sm font-medium text-[#2b3939] mb-1 flex items-center">
                    <Zap size={16} className="mr-1 text-pink-500" />
                    Special Offer
                  </h3>
                  <p className="text-sm text-gray-600">{store.offers}</p>
                </div>
              )}

              <div className="rounded-2xl border border-[#1d1714]/8 bg-[#fbf6f0] p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8c796d]">
                      Demo Wallet
                    </p>
                    <p className="mt-1 text-lg font-semibold text-[#221814]">
                      ₹{demoWalletBalance.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <Badge
                    text="Wallet ready"
                    variant="accent1"
                    icon={<Sparkles size={12} />}
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <Button
                  variant="secondary"
                  className="flex-1 py-3"
                  onClick={() => {
                    onClose();
                    viewStoreDetails(product.storeId);
                  }}
                  icon={<Store size={18} />}
                >
                  View Store
                </Button>
                <Button
                  variant="primary"
                  className="flex-1 py-3"
                  icon={<ShoppingCart size={18} />}
                  onClick={() => placeWalletOrder(product, quantity)}
                >
                  Pay from Wallet
                </Button>
                <Button
                  variant="secondary"
                  className="flex-1 py-3"
                  icon={<MessageSquare size={18} />}
                  onClick={() => {
                    onClose();
                    setChatOpen(true);
                    setCurrentMessage(
                      `I'm interested in ${product.name} from ${product.storeName}`
                    );
                    setTimeout(() => {
                      const fakeEvent = { preventDefault: () => {} };
                      handleSendMessage(fakeEvent);
                    }, 300);
                  }}
                >
                  Chat About Product
                </Button>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    );
  }, [
    demoWalletBalance,
    handleSendMessage,
    parsePriceString,
    placeWalletOrder,
    storeListings,
    viewStoreDetails,
  ]);

  // Store Details Modal Component with enhanced UI and interactions
  const StoreDetailsModal = useCallback(({ onClose }) => {
    const store = storeListings.find((d) => d.id === storeDetailsId);
    const [activeTab, setActiveTab] = useState('products');
    const [productCategoryFilter, setProductCategoryFilter] = useState('all');
    const [sortProductsBy, setSortProductsBy] = useState('popularity');

    if (!store) return null;

    const mergedReviews = [...(storeReviewsMap[store.id] || []), ...(store.reviews || [])];
    const averageRating = mergedReviews.length
      ? (
          mergedReviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) /
          mergedReviews.length
        ).toFixed(1)
      : Number(store.rating || 0).toFixed(1);
    const isFavorite = favoriteStoreIds.includes(store.id);

    // Get all unique product categories
    const categories = useMemo(() => {
      if (!store.products) return [];

      const uniqueCategories = Array.from(
        new Set(store.products.map(p => p.category))
      ).sort();

      return ['all', ...uniqueCategories];
    }, [store]);

    // Filter and sort products
    const filteredProducts = useMemo(() => {
      if (!store.products) return [];

      let filtered = store.products;

      // Apply category filter
      if (productCategoryFilter !== 'all') {
        filtered = filtered.filter(p => p.category === productCategoryFilter);
      }

      // Apply sorting
      if (sortProductsBy === 'price-low') {
        filtered = [...filtered].sort((a, b) => parsePriceString(a.price) - parsePriceString(b.price));
      } else if (sortProductsBy === 'price-high') {
        filtered = [...filtered].sort((a, b) => parsePriceString(b.price) - parsePriceString(a.price));
      } else if (sortProductsBy === 'name') {
        filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
      }
      // Default is 'popularity' which is the original order

      return filtered;
    }, [store, productCategoryFilter, sortProductsBy]);

    return (
      <motion.div
        className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="relative w-full max-w-4xl max-h-[90vh] overflow-auto bg-white rounded-2xl shadow-xl"
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0 }}
          transition={{ type: "spring", damping: 25 }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white text-gray-800 hover:bg-gray-200 shadow-md focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>

          <div className="h-64 bg-[#f8f6f0] relative overflow-hidden">
            {/* Decorative pattern */}
            <div className="absolute inset-0 opacity-10">
              <div className="absolute -top-16 -left-16 w-64 h-64 rounded-full bg-[#fdd6fd]"></div>
              <div className="absolute -bottom-16 -right-16 w-96 h-96 rounded-full bg-[#bce5ff]"></div>
            </div>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="bg-white rounded-2xl shadow-lg p-4 w-24 h-24 mb-3 flex items-center justify-center">
                <img
                  src={store.imageUrl}
                  alt={store.name}
                  className="w-16 h-16 object-contain"
                />
              </div>
              <h1 className="text-3xl font-bold text-[#2b3939] px-4">
                {store.name}
              </h1>
              <div className="flex items-center mt-2">
                <Badge
                  text={store.storeType.charAt(0).toUpperCase() + store.storeType.slice(1)}
                  variant={store.storeType}
                  size="medium"
                  className="mr-2"
                />
                  <div className="flex items-center text-amber-500 bg-white px-2 py-1 rounded-full shadow-sm">
                    <Star size={14} fill="currentColor" />
                    <span className="ml-1 font-medium text-sm">{averageRating}</span>
                  </div>
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-b border-gray-200 flex items-center overflow-x-auto hide-scrollbar">
            <button
              className={`px-4 py-2 whitespace-nowrap transition-colors ${activeTab === 'products' ? 'text-[#2b3939] font-medium border-b-2 border-[#2b3939]' : 'text-gray-500 hover:text-[#2b3939]'}`}
              onClick={() => setActiveTab('products')}
            >
              <ShoppingBag size={18} className="inline mr-2" />
              Products
            </button>
            <button
              className={`px-4 py-2 whitespace-nowrap transition-colors ${activeTab === 'info' ? 'text-[#2b3939] font-medium border-b-2 border-[#2b3939]' : 'text-gray-500 hover:text-[#2b3939]'}`}
              onClick={() => setActiveTab('info')}
            >
              <Info size={18} className="inline mr-2" />
              Store Info
            </button>
            <button
              className={`px-4 py-2 whitespace-nowrap transition-colors ${activeTab === 'reviews' ? 'text-[#2b3939] font-medium border-b-2 border-[#2b3939]' : 'text-gray-500 hover:text-[#2b3939]'}`}
              onClick={() => setActiveTab('reviews')}
            >
              <Star size={18} className="inline mr-2" />
              Reviews
            </button>
            <button
              className={`px-4 py-2 whitespace-nowrap transition-colors ${activeTab === 'location' ? 'text-[#2b3939] font-medium border-b-2 border-[#2b3939]' : 'text-gray-500 hover:text-[#2b3939]'}`}
              onClick={() => setActiveTab('location')}
            >
              <MapPin size={18} className="inline mr-2" />
              Location
            </button>
          </div>

          <div className="p-6">
            {activeTab === 'products' && (
              <>
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                  <div>
                    <h2 className="text-xl font-semibold text-[#2b3939] mb-1">
                      Available Products
                    </h2>
                    <p className="text-gray-600 text-sm">
                      {store.products ? `${store.products.length} products available` : 'No products available'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <div className="relative">
                      <select
                        className="appearance-none bg-[#f8f6f0] border border-[#e0ddcf] rounded-xl py-2 pl-4 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-[#2b3939] focus:border-[#2b3939]"
                        value={productCategoryFilter}
                        onChange={(e) => setProductCategoryFilter(e.target.value)}
                        aria-label="Filter by category"
                      >
                        {categories.map(category => (
                          <option key={category} value={category}>
                            {category === 'all' ? 'All Categories' : category}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none text-gray-500" />
                    </div>

                    <div className="relative">
                      <select
                        className="appearance-none bg-[#f8f6f0] border border-[#e0ddcf] rounded-xl py-2 pl-4 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-[#2b3939] focus:border-[#2b3939]"
                        value={sortProductsBy}
                        onChange={(e) => setSortProductsBy(e.target.value)}
                        aria-label="Sort products"
                      >
                        <option value="popularity">Sort by: Popularity</option>
                        <option value="price-low">Sort by: Price (Low to High)</option>
                        <option value="price-high">Sort by: Price (High to Low)</option>
                        <option value="name">Sort by: Name</option>
                      </select>
                      <ChevronDown size={14} className="absolute right-3 top-1/2 transform -translate-y-1/2 pointer-events-none text-gray-500" />
                    </div>
                  </div>
                </div>

                {store.products && store.products.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {filteredProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={{
                          ...product,
                          storeName: store.name,
                          storeId: store.id,
                          storeImage: store.imageUrl,
                        }}
                        onClick={(p) => {
                          onClose();
                          viewProductDetails(p);
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <ShoppingBag size={48} className="mx-auto mb-4 text-gray-300" />
                    <h3 className="text-lg font-medium text-[#2b3939] mb-1">No products available</h3>
                    <p className="text-gray-500">This store hasn't added any products yet.</p>
                  </div>
                )}
              </>
            )}

            {activeTab === 'info' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-semibold text-[#2b3939] mb-4">
                    About {store.name}
                  </h2>
                  <p className="text-gray-600 mb-4">{store.description}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Card className="p-4">
                      <h3 className="font-medium text-[#2b3939] mb-3 flex items-center">
                        <Info size={16} className="mr-2" />
                        Store Details
                      </h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-600">Store Type:</span>
                          <span className="font-medium text-[#2b3939]">{store.model}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Specialization:</span>
                          <span className="font-medium text-[#2b3939]">{store.specialization}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Years in Business:</span>
                          <span className="font-medium text-[#2b3939]">{store.businessYears} years</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Owner:</span>
                          <span className="font-medium text-[#2b3939]">{store.owner}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Maintenance Status:</span>
                          <span className="font-medium text-[#2b3939]">{store.maintenanceStatus}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Popular For:</span>
                          <span className="font-medium text-[#2b3939]">{store.popularFor}</span>
                        </div>
                      </div>
                    </Card>

                    <Card className="p-4">
                      <h3 className="font-medium text-[#2b3939] mb-3 flex items-center">
                        <Clock size={16} className="mr-2" />
                        Business Hours & Services
                      </h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-600">Opening Hours:</span>
                          <span className="font-medium text-[#2b3939]">{store.openHours}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Delivery:</span>
                          <span className="font-medium text-[#2b3939]">{store.delivery}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Payment Options:</span>
                          <span className="font-medium text-[#2b3939]">{store.paymentOptions}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Price Range:</span>
                          <span className="font-medium text-[#2b3939]">{store.priceRange}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Distance:</span>
                          <span className="font-medium text-[#2b3939]">{store.distance} km</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">ETA:</span>
                          <span className="font-medium text-[#2b3939]">{store.eta}</span>
                        </div>
                      </div>
                    </Card>
                  </div>
                </div>

                {store.offers && (
                  <Card variant="secondary" className="p-4">
                    <h3 className="font-medium text-[#2b3939] mb-2 flex items-center">
                      <Zap size={16} className="mr-2 text-pink-500" />
                      Current offers
                    </h3>
                    <p className="text-gray-700">{store.offers}</p>

                    {store.discounts && store.discounts.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {store.discounts.map((discount, index) => (
                          <div
                            key={index}
                            className="flex items-center bg-white rounded-lg p-2 border border-pink-100"
                          >
                            <div className="mr-2 text-pink-500">
                              <Sparkles size={16} />
                            </div>
                            <p className="text-sm">{discount}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                )}

                {store.weatherCondition && (
                  <Card variant="accent" className="p-4">
                    <h3 className="font-medium text-[#2b3939] mb-2 flex items-center">
                      <Sun size={16} className="mr-2 text-blue-500" />
                      Current Weather at Store
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                      <div className="bg-white rounded-lg p-3 text-center">
                        <p className="text-gray-500 mb-1">Condition</p>
                        <p className="font-medium text-[#2b3939]">{store.weatherCondition.condition}</p>
                      </div>
                      <div className="bg-white rounded-lg p-3 text-center">
                        <p className="text-gray-500 mb-1">Temperature</p>
                        <p className="font-medium text-[#2b3939]">{store.weatherCondition.temperature}</p>
                      </div>
                      <div className="bg-white rounded-lg p-3 text-center">
                        <p className="text-gray-500 mb-1">Wind Speed</p>
                        <p className="font-medium text-[#2b3939]">{store.weatherCondition.windSpeed}</p>
                      </div>
                      <div className="bg-white rounded-lg p-3 text-center">
                        <p className="text-gray-500 mb-1">Visibility</p>
                        <p className="font-medium text-[#2b3939]">{store.weatherCondition.visibility}</p>
                      </div>
                    </div>
                  </Card>
                )}
              </div>
            )}

            {activeTab === 'reviews' && (
              <div>
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-xl font-semibold text-[#2b3939]">
                    Customer Reviews
                  </h2>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<PlusCircle size={14} />}
                    onClick={() => {
                      const comment = window.prompt("Write a short review for this store:");
                      if (comment) {
                        submitStoreReview(store.id, 5, comment);
                      }
                    }}
                  >
                    Write a Review
                  </Button>
                </div>

                <div className="bg-[#f8f6f0] rounded-xl p-4 mb-6">
                  <div className="flex items-center">
                    <div className="mr-4 text-center">
                      <div className="text-3xl font-bold text-[#2b3939]">{averageRating}</div>
                      <div className="flex text-amber-500 justify-center mt-1">
                        {Array(5).fill(0).map((_, i) => (
                          <Star
                            key={i}
                            size={16}
                            fill={i < Math.floor(Number(averageRating)) ? "currentColor" : "none"}
                            className={i < Math.floor(Number(averageRating)) ? "text-amber-500" : "text-gray-300"}
                          />
                        ))}
                      </div>
                      <div className="text-sm text-gray-500 mt-1">
                        {mergedReviews.length || 0} reviews
                      </div>
                    </div>

                    <div className="flex-1">
                      <div className="space-y-1">
                        {[5, 4, 3, 2, 1].map(rating => {
                          const reviewsWithRating = mergedReviews.filter(r => Number(r.rating) === rating).length || 0;
                          const percentage = mergedReviews.length ?
                            (reviewsWithRating / mergedReviews.length) * 100 : 0;

                          return (
                            <div key={rating} className="flex items-center text-sm">
                              <div className="w-12 text-right mr-2">{rating} stars</div>
                              <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-amber-500 rounded-full"
                                  style={{ width: `${percentage}%` }}
                                ></div>
                              </div>
                              <div className="w-12 text-right ml-2 text-gray-500">
                                {reviewsWithRating}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  {mergedReviews.length > 0 ? (
                    mergedReviews.map((review, index) => (
                      <Card key={index} className="p-4">
                        <div className="flex justify-between">
                          <div className="font-medium text-[#2b3939] flex items-center">
                            <User size={16} className="mr-2 text-gray-500" />
                            {review.user}
                          </div>
                          <div className="flex items-center text-amber-500">
                            {Array(5).fill(0).map((_, i) => (
                              <Star
                                key={i}
                                size={14}
                                fill={i < review.rating ? "currentColor" : "none"}
                                className={i < review.rating ? "text-amber-500" : "text-gray-300"}
                              />
                            ))}
                          </div>
                        </div>
                        <p className="text-sm text-gray-600 mt-2">{review.comment}</p>
                        <div className="flex justify-between items-center mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500">
                          <span>2 weeks ago</span>
                          <div className="flex space-x-2">
                            <button className="flex items-center hover:text-[#2b3939]">
                              <ThumbsUp size={12} className="mr-1" />
                              Helpful
                            </button>
                            <button className="flex items-center hover:text-[#2b3939]">
                              <Share size={12} className="mr-1" />
                              Share
                            </button>
                          </div>
                        </div>
                      </Card>
                    ))
                  ) : (
                    <div className="text-center py-8">
                      <Star size={36} className="mx-auto mb-3 text-gray-300" />
                      <h3 className="text-lg font-medium text-[#2b3939] mb-1">No reviews yet</h3>
                      <p className="text-gray-500 mb-4">Be the first to share your experience!</p>
                      <Button
                        variant="primary"
                        icon={<PlusCircle size={16} />}
                        onClick={() => {
                          const comment = window.prompt("Write a short review for this store:");
                          if (comment) {
                            submitStoreReview(store.id, 5, comment);
                          }
                        }}
                      >
                        Write a Review
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'location' && (
              <div>
                <h2 className="text-xl font-semibold text-[#2b3939] mb-4">
                  Store Location
                </h2>

                <div className="rounded-2xl overflow-hidden h-64 mb-6 border border-gray-200 shadow-lg">
                  <MapContainer
                    center={[store.location.latitude, store.location.longitude]}
                    zoom={15}
                    className="h-64 w-full"
                    style={{ background: "#f9f9f9" }}
                    zoomAnimation={false}
                    markerZoomAnimation={false}
                    fadeAnimation={false}
                  >
                    <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                    <Marker
                      position={[store.location.latitude, store.location.longitude]}
                      icon={createStoreIcon(store.storeType)}
                    >
                      <Popup>
                        <div className="font-medium">{store.name}</div>
                        <div className="text-sm">{store.specialization}</div>
                        <div className="text-sm">{store.openHours}</div>
                      </Popup>
                    </Marker>
                    {userLocation && (
                      <>
                        <Marker
                          position={[userLocation.latitude, userLocation.longitude]}
                        >
                          <Popup>Your location</Popup>
                        </Marker>
                        <Circle
                          center={[userLocation.latitude, userLocation.longitude]}
                          radius={1000}
                          pathOptions={{
                            fillColor: "#bce5ff",
                            fillOpacity: 0.1,
                            weight: 1,
                            color: "#2b3939",
                          }}
                        />
                      </>
                    )}
                  </MapContainer>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  <Card className="p-4">
                    <h3 className="font-medium text-[#2b3939] mb-2 flex items-center">
                      <MapPin size={16} className="mr-2 text-red-500" />
                      Distance & Travel
                    </h3>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Distance from You:</span>
                        <span className="font-medium text-[#2b3939]">{store.distance} km</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Estimated Time:</span>
                        <span className="font-medium text-[#2b3939]">{store.eta}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Location:</span>
                        <span className="font-medium text-[#2b3939]">
                          {store.location.latitude.toFixed(4)}, {store.location.longitude.toFixed(4)}
                        </span>
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      className="w-full mt-3 py-2"
                      icon={<Navigation size={14} />}
                      onClick={() => {
                        if (userLocation) {
                          const destination = `${store.location.latitude},${store.location.longitude}`;
                          const origin = `${userLocation.latitude},${userLocation.longitude}`;
                          const url = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=driving`;
                          window.open(url, '_blank');
                        }
                      }}
                    >
                      Get Directions
                    </Button>
                  </Card>

                  <Card className="p-4">
                    <h3 className="font-medium text-[#2b3939] mb-2 flex items-center">
                      <Share size={16} className="mr-2 text-blue-500" />
                      Share & Save
                    </h3>
                    <p className="text-sm text-gray-600 mb-3">
                      Share this store with friends or save it to your favorites for quick access.
                    </p>
                    <div className="flex space-x-2">
                      <Button
                        variant="secondary"
                        className="flex-1"
                        size="sm"
                        icon={<Share size={14} />}
                        onClick={() => {
                          navigator.clipboard.writeText(window.location.href);
                          // Show toast notification
                          alert("Store link copied to clipboard!");
                        }}
                      >
                        Share
                      </Button>
                      <Button
                        variant="secondary"
                        className="flex-1"
                        size="sm"
                        icon={<Heart size={14} />}
                        onClick={() => toggleFavoriteStore(store.id)}
                      >
                        {isFavorite ? "Saved" : "Save"}
                      </Button>
                    </div>
                  </Card>
                </div>

                {store.weatherCondition && (
                  <Card variant="accent" className="p-4 mb-6">
                    <h3 className="font-medium text-[#2b3939] mb-2 flex items-center">
                      <Sun size={16} className="mr-2 text-yellow-500" />
                      Weather at Store Location
                    </h3>
                    <div className="flex items-center">
                      <div className="mr-4 text-center">
                        <div className="text-2xl font-bold text-[#2b3939]">{store.weatherCondition.temperature}</div>
                        <div className="text-sm text-gray-600">{store.weatherCondition.condition}</div>
                      </div>
                      <div className="flex-1 grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <div className="text-gray-500">Wind Speed</div>
                          <div className="font-medium">{store.weatherCondition.windSpeed}</div>
                        </div>
                        <div>
                          <div className="text-gray-500">Visibility</div>
                          <div className="font-medium">{store.weatherCondition.visibility}</div>
                        </div>
                      </div>
                    </div>
                  </Card>
                )}
              </div>
            )}

            <div className="flex gap-3 pt-6 mt-6 border-t border-gray-100">
              <Button
                variant="secondary"
                className="flex-1 py-3"
                onClick={onClose}
                icon={<ChevronLeft size={18} />}
              >
                Back
              </Button>
              <Button
                variant="primary"
                className="flex-1 py-3"
                icon={<MessageSquare size={18} />}
                onClick={() => {
                  onClose();
                  setChatOpen(true);
                  setCurrentMessage(`Tell me more about ${store.name}`);
                  setTimeout(() => {
                    const fakeEvent = { preventDefault: () => {} };
                    handleSendMessage(fakeEvent);
                  }, 300);
                }}
              >
                Chat About Store
              </Button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    );
  }, [
    favoriteStoreIds,
    storeDetailsId,
    storeListings,
    createStoreIcon,
    handleSendMessage,
    parsePriceString,
    storeReviewsMap,
    submitStoreReview,
    toggleFavoriteStore,
    userLocation,
    ProductCard
  ]);

  // ChatWidget Component with enhanced UX and performance
  const ChatWidget = useCallback(() => {
    // Get chat suggestions based on user preferences and context
    const getChatSuggestions = () => {
      // Base suggestions
      const baseSuggestions = chatSuggestions.slice(0, 2);

      // Personalized suggestions based on preferences
      const personalizedSuggestions = [];

      // Add category-based suggestions
      if (userPreferences.favoriteCategories.length > 0) {
        const category = userPreferences.favoriteCategories[0];
        personalizedSuggestions.push(`Find best ${category} items nearby`);
      }

      // Add time-based suggestions
      const currentHour = new Date().getHours();
      if (currentHour >= 7 && currentHour < 11) {
        personalizedSuggestions.push("Where can I get breakfast?");
      } else if (currentHour >= 11 && currentHour < 15) {
        personalizedSuggestions.push("Show lunch options nearby");
      } else if (currentHour >= 17 && currentHour < 22) {
        personalizedSuggestions.push("Find dinner places");
      }

      // Add recently viewed product suggestion
      if (userPreferences.viewedProducts.length > 0) {
        const recentProduct = userPreferences.viewedProducts[userPreferences.viewedProducts.length - 1];
        personalizedSuggestions.push(`Similar to ${recentProduct.name}`);
      }

      // Add previous search term suggestions
      if (userPreferences.recentSearches.length > 0) {
        personalizedSuggestions.push(`Search for ${userPreferences.recentSearches[0]}`);
      }

      // Combine suggestions, prioritizing personalized ones
      const combinedSuggestions = [...personalizedSuggestions, ...baseSuggestions];

      // Return unique suggestions
      return Array.from(new Set(combinedSuggestions)).slice(0, 3);
    };

    return (
      <motion.div
        className={`fixed bottom-0 ${chatOpen ? "right-0 left-0 sm:left-auto" : "right-4"} z-[100] transition-all duration-300`}
        initial={chatOpen ? { opacity: 0, y: 20 } : { opacity: 0, scale: 0.9 }}
        animate={chatOpen ? { opacity: 1, y: 0 } : { opacity: 1, scale: 1 }}
        transition={{ type: "spring", damping: 25 }}
      >
        {!chatOpen ? (
          <motion.button
            onClick={() => setChatOpen(true)}
            className="mb-4 p-3 sm:p-4 rounded-full bg-[#2b3939] text-white shadow-lg hover:bg-[#364646] transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#2b3939]"
            aria-label="Open chat"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
          >
            <MessageSquare size={20} className="sm:w-6 sm:h-6" />
          </motion.button>
        ) : (
          <motion.div
            className="bg-white rounded-t-2xl shadow-xl w-full sm:w-96 overflow-hidden border border-gray-200 flex flex-col h-[80vh] sm:h-[520px] max-h-[80vh]"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ type: "spring", damping: 25 }}
          >
            <div className="bg-[#2b3939] text-white p-3 sm:p-4 flex justify-between items-center">
              <div className="flex items-center">
                <Sparkles size={18} className="mr-2 sm:w-5 sm:h-5" />
                <h3 className="font-medium text-sm sm:text-base">Chat with {assistantName}</h3>
              </div>
              <button
                onClick={() => setChatOpen(false)}
                className="p-1 rounded-full hover:bg-[#3d4f4f] transition-colors"
                aria-label="Close chat"
              >
                <X size={18} className="sm:w-5 sm:h-5" />
              </button>
            </div>

            <div
              ref={chatContainerRef}
              className="flex-1 p-3 sm:p-4 overflow-y-auto bg-[#f8f6f0]"
            >
              {chatMessages.map((msg) => (
                <motion.div
                  key={msg.id}
                  className={`mb-3 sm:mb-4 ${
                    msg.type === "user" ? "ml-auto max-w-[80%] sm:max-w-[85%]" :
                    msg.type === "product-suggestions" || msg.type === "store-suggestions" ? "w-full" :
                    "mr-auto max-w-[80%] sm:max-w-[85%]"
                  } ${msg.isProactive ? "animate-pulse" : ""}`}
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.2 }}
                >
                  {msg.type === "typing" ? (
                    <TypingIndicator />
                  ) : msg.type === "product-suggestions" ? (
                    <div className="bg-white rounded-xl sm:rounded-2xl p-2 sm:p-3 border border-gray-200 shadow-sm">
                      <div className="flex gap-2 overflow-x-auto py-1 pb-2 hide-scrollbar">
                        {msg.products.map(product => (
                          <motion.div
                            key={product.id}
                            className="flex-shrink-0 w-28 sm:w-32 cursor-pointer bg-[#f8f6f0] rounded-lg p-2"
                            whileHover={{ y: -4 }}
                            whileTap={{ scale: 0.98 }}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.3 }}
                            onClick={() => viewProductDetails(product)}
                          >
                            <div className="h-20 sm:h-24 w-full rounded-lg overflow-hidden mb-2">
                              <img
                                src={withUnsplashParams(product.image)}
                                alt={product.name}
                                className="h-full w-full object-cover"
                                loading="lazy"
                                onError={(event) =>
                                  handleCardImageError(event, product.name || `product-${product.id}`)
                                }
                              />
                            </div>
                            <div className="text-xs font-medium truncate">{product.name}</div>
                            <div className="text-xs">{product.price}</div>
                            <div className="mt-1 flex items-center">
                              <img
                                src={withUnsplashParams(product.storeImage)}
                                alt={product.storeName}
                                className="w-3 h-3 mr-1 rounded-full object-cover"
                                loading="lazy"
                                onError={(event) =>
                                  handleCardImageError(event, product.storeName || `store-${product.storeId}`)
                                }
                              />
                              <span className="text-[10px] text-gray-500 truncate">{product.storeName}</span>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  ) : msg.type === "store-suggestions" ? (
                    <div className="bg-white rounded-xl sm:rounded-2xl p-2 sm:p-3 border border-gray-200 shadow-sm">
                      <div className="grid grid-cols-2 gap-2">
                        {msg.stores.map(store => (
                          <motion.div
                            key={store.id}
                            className="cursor-pointer bg-[#f8f6f0] rounded-lg p-2 flex items-center"
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.98 }}
                            initial={{ opacity: 0, y: 8, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.3 }}
                            onClick={() => viewStoreDetails(store.id)}
                          >
                            <img
                              src={withUnsplashParams(store.imageUrl)}
                              alt={store.name}
                              className="w-6 h-6 sm:w-8 sm:h-8 mr-1 sm:mr-2 rounded-full object-cover"
                              loading="lazy"
                              onError={(event) =>
                                handleCardImageError(event, store.name || `store-${store.id}`)
                              }
                            />
                            <div>
                              <div className="text-[10px] sm:text-xs font-medium truncate">{store.name}</div>
                              <div className="text-[8px] sm:text-[10px] text-gray-500">{store.distance}km • {store.rating}★</div>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <motion.div
                        initial={{ scale: 0.96, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.2 }}
                        className={`rounded-xl sm:rounded-2xl p-2 sm:p-3 ${
                          msg.type === "user"
                            ? "bg-[#2b3939] text-white"
                            : "bg-white text-[#2b3939] border border-gray-200"
                        } ${msg.isProactive ? "border-l-4 border-l-[#fdd6fd] shadow-md" : ""}`}
                      >
                        <p className="whitespace-pre-line text-xs sm:text-sm">{msg.text}</p>

                        {/* Action buttons with improved layout */}
                        {(msg.actionable || msg.secondaryAction) && (
                          <div className={`mt-2 sm:mt-3 flex ${msg.secondaryAction ? "space-x-1 sm:space-x-2" : ""}`}>
                            {msg.actionable && (
                              <motion.button
                                whileHover={{ scale: 1.03 }}
                                whileTap={{ scale: 0.97 }}
                                className={`py-1 sm:py-1.5 px-2 sm:px-3 ${msg.secondaryAction ? "flex-1" : "w-full"} bg-[#2b3939] hover:bg-[#3d4f4f] text-white rounded-lg sm:rounded-xl text-xs sm:text-sm font-medium text-center transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#2b3939]`}
                                onClick={msg.action}
                              >
                                {msg.actionText || "View Details"}
                              </motion.button>
                            )}

                            {msg.secondaryAction && (
                              <motion.button
                                whileHover={{ scale: 1.03 }}
                                whileTap={{ scale: 0.97 }}
                                className="flex-1 py-1 sm:py-1.5 px-2 sm:px-3 bg-[#f8f6f0] hover:bg-[#eeece6] text-[#2b3939] rounded-lg sm:rounded-xl text-xs sm:text-sm font-medium text-center transition-colors border border-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-gray-300"
                                onClick={msg.secondaryAction}
                              >
                                {msg.secondaryActionText || "More Options"}
                              </motion.button>
                            )}
                          </div>
                        )}
                      </motion.div>
                      <div
                        className={`text-[10px] sm:text-xs mt-1 text-gray-500 ${
                          msg.type === "user" ? "text-right" : "text-left"
                        }`}
                      >
                        {msg.timestamp.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    </>
                  )}
                </motion.div>
              ))}
              {isTyping && (
                <div className="max-w-[85%] mr-auto">
                  <TypingIndicator />
                </div>
              )}
            </div>

            <div className="p-2 sm:p-3 border-t border-gray-200 bg-white">
              <div className="mb-2 flex flex-wrap gap-1 sm:gap-2">
                {/* Dynamic personalized chat suggestions */}
                {getChatSuggestions().map((suggestion, index) => (
                  <motion.button
                    key={index}
                    onClick={() => handleSuggestionClick(suggestion)}
                    className="bg-[#f8f6f0] text-[#2b3939] px-2 sm:px-3 py-1 rounded-full text-xs hover:bg-[#eeece6] transition-colors text-[10px] sm:text-xs focus:outline-none focus:ring-2 focus:ring-[#2b3939] focus:ring-offset-1"
                    whileHover={{ scale: 1.05, backgroundColor: '#eeece6' }}
                    whileTap={{ scale: 0.95 }}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: index * 0.1 }}
                  >
                    {suggestion}
                  </motion.button>
                ))}
              </div>
              <form onSubmit={handleSendMessage} className="flex gap-1 sm:gap-2">
                <input
                  type="text"
                  value={currentMessage}
                  onChange={(e) => setCurrentMessage(e.target.value)}
                  placeholder={`Ask the ${assistantName}${userPreferences.favoriteCategories.length > 0 ? ` about ${userPreferences.favoriteCategories[0]}` : " about stores, products, or orders"}...`}
                  className="flex-1 py-1.5 sm:py-2 px-2 sm:px-3 text-xs sm:text-sm border border-gray-300 rounded-lg sm:rounded-xl focus:outline-none focus:border-[#2b3939] focus:ring-1 focus:ring-[#2b3939] transition-colors"
                  aria-label="Chat message input"
                />
                <motion.button
                  whileHover={{ scale: 1.05, backgroundColor: '#364646' }}
                  whileTap={{ scale: 0.95 }}
                  type="submit"
                  className="bg-[#2b3939] text-white p-1.5 sm:p-2 rounded-lg sm:rounded-xl flex items-center justify-center shadow-sm hover:bg-[#364646] transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#2b3939]"
                  aria-label="Send message"
                  disabled={!currentMessage.trim()}
                >
                  <Send size={16} className="sm:w-[18px] sm:h-[18px]" />
                </motion.button>
              </form>
            </div>
          </motion.div>
        )}
      </motion.div>
    );
  }, [
    chatOpen,
    chatMessages,
    currentMessage,
    isTyping,
    userPreferences,
    handleSendMessage,
    handleSuggestionClick,
    viewProductDetails,
    viewStoreDetails,
    TypingIndicator
  ]);

  // Mobile Navigation Component with enhanced animations
  const MobileNavigation = useCallback(() => {
    const tabs = [
      { id: "home", label: "Home", icon: <Home size={20} /> },
      { id: "stores", label: "Stores", icon: <Store size={20} /> },
      { id: "orders", label: "Orders", icon: <Package size={20} /> },
      { id: "schedule", label: "Schedule", icon: <CalendarIcon size={20} /> },
      { id: "profile", label: "Profile", icon: <User size={20} /> },
    ];

    return (
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-gray-200 shadow-lg">
        <div className="flex justify-around">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center py-3 px-4 w-1/5 transition-all relative ${
                activeTab === tab.id ? "text-[#2b3939]" : "text-gray-500"
              }`}
              aria-label={tab.label}
              aria-current={activeTab === tab.id ? "page" : undefined}
            >
              <motion.div
                initial={{ scale: 1 }}
                whileTap={{ scale: 0.9 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col items-center"
              >
                {tab.icon}
                <span className="text-xs mt-1">{tab.label}</span>
              </motion.div>

              {activeTab === tab.id && (
                <motion.div
                  layoutId="mobile-tab-indicator"
                  className="absolute bottom-0 left-1/4 right-1/4 h-1 bg-[#2b3939] rounded-full"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.3 }}
                />
              )}

              {activeTab === tab.id && (
                <motion.div
                  layoutId="mobile-tab-highlight"
                  className="absolute -top-1 -left-1 -right-1 -bottom-1 bg-[#f8f6f0] rounded-lg -z-10"
                  initial={{ scale: 0.95 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.2 }}
                />
              )}
            </button>
          ))}
        </div>
      </div>
    );
  }, [activeTab]);

  // User Profile Menu Component with enhanced animation and content
  const UserProfileMenu = useCallback(() => {
    if (!showUserProfile) return null;

    return (
      <motion.div
        className="fixed inset-0 z-[70] flex items-start justify-end bg-black/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setShowUserProfile(false)}
      >
        <motion.div
          initial={{ x: 300, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 300, opacity: 0 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          className="h-full w-full overflow-y-auto bg-[linear-gradient(180deg,#fffaf4_0%,#f4eadf_100%)] p-5 shadow-[0_18px_80px_rgba(23,19,16,0.18)] sm:w-[26rem] sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-semibold text-[#2b3939]">Profile</h2>
            <button
              onClick={() => setShowUserProfile(false)}
              className="p-2 rounded-full transition-colors hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
              aria-label="Close profile menu"
            >
              <X size={20} />
            </button>
          </div>

          <div className="mb-5 rounded-[28px] border border-[#1d1714]/8 bg-[linear-gradient(135deg,rgba(255,255,255,0.95),rgba(245,234,223,0.92))] p-5 shadow-[0_18px_55px_rgba(33,24,18,0.08)]">
            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                <div className="flex h-20 w-20 items-center justify-center rounded-[26px] bg-[linear-gradient(135deg,#1f2b27,#3c5049)] text-3xl font-semibold text-white shadow-[0_14px_30px_rgba(31,43,39,0.2)]">
                  {userProfileInitial}
                </div>
                <div className="absolute -bottom-2 -right-2 flex h-8 w-8 items-center justify-center rounded-full border-4 border-[#fffaf4] bg-[#ba6a4c] text-white shadow-sm" title="Upload photo">
                  <PlusCircle size={14} />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge
                    text={currentUserProfile.membershipTier}
                    variant="accent1"
                    icon={<Sparkles size={12} />}
                  />
                  <span className="rounded-full bg-[#f2e2d3] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8e5b43]">
                    Active profile
                  </span>
                </div>
                <h3 className="truncate text-xl font-semibold text-[#221814]">
                  {currentUserProfile.name}
                </h3>
                <p className="truncate text-sm text-[#69574e]">
                  {currentUserProfile.email}
                </p>
                <p className="mt-3 text-sm leading-6 text-[#564840]">
                  Orders, addresses, and alerts are all kept here so checkout stays quick and local.
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { label: "Orders", value: currentUserProfile.statistics.totalOrders },
                { label: "Spent", value: currentUserProfile.statistics.totalSpent },
                { label: "Status", value: currentUserProfile.statistics.lastActive },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/70 bg-white/75 px-3 py-3 text-center shadow-sm"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c796d]">
                    {item.label}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#221814]">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <Card className="mb-4 rounded-[24px] border border-[#1d1714]/8 bg-white/85 p-4 shadow-[0_14px_35px_rgba(27,20,15,0.05)]">
            <h4 className="mb-3 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#7a665b]">
              <FileText size={16} className="mr-2 text-[#ba6a4c]" />
              Account Information
            </h4>
            <div className="space-y-3 text-sm">
              {[
                ["Phone", currentUserProfile.phone],
                ["Joined", currentUserProfile.joinedDate],
                ["Total orders", currentUserProfile.statistics.totalOrders],
                ["Total spent", currentUserProfile.statistics.totalSpent],
                ["Preferred store", currentUserProfile.statistics.favoriteStore],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-center justify-between rounded-2xl border border-[#1d1714]/8 bg-[#fbf6f0] px-3 py-3"
                >
                  <span className="text-[#7a665b]">{label}</span>
                  <span className="max-w-[58%] text-right font-medium text-[#221814]">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="mb-4 rounded-[24px] border border-[#1d1714]/8 bg-white/85 p-4 shadow-[0_14px_35px_rgba(27,20,15,0.05)]">
            <h4 className="mb-3 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#7a665b]">
              <Heart size={16} className="mr-2 text-[#ba6a4c]" />
              Saved Locations
            </h4>
            <div className="space-y-3 text-gray-700">
              {currentUserProfile.savedLocations.map((location, index) => (
                <motion.div
                  key={index}
                  className="flex items-center rounded-2xl border border-[#1d1714]/8 bg-[#fbf6f0] p-3 transition-colors hover:bg-white"
                  whileHover={{ x: 5 }}
                >
                  <div className="mr-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-white shadow-sm">
                    <MapPin size={16} className="text-[#ba6a4c]" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium text-[#221814]">{location.name}</div>
                    <div className="max-w-full truncate text-xs text-[#806d63]">
                      {location.address}
                    </div>
                  </div>
                </motion.div>
              ))}
              <button className="mt-2 flex w-full items-center justify-center rounded-2xl border border-dashed border-[#d7c4b8] bg-white/60 p-3 text-sm font-medium text-[#7a665b] transition-colors hover:bg-white hover:text-[#221814]">
                <PlusCircle size={14} className="mr-2" />
                Add New Location
              </button>
            </div>
          </Card>

          <Card className="mb-4 rounded-[24px] border border-[#1d1714]/8 bg-white/85 p-4 shadow-[0_14px_35px_rgba(27,20,15,0.05)]">
            <h4 className="mb-3 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#7a665b]">
              <Star size={16} className="mr-2 text-[#ba6a4c]" />
              Membership Benefits
            </h4>
            <ul className="space-y-2 text-gray-700">
              {currentUserProfile.membershipBenefits.map((benefit, index) => (
                <li key={index} className="flex items-center rounded-2xl bg-[#fbf6f0] px-3 py-3">
                  <Zap size={14} className="mr-2 text-[#ba6a4c]" />
                  {benefit}
                </li>
              ))}
            </ul>
            <Button
              variant="accent1"
              size="sm"
              className="mt-4 w-full"
              icon={<Sparkles size={14} />}
            >
              Upgrade Membership
            </Button>
          </Card>

          <Card className="mb-4 rounded-[24px] border border-[#1d1714]/8 bg-white/85 p-4 shadow-[0_14px_35px_rgba(27,20,15,0.05)]">
            <h4 className="mb-3 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#7a665b]">
              <Bell size={16} className="mr-2 text-[#ba6a4c]" />
              Notifications
            </h4>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-700">Order Updates</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" defaultChecked />
                  <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#2b3939]"></div>
                </label>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-700">Promotions & Deals</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" defaultChecked />
                  <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#2b3939]"></div>
                </label>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-700">Store Recommendations</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" />
                  <div className="w-9 h-5 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#2b3939]"></div>
                </label>
              </div>
            </div>
          </Card>

          <div className="mt-6 flex justify-between gap-3">
            <Button
              variant="secondary"
              icon={<Settings size={16} />}
              fullWidth
              className="py-3"
            >
              Settings
            </Button>
            <Button
              variant="primary"
              icon={<X size={16} />}
              fullWidth
              className="py-3"
              onClick={handleLogout}
            >
              Log Out
            </Button>
          </div>
        </motion.div>
      </motion.div>
    );
  }, [showUserProfile, currentUserProfile, userProfileInitial, handleLogout, Card, Button, Badge]);

  const ProfileEditorModal = useCallback(() => {
    if (!showProfileEditor) return null;

    return (
      <motion.div
        className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setShowProfileEditor(false)}
      >
        <motion.div
          className="w-full max-w-xl rounded-[28px] border border-[#1d1714]/8 bg-[linear-gradient(180deg,#fffdfa_0%,#f4eadf_100%)] p-6 shadow-[0_24px_80px_rgba(23,19,16,0.2)]"
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.98 }}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8c796d]">
                Edit profile
              </p>
              <h3 className="mt-2 text-2xl font-semibold text-[#221814]">
                Update your details
              </h3>
            </div>
            <button
              className="rounded-full p-2 text-[#6c5b52] transition hover:bg-white"
              onClick={() => setShowProfileEditor(false)}
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {[
              ["name", "Full Name", "Your full name"],
              ["email", "Email", "you@blipout.com"],
              ["phone", "Phone", "+91 90000 00000"],
              ["preferredPayment", "Preferred Payment", "Wallet / UPI / Card"],
            ].map(([key, label, placeholder]) => (
              <label key={key} className="block">
                <span className="mb-2 block text-sm font-medium text-[#564840]">
                  {label}
                </span>
                <input
                  value={profileDraft[key]}
                  onChange={(event) =>
                    setProfileDraft((prev) => ({
                      ...prev,
                      [key]: event.target.value,
                    }))
                  }
                  placeholder={placeholder}
                  className="h-12 w-full rounded-2xl border border-[#1d1714]/10 bg-white px-4 text-sm text-[#221814] outline-none transition focus:border-[#ba6a4c] focus:ring-2 focus:ring-[#ba6a4c]/20"
                />
              </label>
            ))}
            <label className="block sm:col-span-2">
              <span className="mb-2 block text-sm font-medium text-[#564840]">
                Address
              </span>
              <textarea
                value={profileDraft.address}
                onChange={(event) =>
                  setProfileDraft((prev) => ({
                    ...prev,
                    address: event.target.value,
                  }))
                }
                className="min-h-[110px] w-full rounded-2xl border border-[#1d1714]/10 bg-white px-4 py-3 text-sm text-[#221814] outline-none transition focus:border-[#ba6a4c] focus:ring-2 focus:ring-[#ba6a4c]/20"
              />
            </label>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              className="py-3"
              onClick={() => setShowProfileEditor(false)}
            >
              Cancel
            </Button>
            <Button variant="primary" className="py-3" onClick={saveProfileDetails}>
              Save Details
            </Button>
          </div>
        </motion.div>
      </motion.div>
    );
  }, [profileDraft, saveProfileDetails, showProfileEditor]);

  // Notifications Panel Component with enhanced UI and animations
  const NotificationsPanel = useCallback(() => {
    if (!showNotifications) return null;

    return (
      <motion.div
        className="fixed inset-0 z-[70] flex items-start justify-end bg-black/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setShowNotifications(false)}
      >
        <motion.div
          initial={{ x: 300, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 300, opacity: 0 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          className="w-full sm:w-80 h-full bg-white p-6 overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-semibold text-[#2b3939] flex items-center">
              <Bell size={20} className="mr-2" />
              Notifications
            </h2>
            <button
              onClick={() => setShowNotifications(false)}
              className="p-2 rounded-full transition-colors hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
              aria-label="Close notifications"
            >
              <X size={20} />
            </button>
          </div>

          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-gray-600">
              {notifications.filter(n => !n.read).length} unread
            </div>
            <button className="text-sm text-[#2b3939] hover:underline flex items-center">
              <Check size={14} className="mr-1" />
              Mark all as read
            </button>
          </div>

          <div className="space-y-3">
            {notifications.map((notification) => (
              <motion.div
                key={notification.id}
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.2 }}
                className={`p-3 rounded-2xl border-l-4 ${
                  notification.read
                    ? "bg-[#f8f6f0] hover:bg-[#eeece6] border-l-gray-300"
                    : "bg-white hover:bg-[#f8f6f0] border-l-[#2b3939] shadow-md"
                } transition-colors`}
              >
                <div className="flex">
                  <div className="mr-3 mt-1">
                    {notification.type === "order" ? (
                      <div className="w-8 h-8 bg-[#ffeefa] rounded-full flex items-center justify-center">
                        <ShoppingBag size={16} className="text-pink-500" />
                      </div>
                    ) : notification.type === "promotion" ? (
                      <div className="w-8 h-8 bg-[#f0f9ff] rounded-full flex items-center justify-center">
                        <Zap size={16} className="text-blue-500" />
                      </div>
                    ) : notification.type === "system" ? (
                      <div className="w-8 h-8 bg-[#fff7ed] rounded-full flex items-center justify-center">
                        <Settings size={16} className="text-amber-500" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 bg-[#f0fdf4] rounded-full flex items-center justify-center">
                        <User size={16} className="text-emerald-500" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between">
                      <h4 className="font-medium text-[#2b3939]">
                        {notification.title}
                      </h4>
                      <span className="text-xs text-gray-500">
                        {notification.time}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 mt-1">
                      {notification.message}
                    </p>
                    {notification.actionable && (
                      <button className="mt-2 text-xs font-medium text-[#2b3939] hover:underline flex items-center">
                        {notification.actionText}
                        <ChevronRight size={12} className="ml-1" />
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="mt-6 flex justify-center">
            <Button variant="secondary" size="sm" className="px-4 py-2" icon={<Check size={14} />}>
              Mark all as read
            </Button>
          </div>
        </motion.div>
      </motion.div>
    );
  }, [showNotifications, notifications, Button]);

  // Main Content Component with sub-components for each tab
  const MainContent = useCallback(() => {
    if (loading) {
      return (
        <div className="flex flex-col items-center justify-center h-64">
          <svg className="animate-spin h-12 w-12 text-[#2b3939]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="mt-4 text-gray-600 animate-pulse">Finding nearby stores...</p>
        </div>
      );
    }

    // Show enhanced search results grouped by shops
    if (isSearching && searchTerm) {
      const filteredResults = getFilteredResults();

      return (
        <div>
          <div className="mb-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-semibold text-[#2b3939] mb-2">
                Search Results for "{searchTerm}"
              </h2>
              <Button
                variant="ghost"
                size="sm"
                className="flex items-center"
                onClick={() => {
                  setSearchTerm("");
                  setIsSearching(false);
                  setCategoryFilter(null);
                  setSortOption("relevance");
                }}
                icon={<X size={16} />}
              >
                Clear
              </Button>
            </div>

            {filteredResults.allProducts && (
              <p className="text-gray-600">
                {filteredResults.allProducts.length} products found across{" "}
                {filteredResults.storeGroups?.length || 0} stores
              </p>
            )}

            {/* Enhanced search filters */}
            <div className="flex items-center mt-4 space-x-2 overflow-x-auto pb-2 hide-scrollbar">
              <button
                className={`text-sm px-3 py-1.5 rounded-full border flex items-center ${showFilters ? 'bg-[#2b3939] text-white border-[#2b3939]' : 'bg-white text-[#2b3939] border-gray-200 hover:border-[#2b3939]'}`}
                onClick={() => setShowFilters(!showFilters)}
              >
                <Filter size={14} className="mr-1.5" />
                Filters
              </button>

              <div className="flex items-center text-sm px-3 py-1.5 rounded-full bg-white border border-gray-200">
                <Star size={14} className="mr-1.5 text-amber-500" />
                <select
                  className="appearance-none bg-transparent pr-6 focus:outline-none"
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value)}
                  aria-label="Sort by"
                >
                  <option value="relevance">Relevance</option>
                  <option value="rating">Highest Rated</option>
                  <option value="distance">Nearest First</option>
                  <option value="price-low">Price: Low to High</option>
                  <option value="price-high">Price: High to Low</option>
                </select>
                <ChevronDown size={14} className="ml-1 text-gray-500" />
              </div>

              {categoryFilter && (
                <div className="flex items-center text-sm px-3 py-1.5 rounded-full bg-[#f8f6f0] border border-[#e0ddcf]">
                  <ShoppingBag size={14} className="mr-1.5" />
                  {categoryFilter}
                  <button
                    onClick={() => setCategoryFilter(null)}
                    className="ml-1.5 text-gray-500 hover:text-[#2b3939]"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
            </div>

            {/* Search tabs */}
            <div className="mt-4 flex border-b border-gray-200">
              <button
                className={`px-4 py-2 border-b-2 ${
                  !showProductView
                    ? "border-[#2b3939] text-[#2b3939] font-medium"
                    : "border-transparent text-gray-500 hover:text-[#2b3939]"
                } transition-colors`}
                onClick={() => setShowProductView(false)}
              >
                <Store size={18} className="inline-block mr-1 mb-0.5" />
                Shops
              </button>
              <button
                className={`px-4 py-2 border-b-2 ${
                  showProductView
                    ? "border-[#2b3939] text-[#2b3939] font-medium"
                    : "border-transparent text-gray-500 hover:text-[#2b3939]"
                } transition-colors`}
                onClick={() => setShowProductView(true)}
              >
                <ShoppingBag size={18} className="inline-block mr-1 mb-0.5" />
                Products
              </button>
            </div>

            {/* Advanced filters panel */}
            {showFilters && (
              <motion.div
                className="mt-4 p-4 bg-[#f8f6f0] rounded-xl border border-gray-200"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
              >
                <h3 className="font-medium text-[#2b3939] mb-3">Filter Results</h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Category
                    </label>
                    <select
                      className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b3939] focus:border-[#2b3939]"
                      value={categoryFilter || ""}
                      onChange={(e) => setCategoryFilter(e.target.value || null)}
                    >
                      <option value="">All Categories</option>
                      {Array.from(new Set(filteredResults.allProducts.map(p => p.category))).map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Store Type
                    </label>
                    <select
                      className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b3939] focus:border-[#2b3939]"
                      value={categoryFilter || ""}
                      onChange={(e) => setCategoryFilter(e.target.value || null)}
                    >
                      <option value="">All Types</option>
                      {Array.from(new Set(filteredResults.allProducts.map(p => p.storeType))).map(type => (
                        <option key={type} value={type}>{type.charAt(0).toUpperCase() + type.slice(1)}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Distance
                    </label>
                    <select
                      className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b3939] focus:border-[#2b3939]"
                    >
                      <option value="any">Any Distance</option>
                      <option value="1">Within 1 km</option>
                      <option value="2">Within 2 km</option>
                      <option value="5">Within 5 km</option>
                      <option value="10">Within 10 km</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end mt-4 space-x-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCategoryFilter(null);
                      setSortOption("relevance");
                      setShowFilters(false);
                    }}
                  >
                    Reset
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setShowFilters(false)}
                  >
                    Apply Filters
                  </Button>
                </div>
              </motion.div>
            )}
          </div>

          {filteredResults.allProducts?.length > 0 ? (
            <AnimatePresence mode="wait">
              {showProductView ? (
                // Product view
                <motion.div
                  key="products-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {filteredResults.allProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onClick={viewProductDetails}
                      />
                    ))}
                  </div>
                </motion.div>
              ) : (
                // Shop view
                <motion.div
                  key="shops-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="space-y-8">
                    {filteredResults.storeGroups?.map(({ store, matchingProducts }) => (
                      <div key={store.id}>
                        <div className="flex justify-between items-start mb-4">
                          <div className="flex items-center">
                            <div className="relative">
                              <img
                                src={store.imageUrl}
                                alt={store.name}
                                className="w-12 h-12 mr-3 rounded-xl p-1 bg-[#f8f6f0] shadow-sm"
                              />
                              <div
                                className="absolute bottom-0 right-0 w-3 h-3 rounded-full"
                                style={{
                                  backgroundColor: store.openStatus > 85 ? '#4ade80' :
                                                  store.openStatus > 70 ? '#facc15' : '#ef4444',
                                  border: '1px solid white'
                                }}
                                title={`${store.openStatus > 85 ? 'Open' :
                                        store.openStatus > 70 ? 'Closing Soon' : 'Limited Hours'}`}
                              />
                            </div>
                            <div>
                              <h3 className="text-lg font-semibold text-[#2b3939]">
                                {store.name}
                              </h3>
                              <div className="flex items-center mt-1 flex-wrap">
                                <div className="flex items-center text-amber-500">
                                  <Star size={14} fill="currentColor" />
                                  <span className="ml-1 text-sm font-medium">
                                    {store.rating}
                                  </span>
                                </div>
                                <span className="mx-2 text-gray-300">•</span>
                                <span className="text-sm text-gray-600">
                                  {store.distance} km
                                </span>
                                <span className="mx-2 text-gray-300">•</span>
                                <Badge
                                  text={store.storeType.charAt(0).toUpperCase() + store.storeType.slice(1)}
                                  variant={store.storeType}
                                  size="small"
                                />
                              </div>
                            </div>
                          </div>
                          <Button
                            variant="secondary"
                            className="px-3 py-1.5 text-sm"
                            onClick={() => viewStoreDetails(store.id)}
                          >
                            View Store
                          </Button>
                        </div>

                        <div className="pl-2 border-l-2 border-gray-100">
                          <h4 className="text-sm font-medium text-[#2b3939] mb-2 flex items-center">
                            <ShoppingBag size={14} className="mr-1" />
                            {matchingProducts.length} matching products
                          </h4>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                            {matchingProducts.slice(0, 5).map((product) => (
                              <motion.div
                                key={product.id}
                                className="cursor-pointer transition-transform hover:scale-105"
                                onClick={() => viewProductDetails(product)}
                                whileHover={{ y: -4 }}
                                whileTap={{ scale: 0.95 }}
                              >
                                <div className="h-24 w-full rounded-lg bg-[#f8f6f0] flex items-center justify-center overflow-hidden">
                                  <img
                                    src={withUnsplashParams(product.image)}
                                    alt={product.name}
                                    className="h-full w-full object-cover"
                                    loading="lazy"
                                    onError={(event) =>
                                      handleCardImageError(event, product.name || `product-${product.id}`)
                                    }
                                  />
                                </div>
                                <p className="text-xs text-[#2b3939] mt-1 truncate">
                                  {product.name}
                                </p>
                                <p className="text-xs font-medium text-[#2b3939]">
                                  {product.price}
                                </p>
                              </motion.div>
                            ))}
                            {matchingProducts.length > 5 && (
                              <motion.div
                                className="cursor-pointer h-24 w-full rounded-lg bg-[#f8f6f0] flex items-center justify-center"
                                onClick={() => viewStoreDetails(store.id)}
                                whileHover={{ y: -4 }}
                                whileTap={{ scale: 0.95 }}
                              >
                                <p className="text-[#2b3939] text-xs font-medium text-center px-2">
                                  +{matchingProducts.length - 5} more products
                                </p>
                              </motion.div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          ) : (
            <motion.div
              className="bg-[#f8f6f0] rounded-2xl p-8 text-center"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <Search size={40} className="mx-auto mb-4 text-gray-400" />
              <h3 className="text-xl font-medium text-[#2b3939] mb-2">
                No products found
              </h3>
              <p className="text-gray-600 mb-4">
                We couldn't find any products matching "{searchTerm}". Try a
                different search term or browse our stores.
              </p>
              <Button
                variant="primary"
                className="px-6 py-2"
                onClick={() => {
                  setSearchTerm("");
                  setIsSearching(false);
                  setCategoryFilter(null);
                }}
              >
                Browse All Stores
              </Button>
            </motion.div>
          )}
        </div>
      );
    }

    // Default home view
    return (
      <div>
        {userLocation && (
          <Card className="mb-6 rounded-2xl overflow-hidden h-48 sm:h-56 md:h-64 shadow-lg">
            <div className="relative w-full h-full">
              <MapContainer
                center={[userLocation.latitude, userLocation.longitude]}
                zoom={13}
                className="h-48 sm:h-56 md:h-64 w-full"
                style={{ background: "#f9f9f9" }}
                zoomControl={false}
                zoomAnimation={false}
                markerZoomAnimation={false}
                fadeAnimation={false}
              >
                <TileLayer
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                />
                <Marker
                  position={[userLocation.latitude, userLocation.longitude]}
                >
                  <Popup>Your location</Popup>
                </Marker>
                <Circle
                  center={[userLocation.latitude, userLocation.longitude]}
                  radius={10000}
                  pathOptions={{
                    fillColor: "#d8c2ae",
                    fillOpacity: 0.1,
                    weight: 1,
                    color: "#5b4a40",
                  }}
                />
                {nearbyStores.map((store) => (
                  <Marker
                    key={store.id}
                    position={[store.location.latitude, store.location.longitude]}
                    icon={createStoreIcon(store.storeType)}
                    eventHandlers={{
                      click: () => {
                        setSelectedStore(store);
                      },
                    }}
                  >
                    <Popup>
                      <div className="font-medium text-sm sm:text-base">{store.name}</div>
                      <div className="text-xs sm:text-sm">{store.distance} km away</div>
                      <div className="text-xs sm:text-sm">Type: {store.storeType}</div>
                      <div className="text-xs sm:text-sm">Rating: {store.rating}⭐</div>
                      <button
                        onClick={() => {
                          // Open Google Maps directions in a new tab
                          const destination = `${store.location.latitude},${store.location.longitude}`;
                          const origin = `${userLocation.latitude},${userLocation.longitude}`;
                          const url = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=driving`;
                          window.open(url, '_blank');
                        }}
                        className="mt-2 w-full py-1.5 px-2 bg-[#2b3939] hover:bg-[#364646] text-white text-xs sm:text-sm rounded-md flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <MapPin size={14} />
                        Get Directions
                      </button>
                    </Popup>
                  </Marker>
                ))}
                {mapCenter && <SetViewOnChange center={mapCenter} />}
              </MapContainer>
            </div>
          </Card>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card variant="secondary" className="p-5 col-span-1 relative overflow-hidden">
            <div className="absolute top-0 right-0 h-20 w-20 rounded-full bg-[#fdd6fd] -mr-10 -mt-10"></div>
            <h3 className="relative mb-2 text-lg font-semibold text-[#2b3939]">
              Nearby stores
            </h3>
            <p className="relative mb-1 text-3xl font-bold text-[#2b3939]">
              {nearbyStores.length}
            </p>
            <p className="relative mb-3 text-gray-600">
              Stores currently visible within your local shopping radius.
            </p>
            <Button
              variant="outlined"
              className="relative z-10 py-2"
              onClick={() => setActiveTab("stores")}
            >
              Browse stores
            </Button>
          </Card>

          <Card variant="accent" className="p-5 col-span-1 relative overflow-hidden">
            <div className="absolute top-0 right-0 h-20 w-20 rounded-full bg-[#bce5ff] -mr-10 -mt-10"></div>
            <h3 className="relative mb-2 text-lg font-semibold text-[#2b3939]">
              Order activity
            </h3>
            <p className="relative mb-1 text-3xl font-bold text-[#2b3939]">
              {activeScheduledCount}
            </p>
            <p className="relative mb-3 text-gray-600">
              Scheduled or active deliveries that still need your attention.
            </p>
            <Button
              variant="outlined"
              className="relative z-10 py-2"
              onClick={() => setActiveTab("orders")}
            >
              View orders
            </Button>
          </Card>

          <Card variant="primary" className="p-5 col-span-1 relative overflow-hidden">
            <div className="absolute top-0 right-0 h-20 w-20 rounded-full bg-[#ddd4ca] -mr-10 -mt-10"></div>
            <h3 className="relative mb-2 text-lg font-semibold text-[#2b3939]">
              Quick help
            </h3>
            <p className="relative mb-1 text-3xl font-bold text-[#2b3939]">
              {unreadNotificationsCount}
            </p>
            <p className="relative mb-3 text-gray-600">
              Unread updates plus fast access to your orders, stores, and account details.
            </p>
            <Button
              variant="outlined"
              className="relative z-10 py-2"
              onClick={() => setShowNotifications(true)}
            >
              View updates
            </Button>
          </Card>
        </div>

        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-semibold text-[#2b3939]">
              Nearby Stores
            </h2>
            <div className="flex space-x-2">
              <Button
                variant="secondary"
                className="px-3 py-2 text-sm hidden md:flex"
                icon={<Filter size={16} />}
                onClick={() => setShowFilters(!showFilters)}
              >
                Filter
              </Button>
              <Button
                variant="primary"
                className="px-3 py-2 text-sm hidden md:flex"
                icon={<MapPin size={16} />}
                onClick={() => {
                  if (mapCenter) {
                    setMapCenter([userLocation.latitude, userLocation.longitude]);
                  }
                }}
              >
                Map View
              </Button>
            </div>
          </div>

          <div className="mb-8 flex flex-col space-y-4 md:hidden">
            {nearbyStores.slice(0, 3).map((store) => (
              <StoreCard
                key={store.id}
                store={store}
                onViewDetails={viewStoreDetails}
              />
            ))}
            {nearbyStores.length > 3 && (
              <Button
                variant="secondary"
                className="py-3"
                icon={<ArrowRight size={18} />}
                onClick={() => setActiveTab("stores")}
              >
                See All {nearbyStores.length} Stores
              </Button>
            )}
          </div>

          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {nearbyStores.map((store) => (
              <StoreCard
                key={store.id}
                store={store}
                onViewDetails={viewStoreDetails}
              />
            ))}
          </div>
        </div>

        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-semibold text-[#2b3939]">
              Popular Categories
            </h2>
            <Button
              variant="secondary"
              className="px-3 py-2 text-sm hidden md:flex"
              icon={<ChevronRight size={16} />}
            >
              View All
            </Button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              {
                name: "Grocery",
                icon: <ShoppingCart size={24} />,
                color: "bg-[#bce5ff]",
                type: "grocery",
                accentIcon: <ShoppingBasket size={16} />
              },
              {
                name: "Restaurant",
                icon: <ShoppingBag size={24} />,
                color: "bg-[#fdd6fd]",
                type: "restaurant",
                accentIcon: <Coffee size={16} />
              },
              {
                name: "Electronics",
                icon: <Zap size={24} />,
                color: "bg-[#d1f5d3]",
                type: "electronics",
                accentIcon: <Smartphone size={16} />
              },
              {
                name: "Fashion",
                icon: <User size={24} />,
                color: "bg-[#ffd6bc]",
                type: "fashion",
                accentIcon: <Shirt size={16} />
              },
              {
                name: "Beauty",
                icon: <User size={24} />,
                color: "bg-[#e5c6ff]",
                type: "beauty",
                accentIcon: <Sparkles size={16} />
              },
              {
                name: "Health",
                icon: <Zap size={24} />,
                color: "bg-[#c2f5e9]",
                type: "health",
                accentIcon: <HeartPulse size={16} />
              },
            ].map((category, index) => (
              <motion.div
                key={index}
                className="group relative flex flex-col items-center justify-center rounded-[1.7rem] border border-[#171b1a]/8 bg-[linear-gradient(180deg,rgba(255,252,248,0.98),rgba(248,243,237,0.92))] p-5 shadow-[0_18px_42px_rgba(24,25,24,0.06)] transition-all hover:shadow-[0_24px_54px_rgba(24,25,24,0.08)] cursor-pointer"
                onClick={() => {
                  setChatOpen(true);
                  setCurrentMessage(
                    `Show me ${category.name.toLowerCase()} stores`
                  );
                  setTimeout(() => {
                    const fakeEvent = { preventDefault: () => {} };
                    handleSendMessage(fakeEvent);
                  }, 300);
                }}
                whileHover={{ y: -5 }}
                whileTap={{ scale: 0.95 }}
              >
                <div className="absolute right-3 top-3 h-12 w-12 rounded-full opacity-20 group-hover:opacity-40 transition-opacity" style={{ backgroundColor: category.color.replace('bg-', '').replace('[', '').replace(']', '') }}></div>
                <div
                  className={`relative mb-3 flex h-14 w-14 items-center justify-center rounded-full ${category.color} shadow-sm transition-transform group-hover:scale-110`}
                >
                  {category.icon}
                  <motion.div
                    className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full border border-[#171b1a]/8 bg-white shadow-sm"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.1 }}
                  >
                    {category.accentIcon}
                  </motion.div>
                </div>
                <span className="text-sm font-medium text-[#2b3939] group-hover:font-semibold transition-all">
                  {category.name}
                </span>
              </motion.div>
            ))}
          </div>
        </div>

        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-semibold text-[#2b3939]">
              Recent Orders
            </h2>
            <Button
              variant="secondary"
              className="px-3 py-2 text-sm hidden md:flex"
              icon={<ChevronRight size={16} />}
              onClick={() => setActiveTab("orders")}
            >
              View All
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pastOrdersState.slice(0, 3).map((order) => (
              <Card key={order.id} className="p-4 hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="font-medium text-[#2b3939] flex items-center">
                      {order.item}
                      <span className="ml-2 text-xs text-gray-500">{order.id}</span>
                    </h3>
                    <p className="text-sm text-gray-500">{order.store}</p>
                  </div>
                  <Badge
                    text={order.status}
                    variant={
                      order.status === "Delivered" ? "accent2" : "accent1"
                    }
                  />
                </div>
                <div className="flex justify-between items-center text-sm">
                  <div className="text-gray-600">{order.date}</div>
                  <div className="font-medium text-[#2b3939]">
                    {order.amount}
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-gray-100 flex justify-between items-center">
                  <div className="text-xs text-gray-500">{order.address}</div>
                  <Button
                    variant="secondary"
                    className="py-1 px-3 text-xs"
                    icon={<Eye size={12} />}
                    onClick={() => handleOpenOrderDetails(order)}
                  >
                    Details
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          <div className="mt-4 md:hidden">
            <Button
              variant="secondary"
              className="w-full py-3"
              icon={<ChevronRight size={18} />}
              onClick={() => setActiveTab("orders")}
            >
              View All Orders
            </Button>
          </div>
        </div>
      </div>
    );
  }, [
    loading,
    isSearching,
    searchTerm,
    userLocation,
    nearbyStores,
    pastOrdersState,
    getFilteredResults,
    showFilters,
    categoryFilter,
    sortOption,
    showProductView,
    setChatOpen,
    viewStoreDetails,
    handleSendMessage,
    viewProductDetails,
    setCategoryFilter,
    setSortOption,
    setShowFilters,
    setActiveTab,
    mapCenter,
    createStoreIcon,
    ProductCard,
    StoreCard,
    Card,
    Button,
    Badge
  ]);

  useEffect(() => {
    if (currentUserProfile.name) {
      setUsername(currentUserProfile.name);
    } else if (user?.firstName || user?.fullName) {
      setUsername(user.firstName || user.fullName);
    }
  }, [currentUserProfile.name, user]);

  const unreadNotificationsCount = notifications.filter(
    (notification) => !notification.read
  ).length;
  const activeScheduledCount = scheduledOrdersState.filter(
    (order) => order.status === "Confirmed" || order.status === "Pending"
  ).length;
  const deliveredOrdersCount = pastOrdersState.filter(
    (order) => order.status === "Delivered"
  ).length;

  // Mobile, Orders, and Schedule tabs
  const renderActiveTabContent = useCallback(() => {
    switch (activeTab) {
      case "home":
        return <MainContent />;
      case "stores":
        return (
          <div>
            <h2 className="text-2xl font-semibold text-[#2b3939] mb-6">
              All Nearby Stores
            </h2>
            <div className="flex items-center space-x-2 mb-6 overflow-x-auto pb-2 hide-scrollbar">
              <button className="px-3 py-1.5 rounded-full bg-[#2b3939] text-white text-sm flex items-center">
                <MapPin size={14} className="mr-1" />
                Near Me
              </button>
              <button className="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-[#2b3939] text-sm flex items-center">
                <Star size={14} className="mr-1" />
                Top Rated
              </button>
              <button className="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-[#2b3939] text-sm flex items-center">
                <Filter size={14} className="mr-1" />
                Filter
              </button>
              {['grocery', 'restaurant', 'electronics', 'fashion', 'beauty', 'health'].map(category => (
                <button
                  key={category}
                  className="px-3 py-1.5 rounded-full bg-white border border-gray-200 text-[#2b3939] text-sm whitespace-nowrap"
                >
                  {category.charAt(0).toUpperCase() + category.slice(1)}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {nearbyStores.map((store) => (
                <StoreCard
                  key={store.id}
                  store={store}
                  onViewDetails={viewStoreDetails}
                />
              ))}
            </div>
          </div>
        );
      case "orders":
        return (
          <div>
            <h2 className="text-2xl font-semibold text-[#2b3939] mb-6">
              Your Orders
            </h2>
            <div className="flex items-center mb-6 border-b border-gray-200">
              <button className="px-4 py-2 border-b-2 border-[#2b3939] text-[#2b3939] font-medium">
                All Orders
              </button>
              <button className="px-4 py-2 border-b-2 border-transparent text-gray-500 hover:text-[#2b3939]">
                Active
              </button>
              <button className="px-4 py-2 border-b-2 border-transparent text-gray-500 hover:text-[#2b3939]">
                Completed
              </button>
            </div>
            <div className="space-y-4">
              {pastOrdersState.map((order) => (
                <Card key={order.id} className="p-4 hover:shadow-md transition-shadow">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="flex items-center">
                        <h3 className="font-medium text-[#2b3939]">
                          {order.item}
                        </h3>
                        <span className="mx-2 text-gray-300">•</span>
                        <span className="text-sm text-gray-600">
                          {order.id}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 mt-1">
                        {order.store}
                      </p>
                    </div>
                    <Badge
                      text={order.status}
                      variant={
                        order.status === "Delivered" ? "accent2" :
                        order.status === "In Transit" ? "accent1" : "warning"
                      }
                    />
                  </div>
                  <div className="flex justify-between items-center mt-3 text-sm">
                    <div className="text-gray-600">{order.date}</div>
                    <div className="font-medium text-[#2b3939]">
                      {order.amount}
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-gray-100 flex justify-between items-center">
                    <p className="text-sm text-gray-500 flex items-center">
                      <MapPin size={14} className="mr-1" />
                      {order.address}
                    </p>
                    <div className="flex gap-2">
                      {order.status === "In Transit" && (
                        <Button
                          variant="accent1"
                          className="px-3 py-1 text-sm"
                          icon={<MapPin size={14} />}
                        >
                          Track
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        className="px-3 py-1 text-sm"
                        icon={<Eye size={14} />}
                      >
                        Details
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        );
      case "schedule":
        return (
          <div>
            <h2 className="text-2xl font-semibold text-[#2b3939] mb-6">
              Scheduled Deliveries
            </h2>
            <div className="space-y-4">
              {scheduledOrdersState.map((order) => (
                <Card key={order.id} className="p-4 hover:shadow-md transition-shadow">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium text-[#2b3939]">
                        {order.item}
                      </h3>
                      <p className="text-sm text-gray-500 mt-1">
                        {order.store}
                      </p>
                    </div>
                    <Badge
                      text={order.status}
                      variant={
                        order.status === "Confirmed" ? "accent2" : "accent1"
                      }
                    />
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="flex items-center text-sm text-gray-600">
                      <CalendarIcon size={14} className="mr-2" />
                      <span>{order.date}</span>
                      <span className="mx-2">•</span>
                      <Clock size={14} className="mr-2" />
                      <span>{order.time}</span>
                    </div>
                    <div className="flex items-center text-sm text-gray-600">
                      <MapPin size={14} className="mr-2" />
                      <span>{order.address}</span>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#f8f6f0] rounded-xl p-3">
                    <div>
                      <h4 className="text-xs font-medium text-[#2b3939] mb-1 flex items-center">
                        <Package size={12} className="mr-1" />
                        Order Items
                      </h4>
                      <ul className="text-xs space-y-1">
                        {order.items.map((item, idx) => (
                          <li key={idx} className="flex justify-between">
                            <span>{item.name} x{item.quantity}</span>
                            <span>{item.price}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-xs font-medium text-[#2b3939] mb-1 flex items-center">
                        <FileText size={12} className="mr-1" />
                        Order Details
                      </h4>
                      <div className="text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-gray-600">Total:</span>
                          <span className="font-medium">{order.totalAmount}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Payment:</span>
                          <span>{order.paymentMethod}</span>
                        </div>
                        {order.instructions && (
                          <div className="text-gray-600 italic">{order.instructions}</div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <Button
                      variant="secondary"
                      className="flex-1 py-2 text-sm"
                      icon={<Eye size={14} />}
                      onClick={() => viewStoreDetails(order.storeId)}
                    >
                      View Store
                    </Button>
                    {order.status === "Pending" ? (
                      <Button
                        variant="accent1"
                        className="flex-1 py-2 text-sm"
                        icon={<Check size={14} />}
                        onClick={() => handleOpenOrderDetails(order)}
                      >
                        Track Order
                      </Button>
                    ) : (
                      <Button
                        variant="outlined"
                        className="flex-1 py-2 text-sm"
                        icon={<X size={14} />}
                        onClick={() => handleOpenOrderDetails(order)}
                      >
                        Order Details
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
            <div className="mt-6">
              <Button
                variant="primary"
                className="w-full py-3"
                icon={<Calendar size={18} />}
                onClick={() => setActiveTab("stores")}
              >
                Browse More Stores
              </Button>
            </div>
          </div>
        );
      case "profile":
        return (
          <div>
            <h2 className="text-2xl font-semibold text-[#2b3939] mb-6">
              Your Profile
            </h2>
            <Card className="mb-6 overflow-hidden rounded-[28px] border border-[#1d1714]/8 bg-[linear-gradient(135deg,#fffdfa_0%,#f4e8dd_58%,#efe1d4_100%)] p-6 shadow-[0_20px_55px_rgba(31,24,20,0.07)]">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex items-start gap-4">
                  <div className="relative">
                    <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-[linear-gradient(135deg,#1f2b27,#3f534b)] text-2xl font-semibold text-white shadow-[0_12px_26px_rgba(31,43,39,0.2)]">
                      {userProfileInitial}
                    </div>
                    <div className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-4 border-[#fffdfa] bg-[#ba6a4c] text-white shadow-sm">
                      <PlusCircle size={14} />
                    </div>
                  </div>
                  <div className="flex-1">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="text-2xl font-semibold text-[#221814]">
                          {currentUserProfile.name}
                        </h3>
                        <p className="text-[#69574e]">{currentUserProfile.email}</p>
                      </div>
                      <Badge
                        text={currentUserProfile.membershipTier}
                        variant="accent1"
                        icon={<Sparkles size={12} />}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center text-sm text-[#69574e]">
                      <span>Member since {currentUserProfile.joinedDate}</span>
                      <span className="mx-2">•</span>
                      <span>{currentUserProfile.statistics.totalOrders} orders</span>
                    </div>
                    <p className="mt-3 max-w-2xl text-sm leading-6 text-[#564840]">
                      Keep your saved places, order habits, and local preferences in one place so reorders stay fast.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 lg:min-w-[320px]">
                  {[
                    { label: "Orders", value: currentUserProfile.statistics.totalOrders },
                    { label: "Spent", value: currentUserProfile.statistics.totalSpent },
                    { label: "Top store", value: "Nearby" },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-2xl border border-white/70 bg-white/78 px-3 py-3 text-center shadow-sm"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c796d]">
                        {item.label}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#221814]">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <Card className="rounded-[24px] border border-[#1d1714]/8 bg-white/85 p-5 shadow-[0_16px_42px_rgba(28,21,16,0.05)]">
                <h3 className="mb-4 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#7a665b]">
                  <FileText size={16} className="mr-2 text-[#ba6a4c]" />
                  Account Information
                </h3>
                <div className="space-y-3">
                  {[
                    ["Phone", currentUserProfile.phone],
                    ["Address", currentUserProfile.address],
                    ["Payment Method", currentUserProfile.preferredPayment],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-2xl border border-[#1d1714]/8 bg-[#fbf6f0] px-4 py-3"
                    >
                      <span className="text-[#7a665b]">{label}</span>
                      <span className="max-w-[55%] text-right font-medium text-[#221814]">
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
                <Button
                  variant="secondary"
                  className="w-full py-2 mt-4 text-sm"
                  icon={<Settings size={14} />}
                  onClick={openProfileEditor}
                >
                  Edit Details
                </Button>
              </Card>

              <Card className="rounded-[24px] border border-[#1d1714]/8 bg-white/85 p-5 shadow-[0_16px_42px_rgba(28,21,16,0.05)]">
                <h3 className="mb-4 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#7a665b]">
                  <Sparkles size={16} className="mr-2 text-[#ba6a4c]" />
                  Membership Benefits
                </h3>
                <ul className="space-y-2">
                  {currentUserProfile.membershipBenefits.map((benefit, index) => (
                    <li key={index} className="flex items-start rounded-2xl bg-[#fbf6f0] px-4 py-3">
                      <Zap size={14} className="mr-2 mt-1 text-[#ba6a4c]" />
                      <span className="text-[#564840]">{benefit}</span>
                    </li>
                  ))}
                </ul>
                <Button variant="primary" className="w-full py-2 mt-4 text-sm">
                  Upgrade Membership
                </Button>
              </Card>
            </div>

            <Card className="mb-6 rounded-[24px] border border-[#1d1714]/8 bg-white/85 p-5 shadow-[0_16px_42px_rgba(28,21,16,0.05)]">
              <h3 className="mb-4 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#7a665b]">
                <MapPin size={16} className="mr-2 text-[#ba6a4c]" />
                Saved Locations
              </h3>
              <div className="space-y-3">
                {currentUserProfile.savedLocations.map((location, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between rounded-2xl border border-[#1d1714]/8 bg-[#fbf6f0] p-3 transition-colors hover:bg-white"
                  >
                    <div className="flex items-center">
                      <div className="mr-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-white">
                        <MapPin size={14} className="text-[#ba6a4c]" />
                      </div>
                      <div>
                        <p className="font-medium text-[#221814]">
                          {location.name}
                        </p>
                        <p className="text-xs text-[#806d63]">
                          {location.address}
                        </p>
                      </div>
                    </div>
                    <div className="flex space-x-1">
                      <button className="p-2 rounded-lg hover:bg-white text-gray-500">
                        <Pencil size={14} />
                      </button>
                      <button className="p-2 rounded-lg hover:bg-white text-gray-500">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <Button
                variant="outlined"
                className="w-full py-2 mt-4 text-sm"
                icon={<PlusCircle size={14} />}
              >
                Add New Location
              </Button>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <Button
                variant="secondary"
                className="py-3"
                icon={<Bell size={18} />}
                onClick={() => setShowNotifications(true)}
              >
                Notification Settings
              </Button>
              <Button
                variant="primary"
                className="py-3"
                icon={<Settings size={18} />}
              >
                Account Settings
              </Button>
            </div>

            <Card className="mb-6 rounded-[24px] border border-[#1d1714]/8 bg-[linear-gradient(135deg,#faf4ed_0%,#f4e7da_100%)] p-5 shadow-[0_16px_42px_rgba(28,21,16,0.05)]">
              <h3 className="mb-3 flex items-center text-sm font-semibold uppercase tracking-[0.18em] text-[#7a665b]">
                <HelpCircle size={16} className="mr-2 text-[#ba6a4c]" />
                Need Help?
              </h3>
              <p className="mb-3 text-sm text-[#564840]">
                Our support team is available 24/7 to assist you with any questions or issues.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outlined"
                  size="sm"
                  className="py-2"
                  icon={<MessageSquare size={14} />}
                  onClick={() => {
                    setShowNotifications(true);
                  }}
                >
                  View Updates
                </Button>
                <Button
                  variant="outlined"
                  size="sm"
                  className="py-2"
                  icon={<Mail size={14} />}
                >
                  Email Support
                </Button>
              </div>
            </Card>

            <Button
              variant="danger"
              className="py-3 mb-6 w-full"
              icon={<LogOut size={18} />}
              onClick={handleLogout}
            >
              Log Out
            </Button>
          </div>
        );
      default:
        return <MainContent />;
    }
  }, [
    activeTab,
    MainContent,
    nearbyStores,
    pastOrders,
    scheduledOrders,
    userProfileData,
    viewStoreDetails,
    handleLogout,
    setChatOpen,
    setCurrentMessage,
    handleSendMessage,
    setShowNotifications,
    Card,
    Button,
    Badge
  ]);

  // Use an effect to update the document title based on the active tab
  useEffect(() => {
    const tabNames = {
      home: "Home",
      stores: "Stores",
      orders: "Orders",
      schedule: "Scheduled Deliveries",
      profile: "Profile"
    };

    document.title = `${APP_NAME} - ${tabNames[activeTab] || "Home"} | ${username}`;
  }, [activeTab, username]);

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#fbf7f1_0%,#f4eadc_100%)] font-['Plus_Jakarta_Sans',sans-serif] text-[#171b1a]">
      {/* Header with enhanced accessibility and mobile responsiveness */}
      <header className="sticky top-0 z-10 border-b border-[#1d1714]/8 bg-[#fffaf4]/88 px-4 py-3 backdrop-blur-xl">
        <div className="container mx-auto max-w-7xl flex justify-between items-center">
          <div className="flex items-center">
            <button
              className="md:hidden mr-3 rounded-lg p-2 transition-colors hover:bg-[#f1e4d5] focus:outline-none focus:ring-2 focus:ring-[#a8573f] focus:ring-offset-2"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Toggle mobile menu"
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-menu"
            >
              <Menu size={24} className="text-[#2c221d]" />
            </button>
            <div className="flex items-center">
              <Store size={28} className="mr-2 text-[#a8573f]" />
              <h1 className="text-3xl font-bold tracking-[-0.04em] text-[#2c221d]">
                Blip<span className="text-[#a8573f]">Out</span>
              </h1>
            </div>
          </div>

          <div className="hidden md:flex items-center space-x-6">
            {["home", "stores", "orders", "schedule"].map((tab) => (
              <div key={tab} className="relative">
                <button
                  className={`px-3 py-2 rounded-2xl transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-[#a8573f] focus:ring-offset-2 ${
                    activeTab === tab
                      ? "text-[#2c221d] font-medium"
                      : "text-[#6c5b52] hover:text-[#2c221d]"
                  }`}
                  onClick={() => setActiveTab(tab)}
                  aria-current={activeTab === tab ? "page" : undefined}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  {activeTab === tab && (
                    <motion.div
                      layoutId="tab-indicator"
                      className="absolute bottom-0 left-0 right-0 mx-1 h-1 rounded-full bg-[#a8573f]"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.3 }}
                    />
                  )}
                </button>
                {activeTab === tab && (
                  <motion.div
                    layoutId="tab-background"
                    className="absolute inset-0 -z-10 rounded-2xl bg-[#f1e4d5]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2 }}
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center space-x-2">
            <div className="relative w-full max-w-xs hidden md:block">
              <input
                type="text"
                placeholder="Search products and stores..."
                value={searchTerm}
                onChange={(e) => handleSearch(e.target.value)}
                className="w-full rounded-2xl border border-[#1d1714]/10 bg-white/88 py-2 pl-10 pr-4 transition-colors focus:border-[#a8573f] focus:outline-none focus:ring-1 focus:ring-[#a8573f]"
                aria-label="Search"
              />
              <Search
                size={18}
                className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
              />
            </div>
            <button
              className="relative rounded-full p-2 transition-colors hover:bg-[#f1e4d5] focus:outline-none focus:ring-2 focus:ring-[#a8573f] focus:ring-offset-2 md:hidden"
              onClick={() => handleSearch(searchTerm || " ")}
              aria-label="Search"
            >
              <Search size={20} className="text-[#2c221d]" />
            </button>
            <button
              className="relative rounded-full p-2 transition-colors hover:bg-[#f1e4d5] focus:outline-none focus:ring-2 focus:ring-[#a8573f] focus:ring-offset-2"
              onClick={() => setShowNotifications((prev) => !prev)}
              aria-label="Notifications"
              aria-expanded={showNotifications}
              aria-haspopup="true"
              aria-controls="notifications-menu"
            >
              <Bell size={20} className="text-[#2c221d]" />
              {notifications.filter(n => !n.read).length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#efd7cc] text-xs text-[#2c221d]">
                  {notifications.filter(n => !n.read).length}
                </span>
              )}
            </button>
            <button
              className="rounded-full p-2 transition-colors hover:bg-[#f1e4d5] focus:outline-none focus:ring-2 focus:ring-[#a8573f] focus:ring-offset-2"
              onClick={() => setShowUserProfile((prev) => !prev)}
              aria-label="User profile"
              aria-expanded={showUserProfile}
              aria-haspopup="true"
              aria-controls="user-menu"
            >
              <User size={20} className="text-[#2c221d]" />
            </button>
          </div>
        </div>
      </header>

      {/* Enhanced Mobile Search Bar (shown on small screens) */}
      <div className="border-b border-[#1d1714]/8 bg-[#fffaf4]/88 px-4 py-3 md:hidden">
        <div className="relative">
          <input
            type="text"
            placeholder="Search products and stores..."
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full rounded-2xl border border-[#1d1714]/10 bg-white/88 py-2 pl-10 pr-4 transition-colors focus:border-[#a8573f] focus:outline-none focus:ring-1 focus:ring-[#a8573f]"
            aria-label="Search mobile"
          />
          <Search
            size={18}
            className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
          />
          {searchTerm && (
            <button
              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-700"
              onClick={() => {
                setSearchTerm("");
                setIsSearching(false);
              }}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Mobile Menu Drawer with improved animation and accessibility */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileMenuOpen(false)}
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile menu"
          >
            <motion.div
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", damping: 25 }}
              className="fixed left-0 top-0 h-full w-3/4 max-w-xs z-50 bg-white shadow-xl p-5 overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center mb-6">
                <div className="flex items-center">
                  <Store size={24} className="mr-2 text-[#2b3939]" />
                  <h2 className="text-xl font-bold text-[#2b3939]">{APP_NAME}</h2>
                </div>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-2 rounded-full hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-[#2b3939] focus:ring-offset-2"
                  aria-label="Close menu"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-1">
                {[
                  { id: "home", label: "Home", icon: <Home size={20} /> },
                  { id: "stores", label: "Stores", icon: <Store size={20} /> },
                  { id: "orders", label: "Orders", icon: <Package size={20} /> },
                  { id: "schedule", label: "Schedule", icon: <CalendarIcon size={20} /> },
                  { id: "profile", label: "Profile", icon: <User size={20} /> }
                ].map((item) => (
                  <button
                    key={item.id}
                    className={`w-full text-left p-3 rounded-2xl flex items-center focus:outline-none focus:ring-2 focus:ring-[#2b3939] ${
                      activeTab === item.id
                        ? "bg-[#f8f6f0] text-[#2b3939]"
                        : "text-gray-600 hover:bg-[#f8f6f0]"
                    }`}
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsMobileMenuOpen(false);
                    }}
                    aria-current={activeTab === item.id ? "page" : undefined}
                  >
                    <span className="mr-3">{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="pt-4 mt-4 border-t border-gray-100">
                <button
                  className="w-full text-left p-3 rounded-2xl flex items-center text-gray-600 hover:bg-[#f8f6f0] focus:outline-none focus:ring-2 focus:ring-[#2b3939]"
                  onClick={() => {
                    setShowNotifications(true);
                    setIsMobileMenuOpen(false);
                  }}
                >
                  <MessageSquare size={20} className="mr-3" />
                  Quick Help
                </button>

                <button
                  className="w-full text-left p-3 rounded-2xl flex items-center text-gray-600 hover:bg-[#f8f6f0] focus:outline-none focus:ring-2 focus:ring-[#2b3939]"
                  onClick={() => {
                    setShowNotifications(true);
                    setIsMobileMenuOpen(false);
                  }}
                >
                  <Bell size={20} className="mr-3" />
                  Notifications
                  {notifications.filter(n => !n.read).length > 0 && (
                    <span className="ml-2 bg-[#fdd6fd] text-[#2b3939] text-xs rounded-full w-5 h-5 flex items-center justify-center">
                      {notifications.filter(n => !n.read).length}
                    </span>
                  )}
                </button>

                <button
                  className="w-full text-left p-3 rounded-2xl flex items-center text-gray-600 hover:bg-[#f8f6f0] focus:outline-none focus:ring-2 focus:ring-[#2b3939]"
                >
                  <Settings size={20} className="mr-3" />
                  Settings
                </button>

                <button
                  className="w-full text-left p-3 rounded-2xl flex items-center text-red-500 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 mt-4"
                  onClick={handleLogout}
                >
                  <LogOut size={20} className="mr-3" />
                  Log Out
                </button>
              </div>

              <div className="absolute bottom-6 left-0 right-0 px-5">
                <Button
                  variant="secondary"
                  icon={<Bell size={16} />}
                  fullWidth
                  className="py-3"
                  onClick={() => {
                    setShowNotifications(true);
                    setIsMobileMenuOpen(false);
                  }}
                >
                  Open Notifications
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content with improved layout */}
      <main className="container mx-auto max-w-7xl px-4 py-6 pb-24 md:pb-6">
        {/* Welcome Section with personalized greeting */}
        <div className="flex flex-col gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-[-0.04em] text-[#2c221d]">
              Hello, {username}
            </h1>
            <p className="mt-1 text-[#6c5b52]">
              Browse nearby stores, continue recent orders, and pick up where you left off.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[28px] border border-[#1d1714]/8 bg-[linear-gradient(180deg,#fffdfa_0%,#f7efe4_100%)] px-4 py-4 shadow-[0_18px_45px_rgba(31,24,20,0.06)]">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#87756b]">
                Nearby stores
              </p>
              <p className="mt-2 text-2xl font-semibold text-[#2c221d]">{nearbyStores.length}</p>
              <p className="mt-2 text-sm text-[#6c5b52]">Stores currently visible in your local radius.</p>
            </div>
            <div className="rounded-[28px] border border-[#1d1714]/8 bg-[linear-gradient(180deg,#fffdfa_0%,#f4ebdf_100%)] px-4 py-4 shadow-[0_18px_45px_rgba(31,24,20,0.06)]">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#87756b]">
                Order activity
              </p>
              <p className="mt-2 text-2xl font-semibold text-[#2c221d]">{activeScheduledCount}</p>
              <p className="mt-2 text-sm text-[#6c5b52]">Scheduled or active deliveries needing attention.</p>
            </div>
            <div className="rounded-[28px] border border-[#1d1714]/8 bg-[linear-gradient(180deg,#fffdfa_0%,#f4ece1_100%)] px-4 py-4 shadow-[0_18px_45px_rgba(31,24,20,0.06)]">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#87756b]">
                Wallet balance
              </p>
              <p className="mt-2 text-2xl font-semibold text-[#2c221d]">₹{demoWalletBalance.toLocaleString("en-IN")}</p>
              <p className="mt-2 text-sm text-[#6c5b52]">Demo-ready balance for investor walkthroughs.</p>
            </div>
            <div className="rounded-[28px] border border-[#1d1714]/8 bg-[linear-gradient(180deg,#fffdfa_0%,#f7efe4_100%)] px-4 py-4 shadow-[0_18px_45px_rgba(31,24,20,0.06)]">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#87756b]">
                {assistantName}
              </p>
              <p className="mt-2 text-2xl font-semibold text-[#2c221d]">{unreadNotificationsCount}</p>
              <p className="mt-2 text-sm text-[#6c5b52]">Unread updates plus quick help with nearby stores and orders.</p>
            </div>
          </div>
        </div>

        {/* Main Content based on active tab with AnimatePresence for smooth transitions */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
          >
            {renderActiveTabContent()}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile Navigation */}
      <MobileNavigation />

      {/* Modals and Panels */}
      <AnimatePresence>
        {showUserProfile && <UserProfileMenu />}
      </AnimatePresence>

      <AnimatePresence>
        {showNotifications && <NotificationsPanel />}
      </AnimatePresence>

      <AnimatePresence>
        {showProfileEditor && <ProfileEditorModal />}
      </AnimatePresence>

      <AnimatePresence>
        {showProductModal && (
          <ProductModal
            product={selectedProduct}
            onClose={() => {
              setShowProductModal(false);
              setSelectedProduct(null);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showStoreDetails && (
          <StoreDetailsModal
            onClose={() => {
              setShowStoreDetails(false);
              setStoreDetailsId(null);
            }}
          />
        )}
      </AnimatePresence>

      {/* Enhanced Footer */}
      <footer className="mt-auto border-t border-[#1d1714]/8 bg-[#fffaf4]/88 px-4 py-6 text-[#6c5b52]">
        <div className="container mx-auto max-w-7xl">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <div className="flex items-center mb-4 md:mb-0">
              <Store size={20} className="mr-2 text-[#a8573f]" />
              <span className="font-medium text-[#2c221d]">{APP_NAME}</span>
            </div>
            <p className="text-sm text-center mb-4 md:mb-0">
              © 2026 BlipOut. Local commerce, coordinated better.
            </p>
            <div className="flex gap-4 flex-wrap justify-center">
              <a
                href="#"
                className="text-gray-600 hover:text-[#2b3939] transition-colors focus:outline-none focus:underline"
              >
                Privacy
              </a>
              <a
                href="#"
                className="text-gray-600 hover:text-[#2b3939] transition-colors focus:outline-none focus:underline"
              >
                Terms
              </a>
              <a
                href="#"
                className="text-gray-600 hover:text-[#2b3939] transition-colors focus:outline-none focus:underline"
              >
                Support
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default UserDashboard;
