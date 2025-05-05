import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getDistance } from "geolib";
import { MapContainer, TileLayer, Marker, Popup, Circle } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useClerk } from "@clerk/clerk-react";
import { useNavigate } from "react-router-dom";

// Custom TailwindCSS animation class for pulse effect
// No external dependencies needed

// Import Lucide icons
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
} from "lucide-react";

// Fix for Leaflet marker icon issue
import icon from "leaflet/dist/images/marker-icon.png";
import iconShadow from "leaflet/dist/images/marker-shadow.png";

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

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

L.Marker.prototype.options.icon = DefaultIcon;

// Enhanced weather data for each store location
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
const storeListings = [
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
        image: "https://images.unsplash.com/photo-1598965675045-45c7c640ef2b",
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
        image: "https://images.unsplash.com/photo-1612880306155-62805b3526b1",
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
        image: "https://images.unsplash.com/photo-1633945274405-b6c8069046eb",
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
        image: "https://images.unsplash.com/photo-1626790699483-2cd802a71c4e",
      },
      {
        id: 305,
        name: "Schezwan Noodles",
        price: "₹180",
        category: "Chinese",
        image: "https://images.unsplash.com/photo-1567620832903-9fc6debc209f",
      },
      {
        id: 306,
        name: "Chole Bhature",
        price: "₹160",
        category: "North Indian",
        image: "https://images.unsplash.com/photo-1589352611784-fee5591070ab",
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
    offers: "Free sample with every purchase",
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
        image: "https://images.unsplash.com/photo-1592945403407-397b0c65a242",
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
        image: "https://images.unsplash.com/photo-1596704017254-9197ef6c6931",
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
        image: "https://images.unsplash.com/photo-1631815588090-d4bfec5b1dcb",
      },
      {
        id: 603,
        name: "Paracetamol",
        price: "₹25",
        category: "Medicines",
        image: "https://images.unsplash.com/photo-1550572017-9a5daa9e6826",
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

// Mocked chat suggestions based on user behavior
const chatSuggestions = [
  "Find grocery stores near me",
  "Show me deals on electronics",
  "Where can I buy organic produce?",
  "Best restaurants within 2km",
  "Show me high-rated stores",
  "Pharmacies open 24 hours",
  "Fashion stores with discounts",
];

// User profile data
const userProfileData = {
  name: "Saif",
  email: "saif@example.com",
  phone: "+91 9876543210",
  address: "123 Main St, Tirupati, Andhra Pradesh, India",
  preferredPayment: "Credit Card",
  savedLocations: [
    {
      name: "Home",
      address: "123 Main St, Tirupati",
      coords: { lat: 13.63, lng: 79.42 },
    },
    {
      name: "Office",
      address: "Tech Park, Renigunta Rd",
      coords: { lat: 13.638, lng: 79.425 },
    },
    {
      name: "Gym",
      address: "FitZone, Gandhi Rd",
      coords: { lat: 13.635, lng: 79.423 },
    },
  ],
  preferences: {
    preferredStoreType: "grocery",
    notificationsEnabled: true,
    darkModePreferred: false,
    language: "English",
    currency: "INR",
  },
  statistics: {
    totalOrders: 15,
    totalSpent: "₹7,890",
    favoriteStore: "Fresh Basket Market",
    averageRating: 4.8,
  },
  membershipTier: "Gold",
  membershipBenefits: ["Priority Orders", "10% Discount", "Free Delivery"],
  joinedDate: "January 2025",
  upcomingOrders: [
    {
      id: "BZ-4567",
      item: "Weekly Groceries",
      date: "2025-04-20",
      status: "Scheduled",
    },
    {
      id: "BZ-7890",
      item: "Electronics",
      date: "2025-04-22",
      status: "Scheduled",
    },
  ],
};

// Sample notifications
const notifications = [
  {
    id: 1,
    type: "order",
    title: "Order Confirmed",
    message: "Your order has been confirmed and is being processed",
    time: "10 mins ago",
    read: false,
  },
  {
    id: 2,
    type: "promotion",
    title: "Weekend Offer",
    message: "Get 15% off on all stores this weekend!",
    time: "2 hours ago",
    read: true,
  },
  {
    id: 3,
    type: "system",
    title: "System Maintenance",
    message: "Scheduled maintenance from 2AM-4AM tonight",
    time: "5 hours ago",
    read: true,
  },
  {
    id: 4,
    type: "account",
    title: "Profile Updated",
    message: "Your account details have been updated successfully",
    time: "1 day ago",
    read: true,
  },
  {
    id: 5,
    type: "order",
    title: "New Store Added",
    message: "Try our new nearby store for your next purchase!",
    time: "2 days ago",
    read: true,
  },
];

// Sample scheduled deliveries
const scheduledOrders = [
  {
    id: "BO-1234",
    date: "2025-04-21",
    time: "10:00-12:00",
    item: "Birthday Gift",
    store: "Fashion Trends",
    status: "Confirmed",
    address: "456 Park Avenue, Tirupati",
  },
  {
    id: "BO-5678",
    date: "2025-04-23",
    time: "14:00-16:00",
    item: "Electronics",
    store: "Tech World Electronics",
    status: "Pending",
    address: "Tech Park, Renigunta Rd",
  },
  {
    id: "BO-9012",
    date: "2025-04-25",
    time: "09:00-11:00",
    item: "Medicine Delivery",
    store: "MediQuick Pharmacy",
    status: "Confirmed",
    address: "123 Main St, Tirupati",
  },
];

// Past orders
const pastOrders = [
  {
    id: "BO-1234",
    date: "2025-03-20",
    store: "Fresh Basket Market",
    status: "Delivered",
    amount: "₹649",
    item: "Groceries",
    address: "123 Main St, Tirupati",
  },
  {
    id: "BO-0987",
    date: "2025-03-15",
    store: "Tech World Electronics",
    status: "Delivered",
    amount: "₹12,999",
    item: "Smartphone",
    address: "Tech Park, Renigunta Rd",
  },
  {
    id: "BO-5678",
    date: "2025-04-01",
    store: "Fashion Trends",
    status: "In Transit",
    amount: "₹2,499",
    item: "Clothing",
    address: "Event Center, Gandhi Rd",
  },
  {
    id: "BO-2468",
    date: "2025-03-25",
    store: "Spice Route Restaurant",
    status: "Delivered",
    amount: "₹749",
    item: "Food Delivery",
    address: "123 Main St, Tirupati",
  },
  {
    id: "BO-1357",
    date: "2025-03-10",
    store: "HealthFirst Pharmacy",
    status: "Delivered",
    amount: "₹459",
    item: "Medicines",
    address: "Government Office, Main Rd",
  },
];

// Enhanced UI Component
const UserDashboard = () => {
  const { signOut } = useClerk();
  const navigate = useNavigate();
  
  // Handle logout function
  const handleLogout = async () => {
    try {
      // Show a logout message
      const logoutMessage = document.createElement("div");
      logoutMessage.className =
        "fixed top-4 right-4 bg-[#bce5ff] text-[#2b3939] px-5 py-3 rounded-xl border border-[#bce5ff]/50 font-medium shadow-md z-50";
      logoutMessage.textContent = "Signing you out...";
      document.body.appendChild(logoutMessage);

      // Clear user data from localStorage
      localStorage.removeItem("userRole");
      localStorage.setItem("isSignedIn", "false");

      // Use Clerk's signOut method
      await signOut();

      // Update the logout message
      logoutMessage.textContent = "Successfully logged out";

      // Remove the message after 3 seconds
      setTimeout(() => {
        document.body.removeChild(logoutMessage);
      }, 3000);

      // Navigate to home page
      navigate("/");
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
        document.body.removeChild(errorMessage);
      }, 3000);
    }
  };
  // State variables
  const [username, setUsername] = useState(userProfileData.name);
  const [userLocation, setUserLocation] = useState(null);
  const [nearbyStores, setNearbyStores] = useState([]);
  const [selectedStore, setSelectedStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showUserProfile, setShowUserProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("home");
  const [searchTerm, setSearchTerm] = useState("");
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showProductView, setShowProductView] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showStoreDetails, setShowStoreDetails] = useState(false);
  const [storeDetailsId, setStoreDetailsId] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    {
      id: 1,
      type: "bot",
      text: `Hi ${userProfileData.name}! I'm Maya, your personal shopping assistant. How can I help you today?`,
      timestamp: new Date(),
    },
  ]);
  const [currentMessage, setCurrentMessage] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const chatContainerRef = useRef(null);
  
  // Advanced chatbot personalization
  const [userPreferences, setUserPreferences] = useState({
    favoriteCategories: userProfileData.preferences.preferredStoreType ? [userProfileData.preferences.preferredStoreType] : [],
    recentSearches: [],
    viewedProducts: [],
    interactionHistory: [],
    timeOfDay: new Date().getHours() < 12 ? "morning" : 
               new Date().getHours() < 17 ? "afternoon" : "evening",
    mood: "neutral", // neutral, happy, busy
    responseStyle: "friendly", // friendly, professional, concise
    aiSuggestions: true
  });
  
  // Chat context tracking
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

  // Fetch user location and initialize data on component mount
  useEffect(() => {
    setTimeout(() => setLoading(false), 1000);

    if (!navigator.geolocation) {
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userCoords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setUserLocation(userCoords);

        const filteredStores = storeListings
          .map((store) => ({
            ...store,
            distance: (getDistance(userCoords, store.location) / 1000).toFixed(
              1
            ),
          }))
          .filter((store) => store.distance <= 10);

        setNearbyStores(filteredStores);
        setLoading(false);
      },
      (err) => {
        setLoading(false);

        // Fallback location for demo
        const fallbackLocation = {
          latitude: 13.63,
          longitude: 79.42,
        };

        setUserLocation(fallbackLocation);

        const filteredStores = storeListings
          .map((store) => ({
            ...store,
            distance: (
              getDistance(fallbackLocation, store.location) / 1000
            ).toFixed(1),
          }))
          .filter((store) => store.distance <= 10);

        setNearbyStores(filteredStores);
      }
    );

    // Listen for screen size changes
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsMobileMenuOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Chat scroll to bottom effect with smooth animation
  useEffect(() => {
    if (chatContainerRef.current) {
      const scrollOptions = {
        top: chatContainerRef.current.scrollHeight,
        behavior: 'smooth'
      };
      chatContainerRef.current.scrollTo(scrollOptions);
    }
  }, [chatMessages]);

  // Enhanced search products across all stores with shop grouping
  const handleSearch = (term) => {
    setSearchTerm(term);

    if (!term.trim()) {
      setFilteredProducts([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);

    // Search across all store products with better context awareness
    const results = [];
    const storesWithMatchingProducts = new Map(); // Track stores with matching products
    
    // First pass: Find all matching products
    storeListings.forEach((store) => {
      if (store.products) {
        // Check if store name or type matches search term
        const storeNameMatches = store.name.toLowerCase().includes(term.toLowerCase());
        const storeTypeMatches = store.storeType.toLowerCase().includes(term.toLowerCase()) || 
                                 store.specialization.toLowerCase().includes(term.toLowerCase());
        
        // Track matching products for this store
        const matchingProducts = [];
        
        store.products.forEach((product) => {
          // Check if product matches the search term
          const productMatches = 
            product.name.toLowerCase().includes(term.toLowerCase()) ||
            product.category.toLowerCase().includes(term.toLowerCase());
            
          if (productMatches || storeNameMatches || storeTypeMatches) {
            const enhancedProduct = {
              ...product,
              storeName: store.name,
              storeId: store.id,
              storeType: store.storeType,
              storeImage: store.imageUrl,
              storeDistance: store.distance,
              storeRating: store.rating,
              // Add relevance score for sorting
              relevanceScore: productMatches ? 10 : (storeNameMatches ? 5 : 3)
            };
            
            results.push(enhancedProduct);
            matchingProducts.push(enhancedProduct);
          }
        });
        
        // If this store has matching products, add it to our Map
        if (matchingProducts.length > 0) {
          storesWithMatchingProducts.set(store.id, {
            store,
            matchingProducts,
            relevanceScore: storeNameMatches ? 10 : (storeTypeMatches ? 5 : 
              Math.max(...matchingProducts.map(p => p.relevanceScore)))
          });
        }
      }
    });
    
    // Sort results by relevance
    results.sort((a, b) => b.relevanceScore - a.relevanceScore);
    
    // Add store grouping metadata to the results
    const groupedResults = {
      allProducts: results,
      storeGroups: Array.from(storesWithMatchingProducts.values())
        .sort((a, b) => b.relevanceScore - a.relevanceScore)
    };
    
    setFilteredProducts(groupedResults);
  };

  const viewProductDetails = (product) => {
    setSelectedProduct(product);
    setShowProductModal(true);
  };

  const viewStoreDetails = (storeId) => {
    setStoreDetailsId(storeId);
    setShowStoreDetails(true);
  };

  // Enhanced personalized chat assistant
  const handleSendMessage = (e) => {
    e.preventDefault();

    if (!currentMessage.trim()) return;

    // Track user's message for personalization
    const userMsg = {
      id: chatMessages.length + 1,
      type: "user",
      text: currentMessage,
      timestamp: new Date(),
    };

    setChatMessages([...chatMessages, userMsg]);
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
      
      // Detect topic
      const topics = {
        'price': ['price', 'cost', 'expensive', 'cheap', 'discount', 'deal', 'offer', 'promotion'],
        'availability': ['available', 'in stock', 'when', 'hours', 'open', 'closed', 'delivery'],
        'comparison': ['better', 'best', 'difference', 'compare', 'versus', 'vs'],
        'recommendations': ['recommend', 'suggest', 'best option', 'what should i', 'which one'],
        'specifications': ['specs', 'details', 'features', 'quality', 'size', 'color', 'made of']
      };
      
      for (const [topic, keywords] of Object.entries(topics)) {
        if (keywords.some(keyword => msgLower.includes(keyword))) {
          newContext.currentTopic = topic;
          break;
        }
      }
      
      setChatContext(newContext);
      
      // Update user preferences
      const newPreferences = {...userPreferences};
      
      // Update mood based on message sentiment
      const positiveWords = ['love', 'great', 'amazing', 'awesome', 'good', 'like', 'thanks', 'perfect'];
      const negativeWords = ['bad', 'worst', 'hate', 'terrible', 'annoying', 'useless', 'disappointing'];
      
      if (positiveWords.some(word => msgLower.includes(word))) {
        newPreferences.mood = "happy";
      } else if (negativeWords.some(word => msgLower.includes(word))) {
        newPreferences.mood = "frustrated";
      }
      
      // Track category interests
      for (const [category, keywords] of Object.entries({
        'grocery': ['groceries', 'vegetable', 'fruit', 'food', 'fresh', 'organic'],
        'electronics': ['phone', 'laptop', 'gadget', 'tech', 'electronic', 'computer'],
        'restaurant': ['food', 'meal', 'dinner', 'lunch', 'breakfast', 'eat', 'restaurant'],
        'fashion': ['clothes', 'dress', 'outfit', 'shirt', 'pant', 'jean', 'fashion'],
        'beauty': ['makeup', 'cosmetic', 'beauty', 'skincare', 'lipstick', 'perfume'],
        'health': ['medicine', 'healthcare', 'vitamin', 'pharmacy', 'medical', 'supplement']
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

    // Calculate realistic response time based on message length and context
    const baseResponseTime = 300; // base time in ms
    const wordsPerSecond = 5; // simulated AI thinking speed
    const messageWordCount = currentMessage.split(' ').length;
    const thinkingTime = Math.min(1200, baseResponseTime + (messageWordCount / wordsPerSecond * 100));
    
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
          "find", "search", "looking for", "where", "need", "want", "show me", "get", "buy", "purchase", "interested in"
        ];
        
        const hasSearchIntent = productKeywords.some(keyword => msg.includes(keyword));
        
        // Check specific store references
        const storeMatches = storeListings.filter(store => 
          msg.includes(store.name.toLowerCase())
        );
        
        // Enhanced product category detection
        const productCategories = {
          'grocery': ['groceries', 'vegetable', 'fruit', 'food item', 'fresh', 'organic', 'produce', 'dairy', 'meat', 'bakery', 'bread', 'snack'],
          'electronics': ['phone', 'laptop', 'gadget', 'tech', 'electronic', 'computer', 'device', 'headphone', 'speaker', 'tv', 'television', 'camera', 'tablet', 'smart', 'wireless', 'bluetooth'],
          'restaurant': ['food', 'meal', 'dinner', 'lunch', 'breakfast', 'eat', 'restaurant', 'hungry', 'cafe', 'biryani', 'dosa', 'thali', 'cuisine', 'dish', 'menu', 'order', 'delivery', 'takeout'],
          'fashion': ['clothes', 'dress', 'outfit', 'shirt', 'pant', 'jean', 'fashion', 'wear', 'accessory', 'shoe', 'apparel', 'clothing', 'style', 'trend', 'collection', 'designer', 'casual', 'formal'],
          'beauty': ['makeup', 'cosmetic', 'beauty', 'skincare', 'lipstick', 'perfume', 'fragrance', 'nail', 'facial', 'cream', 'lotion', 'hair', 'salon', 'spa', 'treatment', 'mask'],
          'health': ['medicine', 'healthcare', 'vitamin', 'pharmacy', 'medical', 'supplement', 'drug', 'prescription', 'health', 'wellness', 'fitness', 'nutrition', 'organic', 'natural', 'remedy']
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
        
        // Find stores by category
        let storesByCategory = [];
        if (categoryMatch) {
          storesByCategory = storeListings
            .filter(store => store.storeType === categoryMatch)
            .sort((a, b) => {
              // Prioritize by distance and user preferences
              let scoreA = parseFloat(a.distance) * -1; // Closer is better
              let scoreB = parseFloat(b.distance) * -1;
              
              // Boost score for stores with higher ratings
              scoreA += a.rating * 0.5;
              scoreB += b.rating * 0.5;
              
              return scoreB - scoreA;
            });
        }
        
        // Advanced product search with fuzzy matching
        let potentialProducts = [];
        storeListings.forEach(store => {
          if (store.products) {
            store.products.forEach(product => {
              let matchScore = 0;
              
              // Check for exact name inclusion
              if (msg.includes(product.name.toLowerCase())) {
                matchScore += 3; 
              }
              
              // Check for partial name match
              const productWords = product.name.toLowerCase().split(' ');
              productWords.forEach(word => {
                if (word.length > 3 && msg.includes(word)) {
                  matchScore += 1;
                }
              });
              
              // Check for category match
              if (product.category.toLowerCase().includes(msg) || 
                  msg.includes(product.category.toLowerCase())) {
                matchScore += 2;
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
        
        // Context-sensitive greetings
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
            text: `I'm Maya, your AI shopping assistant! I'm designed to help you find the perfect products and stores based on your preferences. How can I assist you today?`,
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
          
          return {
            text: `${moodAdjustment}I found "${product.name}" at ${product.storeName}! It's priced at ${product.price} and the store is just ${product.storeDistance}km away.${additionalText} Would you like to see more details?`,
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
              productCategories[favoriteCategory].some(keyword => 
                p.name.toLowerCase().includes(keyword) || 
                p.category.toLowerCase().includes(keyword)
              )
            ).slice(0, 3);
          }
          
          let personalizedText = "";
          if (relevantProducts.length > 0) {
            personalizedText = ` Based on your interests, they have ${relevantProducts.length} ${userPreferences.favoriteCategories[0]} items that might interest you, like "${relevantProducts[0].name}".`;
          }
          
          return {
            text: `${moodAdjustment}${store.name} is ${store.distance}km away from you. They specialize in ${store.specialization} and are ${store.openHours} today.${personalizedText} Would you like to explore their products?`,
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
          
          return {
            text: `For ${categoryMatch} items, I recommend ${topStore.name}. They're just ${topStore.distance}km away with a rating of ${topStore.rating}/5 and offer ${topStore.specialization}.${weatherInfo}${bestTimeToVisit} Would you like to check them out?`,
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
              }
            } : null,
            actionText: userPreferences.favoriteCategories.length > 0 ? 
              `Explore ${userPreferences.favoriteCategories[0]}` : 
              userPreferences.viewedProducts.length > 0 ?
              "Continue Exploring" : null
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
              }
            }
          }
          
          return {
            text: `${moodAdjustment}I found some great deals for you! Fashion Trends has a 'Buy 2 Get 1 Free' offer, Fresh Basket Market is offering 20% off on fruits, and Tech World Electronics has special EMI options.${personalizedDeals} Which one interests you?`,
            actionable: personalizedDeals.length > 0,
            action: personalizedDeals.length > 0 ? () => {
              const category = userPreferences.favoriteCategories[0];
              const stores = storeListings.filter(s => s.storeType === category);
              if (stores.length > 0) {
                viewStoreDetails(stores[0].id);
              }
            } : null,
            actionText: personalizedDeals.length > 0 ? `View ${userPreferences.favoriteCategories[0].charAt(0).toUpperCase() + userPreferences.favoriteCategories[0].slice(1)} Deals` : null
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
            
            // Find an unviewed category
            const allCategories = ['grocery', 'electronics', 'restaurant', 'fashion', 'beauty', 'health'];
            const unviewedCategories = allCategories.filter(c => !viewedCategories.has(c));
            
            if (unviewedCategories.length > 0) {
              const newCategory = unviewedCategories[0];
              const stores = storeListings.filter(s => s.storeType === newCategory);
              if (stores.length > 0) {
                const store = stores[0];
                recommendationText = `I think you might enjoy exploring something new! Have you considered checking out ${store.name}? They offer excellent ${newCategory} options with a rating of ${store.rating}/5.`;
                actionTarget = store.id;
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
                                     userProfileData.preferences.preferredStoreType;
                                     
            const recommendedStores = storeListings.filter(store => 
              store.storeType === userPreferredType
            );
            
            if (recommendedStores.length > 0) {
              const store = recommendedStores[0];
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
  };

  const handleSuggestionClick = (suggestion) => {
    setCurrentMessage(suggestion);

    // Auto-send after a short delay
    setTimeout(() => {
      const fakeEvent = { preventDefault: () => {} };
      handleSendMessage(fakeEvent);
    }, 300);
  };

  // Enhanced Card component
  const Card = ({ children, className = "" }) => {
    return (
      <div
        className={`rounded-2xl shadow-lg bg-white border border-gray-100 overflow-hidden ${className}`}
      >
        {children}
      </div>
    );
  };

  // Chat typing indicator component
  const TypingIndicator = () => (
    <div className="flex items-center space-x-1 py-2 px-3 rounded-2xl bg-gray-100 w-fit">
      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></div>
      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></div>
      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></div>
    </div>
  );

  // Enhanced Button component
  const Button = ({
    children,
    onClick,
    variant = "primary",
    className = "",
    icon,
    fullWidth = false,
  }) => {
    const baseClasses =
      "rounded-2xl transition-all duration-150 flex items-center justify-center focus:outline-none";

    const variantClasses = {
      primary: "bg-[#2b3939] hover:bg-[#364646] text-white shadow-sm",
      secondary:
        "bg-[#f8f6f0] hover:bg-[#eeece6] text-[#2b3939] border border-[#e0ddcf]",
      success: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm",
      outlined:
        "bg-white hover:bg-[#f8f6f0] text-[#2b3939] border border-[#2b3939]",
    };

    return (
      <button
        onClick={onClick}
        className={`${baseClasses} ${variantClasses[variant]} ${fullWidth ? "w-full" : ""} ${className}`}
      >
        {icon && <span className="mr-2">{icon}</span>}
        {children}
      </button>
    );
  };

  // Badge component
  const Badge = ({ text, variant = "primary", size = "small" }) => {
    const variantColors = {
      primary: "bg-[#2b3939] text-white",
      secondary: "bg-[#f8f6f0] text-[#2b3939]",
      success: "bg-emerald-600 text-white",
      warning: "bg-amber-500 text-white",
      accent1: "bg-[#fdd6fd] text-[#2b3939]",
      accent2: "bg-[#bce5ff] text-[#2b3939]",
      grocery: "bg-[#bce5ff] text-[#2b3939]",
      restaurant: "bg-[#fdd6fd] text-[#2b3939]",
      electronics: "bg-[#d1f5d3] text-[#2b3939]",
      fashion: "bg-[#ffd6bc] text-[#2b3939]",
      beauty: "bg-[#e5c6ff] text-[#2b3939]",
      health: "bg-[#c2f5e9] text-[#2b3939]",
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
        } rounded-full flex items-center justify-center font-medium`}
      >
        {text}
      </span>
    );
  };

  // Store Card Component
  const StoreCard = ({ store, onViewDetails }) => {
    return (
      <Card className="transition-transform hover:translate-y-[-4px] h-full">
        <div className="p-4">
          <div className="flex justify-between items-start">
            <div className="flex items-center">
              <img
                src={store.imageUrl}
                alt={store.name}
                className="w-12 h-12 mr-3 rounded-xl p-1 bg-[#f8f6f0] shadow-sm"
              />
              <div>
                <h3 className="text-lg font-semibold text-[#2b3939]">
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
                  <span className="text-sm text-gray-600">
                    {store.distance} km
                  </span>
                </div>
              </div>
            </div>
            <Badge
              text={store.storeType}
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
              <MapPin size={14} className="mr-1" />
              <span>{store.eta}</span>
            </div>
          </div>

          <p className="mt-3 text-sm text-gray-600 line-clamp-2">
            {store.description}
          </p>

          {store.products && (
            <div className="mt-4">
              <h4 className="text-sm font-medium text-[#2b3939] mb-2">
                Popular Products
              </h4>
              <div className="flex space-x-2 overflow-x-auto pb-2 scrollbar-thin">
                {store.products.slice(0, 3).map((product) => (
                  <div
                    key={product.id}
                    className="flex-shrink-0 w-24 cursor-pointer"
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
                        src={product.image}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="text-xs text-[#2b3939] mt-1 truncate">
                      {product.name}
                    </p>
                    <p className="text-xs font-medium text-[#2b3939]">
                      {product.price}
                    </p>
                  </div>
                ))}
                <div
                  className="flex-shrink-0 w-24 cursor-pointer"
                  onClick={() => onViewDetails(store.id)}
                >
                  <div className="h-24 w-24 rounded-xl bg-[#f8f6f0] flex items-center justify-center">
                    <p className="text-[#2b3939] text-xs font-medium">
                      View All
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 flex justify-between gap-2">
            <Button
              variant="outlined"
              className="flex-1 py-2 text-sm"
              onClick={() => onViewDetails(store.id)}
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
    );
  };

  // Product Card Component
  const ProductCard = ({ product, onClick }) => {
    return (
      <div
        className="rounded-2xl bg-white shadow-md overflow-hidden border border-gray-100 cursor-pointer transition-all hover:shadow-lg hover:translate-y-[-2px]"
        onClick={() => onClick(product)}
      >
        <div className="h-48 overflow-hidden">
          <img
            src={product.image}
            alt={product.name}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="p-3">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-medium text-[#2b3939]">{product.name}</h3>
              <p className="text-sm text-gray-600">{product.category}</p>
            </div>
            <p className="font-semibold text-[#2b3939]">{product.price}</p>
          </div>
          <div className="flex items-center mt-2">
            <img
              src={product.storeImage}
              alt={product.storeName}
              className="w-5 h-5 rounded-full mr-1"
            />
            <span className="text-xs text-gray-500">{product.storeName}</span>
          </div>
        </div>
      </div>
    );
  };

  // Product Modal Component
  const ProductModal = ({ product, onClose }) => {
    if (!product) return null;

    const store = storeListings.find((s) => s.id === product.storeId);

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#333333]">
        <div className="relative w-full max-w-2xl max-h-[90vh] overflow-auto bg-white rounded-2xl shadow-xl">
          <button
            className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white text-gray-800 hover:bg-gray-200"
            onClick={onClose}
          >
            <X size={20} />
          </button>

          <div className="h-64 overflow-hidden">
            <img
              src={product.image}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="p-6">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="text-2xl font-semibold text-[#2b3939]">
                  {product.name}
                </h2>
                <div className="flex items-center mt-1">
                  <Badge text={product.category} variant="secondary" />
                  <span className="text-gray-500 text-sm ml-2">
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
                <h3 className="text-lg font-medium text-[#2b3939] mb-2">
                  Product Details
                </h3>
                <p className="text-gray-600">
                  This premium quality {product.name.toLowerCase()} is available
                  at {product.storeName}, located just {store?.distance}km away.
                </p>
              </div>

              <div>
                <h3 className="text-lg font-medium text-[#2b3939] mb-2">
                  Store Information
                </h3>
                <div className="flex items-center">
                  <img
                    src={product.storeImage}
                    alt={product.storeName}
                    className="w-10 h-10 rounded-xl mr-3"
                  />
                  <div>
                    <p className="font-medium text-[#2b3939]">
                      {product.storeName}
                    </p>
                    <div className="flex items-center mt-1 text-sm text-gray-600">
                      <Star
                        size={14}
                        className="text-amber-500"
                        fill="currentColor"
                      />
                      <span className="ml-1">{store?.rating} • </span>
                      <span className="ml-1">{store?.distance}km • </span>
                      <span className="ml-1">{store?.eta}</span>
                    </div>
                  </div>
                </div>
              </div>

              {store?.offers && (
                <div className="bg-[#f8f6f0] rounded-xl p-4">
                  <h3 className="text-sm font-medium text-[#2b3939] mb-1">
                    Special Offer
                  </h3>
                  <p className="text-sm text-gray-600">{store.offers}</p>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <Button
                  variant="secondary"
                  className="flex-1 py-3"
                  onClick={() => {
                    onClose();
                    viewStoreDetails(product.storeId);
                  }}
                >
                  View Store
                </Button>
                <Button
                  variant="primary"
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
        </div>
      </div>
    );
  };

  // Store Details Modal Component
  const StoreDetailsModal = ({ onClose }) => {
    const store = storeListings.find((d) => d.id === storeDetailsId);
    if (!store) return null;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#333333]">
        <div className="relative w-full max-w-4xl max-h-[90vh] overflow-auto bg-white rounded-2xl shadow-xl">
          <button
            className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white text-gray-800 hover:bg-gray-200"
            onClick={onClose}
          >
            <X size={20} />
          </button>

          <div className="h-48 bg-[#f8f6f0] flex items-center justify-center">
            <div className="flex flex-col items-center">
              <img
                src={store.imageUrl}
                alt={store.name}
                className="w-24 h-24 p-2 bg-white rounded-2xl shadow-md mb-3"
              />
              <h1 className="text-2xl font-bold text-[#2b3939]">
                {store.name}
              </h1>
            </div>
          </div>

          <div className="p-6">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <Badge
                text={store.storeType}
                variant={store.storeType}
                size="medium"
              />
              <div className="flex items-center text-sm text-gray-600">
                <MapPin size={14} className="mr-1" />
                <span>{store.distance} km away</span>
              </div>
              <div className="flex items-center text-sm text-gray-600">
                <Clock size={14} className="mr-1" />
                <span>{store.openHours}</span>
              </div>
              <div className="flex items-center text-sm text-gray-600">
                <Star
                  size={14}
                  className="mr-1 text-amber-500"
                  fill="currentColor"
                />
                <span>{store.rating}</span>
              </div>
            </div>

            <p className="text-gray-600 mb-6">{store.description}</p>

            <div className="mb-8">
              <h2 className="text-xl font-semibold text-[#2b3939] mb-4">
                Available Products
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {store.products &&
                  store.products.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={{
                        ...product,
                        storeName: store.name,
                        storeId: store.id,
                        storeImage: store.imageUrl,
                      }}
                      onClick={(p) => {
                        setSelectedProduct(p);
                        setShowProductModal(true);
                      }}
                    />
                  ))}
              </div>
            </div>

            {store.offers && (
              <div className="bg-[#f8f6f0] rounded-xl p-4 mb-6">
                <h3 className="font-medium text-[#2b3939] mb-1">
                  Special Offers
                </h3>
                <p className="text-gray-600">{store.offers}</p>
              </div>
            )}

            <div className="mb-6">
              <h3 className="font-medium text-[#2b3939] mb-2">Reviews</h3>
              <div className="space-y-3">
                {store.reviews.map((review, index) => (
                  <div
                    key={index}
                    className="border border-gray-100 rounded-xl p-3"
                  >
                    <div className="flex justify-between">
                      <div className="font-medium text-[#2b3939]">
                        {review.user}
                      </div>
                      <div className="flex items-center text-amber-500">
                        <Star size={14} fill="currentColor" />
                        <span className="ml-1 text-sm">{review.rating}</span>
                      </div>
                    </div>
                    <p className="text-sm text-gray-600 mt-1">
                      {review.comment}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-3 pt-2">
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
        </div>
      </div>
    );
  };

  // ChatWidget Component
  const ChatWidget = () => {
    return (
      <div
        className={`fixed bottom-0 ${chatOpen ? "right-0 left-0 sm:left-auto" : "right-4"} z-[100] transition-all duration-300`}
      >
        {!chatOpen ? (
          <button
            onClick={() => setChatOpen(true)}
            className="mb-4 p-3 sm:p-4 rounded-full bg-[#2b3939] text-white shadow-lg hover:bg-[#364646] transition-all"
            aria-label="Open chat"
          >
            <MessageSquare size={20} className="sm:w-6 sm:h-6" />
          </button>
        ) : (
          <div className="bg-white rounded-t-2xl shadow-xl w-full sm:w-96 overflow-hidden border border-gray-200 flex flex-col h-[80vh] sm:h-[520px] max-h-[80vh]">
            <div className="bg-[#2b3939] text-white p-3 sm:p-4 flex justify-between items-center">
              <div className="flex items-center">
                <Sparkles size={18} className="mr-2 sm:w-5 sm:h-5" />
                <h3 className="font-medium text-sm sm:text-base">Chat with Maya</h3>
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
                <div
                  key={msg.id}
                  className={`mb-3 sm:mb-4 ${
                    msg.type === "user" ? "ml-auto max-w-[80%] sm:max-w-[85%]" : 
                    msg.type === "product-suggestions" || msg.type === "store-suggestions" ? "w-full" : 
                    "mr-auto max-w-[80%] sm:max-w-[85%]"
                  } ${msg.isProactive ? "animate-pulse" : ""}`}
                >
                  {msg.type === "typing" ? (
                    <TypingIndicator />
                  ) : msg.type === "product-suggestions" ? (
                    <div className="bg-white rounded-xl sm:rounded-2xl p-2 sm:p-3 border border-gray-200 shadow-sm">
                      <div className="flex gap-2 overflow-x-auto py-1 pb-2">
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
                              <img src={product.image} alt={product.name} className="h-full w-full object-cover" />
                            </div>
                            <div className="text-xs font-medium truncate">{product.name}</div>
                            <div className="text-xs">{product.price}</div>
                            <div className="mt-1 flex items-center">
                              <img src={product.storeImage} alt={product.storeName} className="w-3 h-3 mr-1" />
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
                            <img src={store.imageUrl} alt={store.name} className="w-6 h-6 sm:w-8 sm:h-8 mr-1 sm:mr-2" />
                            <div>
                              <div className="text-[10px] sm:text-xs font-medium">{store.name}</div>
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
                                className={`py-1 sm:py-1.5 px-2 sm:px-3 ${msg.secondaryAction ? "flex-1" : "w-full"} bg-[#2b3939] hover:bg-[#3d4f4f] text-white rounded-lg sm:rounded-xl text-xs sm:text-sm font-medium text-center transition-colors shadow-sm`}
                                onClick={msg.action}
                              >
                                {msg.actionText || "View Details"}
                              </motion.button>
                            )}
                            
                            {msg.secondaryAction && (
                              <motion.button
                                whileHover={{ scale: 1.03 }}
                                whileTap={{ scale: 0.97 }}
                                className="flex-1 py-1 sm:py-1.5 px-2 sm:px-3 bg-[#f8f6f0] hover:bg-[#eeece6] text-[#2b3939] rounded-lg sm:rounded-xl text-xs sm:text-sm font-medium text-center transition-colors border border-gray-200"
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
                </div>
              ))}
              {isTyping && (
                <div className="max-w-[85%] mr-auto">
                  <TypingIndicator />
                </div>
              )}
            </div>

            <div className="p-2 sm:p-3 border-t border-gray-200">
              <div className="mb-2 flex flex-wrap gap-1 sm:gap-2">
                {/* Dynamic personalized chat suggestions */}
                {(() => {
                  // Generate personalized suggestions based on user context
                  const personalizedSuggestions = [];
                  
                  // Base suggestions
                  const baseSuggestions = chatSuggestions.slice(0, 2);
                  
                  // Add personalized suggestions based on preference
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
                  
                  // Combine suggestions, prioritizing personalized ones
                  const combinedSuggestions = [...personalizedSuggestions, ...baseSuggestions];
                  
                  // Return the first 3 unique suggestions
                  return Array.from(new Set(combinedSuggestions))
                    .slice(0, 3)
                    .map((suggestion, index) => (
                      <motion.button
                        key={index}
                        onClick={() => handleSuggestionClick(suggestion)}
                        className="bg-[#f8f6f0] text-[#2b3939] px-2 sm:px-3 py-1 rounded-full text-xs hover:bg-[#eeece6] transition-colors text-[10px] sm:text-xs"
                        whileHover={{ scale: 1.05, backgroundColor: '#eeece6' }}
                        whileTap={{ scale: 0.95 }}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: index * 0.1 }}
                      >
                        {suggestion}
                      </motion.button>
                    ));
                })()}
              </div>
              <form onSubmit={handleSendMessage} className="flex gap-1 sm:gap-2">
                <input
                  type="text"
                  value={currentMessage}
                  onChange={(e) => setCurrentMessage(e.target.value)}
                  placeholder={`Ask Maya about anything${userPreferences.favoriteCategories.length > 0 ? ` (try asking about ${userPreferences.favoriteCategories[0]})` : ''}...`}
                  className="flex-1 py-1.5 sm:py-2 px-2 sm:px-3 text-xs sm:text-sm border border-gray-300 rounded-lg sm:rounded-xl focus:outline-none focus:border-[#2b3939] focus:ring-1 focus:ring-[#2b3939]"
                  aria-label="Chat message input"
                />
                <motion.button
                  whileHover={{ scale: 1.05, backgroundColor: '#364646' }}
                  whileTap={{ scale: 0.95 }}
                  type="submit"
                  className="bg-[#2b3939] text-white p-1.5 sm:p-2 rounded-lg sm:rounded-xl flex items-center justify-center shadow-sm hover:bg-[#364646] transition-colors"
                  aria-label="Send message"
                >
                  <Send size={16} className="sm:w-[18px] sm:h-[18px]" />
                </motion.button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Mobile Navigation Component
  const MobileNavigation = () => {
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
  };

  // User Profile Menu Component
  const UserProfileMenu = () => {
    if (!showUserProfile) return null;

    return (
      <div
        className="fixed inset-0 z-50 flex items-start justify-end bg-[#333333]"
        onClick={() => setShowUserProfile(false)}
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
            <h2 className="text-xl font-semibold text-[#2b3939]">Profile</h2>
            <button
              onClick={() => setShowUserProfile(false)}
              className="p-2 rounded-full transition-colors hover:bg-gray-100"
            >
              <X size={20} />
            </button>
          </div>

          <div className="mb-6 text-center">
            <div className="w-20 h-20 rounded-full bg-[#f8f6f0] flex items-center justify-center mx-auto mb-2 border-2 border-[#2b3939]">
              <User size={32} className="text-[#2b3939]" />
            </div>
            <h3 className="text-xl font-medium text-[#2b3939]">
              {userProfileData.name}
            </h3>
            <p className="text-gray-600">{userProfileData.email}</p>
            <div className="mt-2 flex justify-center items-center">
              <Badge text={userProfileData.membershipTier} variant="accent1" />
            </div>
          </div>

          <div className="p-4 rounded-2xl mb-4 bg-[#f8f6f0] border border-gray-200">
            <h4 className="font-medium mb-2 text-[#2b3939]">
              Account Information
            </h4>
            <div className="grid grid-cols-2 gap-2 text-gray-700">
              <div>Phone:</div>
              <div>{userProfileData.phone}</div>
              <div>Joined:</div>
              <div>{userProfileData.joinedDate}</div>
              <div>Total Orders:</div>
              <div>{userProfileData.statistics.totalOrders}</div>
              <div>Total Spent:</div>
              <div>{userProfileData.statistics.totalSpent}</div>
            </div>
          </div>

          <div className="p-4 rounded-2xl mb-4 bg-[#f8f6f0] border border-gray-200">
            <h4 className="font-medium mb-2 text-[#2b3939] flex items-center">
              <Heart size={16} className="mr-2 text-pink-500" />
              Saved Locations
            </h4>
            <div className="space-y-2 text-gray-700">
              {userProfileData.savedLocations.map((location, index) => (
                <div
                  key={index}
                  className="flex items-center p-2 rounded-lg hover:bg-white transition-colors"
                >
                  <MapPin size={16} className="mr-2 flex-shrink-0" />
                  <div>
                    <div className="font-medium">{location.name}</div>
                    <div className="text-xs truncate max-w-full">
                      {location.address}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-2xl mb-4 bg-[#f8f6f0] border border-gray-200">
            <h4 className="font-medium mb-2 text-[#2b3939] flex items-center">
              <Star size={16} className="mr-2 text-amber-500" />
              Membership Benefits
            </h4>
            <ul className="space-y-1 text-gray-700">
              {userProfileData.membershipBenefits.map((benefit, index) => (
                <li key={index} className="flex items-center">
                  <Zap size={14} className="mr-2 text-[#2b3939]" />
                  {benefit}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 flex justify-between gap-2">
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
      </div>
    );
  };

  // Notifications Panel Component
  const NotificationsPanel = () => {
    if (!showNotifications) return null;

    return (
      <div
        className="fixed inset-0 z-50 flex items-start justify-end bg-[#333333]"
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
              className="p-2 rounded-full transition-colors hover:bg-gray-100"
            >
              <X size={20} />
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
                    ? "bg-[#f8f6f0] hover:bg-[#eeece6]"
                    : "bg-white hover:bg-[#f8f6f0] border-[#2b3939]"
                } transition-colors`}
              >
                <div className="flex">
                  <div className="mr-3 mt-1">
                    {notification.type === "order" ? (
                      <ShoppingBag size={18} className="text-[#2b3939]" />
                    ) : notification.type === "promotion" ? (
                      <Zap size={18} className="text-emerald-600" />
                    ) : notification.type === "system" ? (
                      <Settings size={18} className="text-amber-500" />
                    ) : (
                      <User size={18} className="text-[#bce5ff]" />
                    )}
                  </div>
                  <div>
                    <h4 className="font-medium text-[#2b3939]">
                      {notification.title}
                    </h4>
                    <p className="text-sm text-gray-600">
                      {notification.message}
                    </p>
                    <p className="text-xs mt-1 text-gray-500">
                      {notification.time}
                    </p>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="mt-6 flex justify-center">
            <Button variant="secondary" size="small" className="px-4 py-2">
              Mark all as read
            </Button>
          </div>
        </motion.div>
      </div>
    );
  };

  // Main Content Component
  const MainContent = () => {
    if (loading) {
      return (
        <div className="flex flex-col items-center justify-center h-64">
          <div className="h-12 w-12 rounded-full border-4 border-t-transparent border-[#2b3939] animate-spin"></div>
          <p className="mt-4 text-gray-600">Finding nearby stores...</p>
        </div>
      );
    }

    // Show enhanced search results grouped by shops
    if (isSearching && searchTerm) {
      return (
        <div>
          <div className="mb-6">
            <h2 className="text-2xl font-semibold text-[#2b3939] mb-2">
              Search Results for "{searchTerm}"
            </h2>
            {filteredProducts.allProducts && (
              <p className="text-gray-600">
                {filteredProducts.allProducts.length} products found across{" "}
                {filteredProducts.storeGroups?.length || 0} stores
              </p>
            )}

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
                Products
              </button>
            </div>
          </div>

          {filteredProducts.allProducts?.length > 0 ? (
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
                    {filteredProducts.allProducts.map((product) => (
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
                    {filteredProducts.storeGroups?.map(({ store, matchingProducts }) => (
                      <div key={store.id}>
                        <div className="flex justify-between items-start mb-4">
                          <div className="flex items-center">
                            <img
                              src={store.imageUrl}
                              alt={store.name}
                              className="w-12 h-12 mr-3 rounded-xl p-1 bg-[#f8f6f0] shadow-sm"
                            />
                            <div>
                              <h3 className="text-lg font-semibold text-[#2b3939]">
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
                                <span className="text-sm text-gray-600">
                                  {store.distance} km
                                </span>
                                <span className="mx-2 text-gray-300">•</span>
                                <Badge
                                  text={store.storeType}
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
                          <h4 className="text-sm font-medium text-[#2b3939] mb-2">
                            {matchingProducts.length} matching products
                          </h4>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                            {matchingProducts.slice(0, 5).map((product) => (
                              <div
                                key={product.id}
                                className="cursor-pointer transition-transform hover:scale-105"
                                onClick={() => viewProductDetails(product)}
                              >
                                <div className="h-24 w-full rounded-lg bg-[#f8f6f0] flex items-center justify-center overflow-hidden">
                                  <img
                                    src={product.image}
                                    alt={product.name}
                                    className="h-full w-full object-cover"
                                  />
                                </div>
                                <p className="text-xs text-[#2b3939] mt-1 truncate">
                                  {product.name}
                                </p>
                                <p className="text-xs font-medium text-[#2b3939]">
                                  {product.price}
                                </p>
                              </div>
                            ))}
                            {matchingProducts.length > 5 && (
                              <div
                                className="cursor-pointer h-24 w-full rounded-lg bg-[#f8f6f0] flex items-center justify-center"
                                onClick={() => viewStoreDetails(store.id)}
                              >
                                <p className="text-[#2b3939] text-xs font-medium text-center px-2">
                                  +{matchingProducts.length - 5} more products
                                </p>
                              </div>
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
            <div className="bg-[#f8f6f0] rounded-2xl p-8 text-center">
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
                }}
              >
                Browse All Stores
              </Button>
            </div>
          )}
        </div>
      );
    }

    // Default home view
    return (
      <div>
        {userLocation && (
          <div className="mt-4 mb-6 rounded-2xl overflow-hidden h-48 sm:h-56 md:h-64 border border-gray-200 shadow-lg">
            <div className="relative w-full h-full">
              <MapContainer
                center={[userLocation.latitude, userLocation.longitude]}
                zoom={13}
                className="h-48 sm:h-56 md:h-64 w-full"
                style={{ background: "#f9f9f9" }}
                zoomControl={false}
              >
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <Marker
                  position={[userLocation.latitude, userLocation.longitude]}
                >
                  <Popup>Your location</Popup>
                </Marker>
                <Circle
                  center={[userLocation.latitude, userLocation.longitude]}
                  radius={10000}
                  pathOptions={{
                    fillColor: "#bce5ff",
                    fillOpacity: 0.1,
                    weight: 1,
                    color: "#2b3939",
                  }}
                />
                {nearbyStores.map((store) => (
                  <Marker
                    key={store.id}
                    position={[store.location.latitude, store.location.longitude]}
                    icon={createStoreIcon(store.storeType)}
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
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-navigation">
                          <polygon points="3 11 22 2 13 21 11 13 3 11"/>
                        </svg>
                        Get Directions
                      </button>
                    </Popup>
                  </Marker>
                ))}
                <div className="leaflet-control-container">
                  <div className="leaflet-top leaflet-right">
                    <div className="leaflet-control leaflet-bar shadow-md">
                      <a 
                        href="#" 
                        title="Zoom in" 
                        className="flex items-center justify-center h-8 w-8 bg-white text-[#2b3939] rounded-t-sm hover:bg-gray-100"
                        onClick={(e) => {
                          e.preventDefault();
                          const map = e.target.closest('.leaflet-container')._leaflet_map;
                          map.zoomIn();
                        }}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                      </a>
                      <a 
                        href="#" 
                        title="Zoom out" 
                        className="flex items-center justify-center h-8 w-8 bg-white text-[#2b3939] rounded-b-sm hover:bg-gray-100"
                        onClick={(e) => {
                          e.preventDefault();
                          const map = e.target.closest('.leaflet-container')._leaflet_map;
                          map.zoomOut();
                        }}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                      </a>
                    </div>
                  </div>
                  <div className="leaflet-bottom leaflet-right">
                    <div className="leaflet-control mb-10 mr-2">
                      <button 
                        className="flex items-center justify-center h-10 w-10 rounded-full bg-[#2b3939] text-white shadow-md hover:bg-[#364646] transition-colors"
                        title="Recenter map"
                        onClick={(e) => {
                          const map = e.target.closest('.leaflet-container')._leaflet_map;
                          map.setView([userLocation.latitude, userLocation.longitude], 13);
                        }}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="3"></circle></svg>
                      </button>
                    </div>
                  </div>
                </div>
              </MapContainer>
            </div>
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-5 bg-[#ffeefa] col-span-1 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 bg-[#fdd6fd] rounded-full -mr-10 -mt-10"></div>
            <h3 className="text-lg font-semibold text-[#2b3939] mb-2 relative">
              Special Offers
            </h3>
            <p className="text-gray-600 mb-3 relative">
              Discover exclusive deals from local stores.
            </p>
            <Button
              variant="outlined"
              className="relative z-10 py-2"
              onClick={() => setChatOpen(true)}
            >
              Ask Maya
            </Button>
          </Card>

          <Card className="p-5 bg-[#e8f7ff] col-span-1 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 bg-[#bce5ff] rounded-full -mr-10 -mt-10"></div>
            <h3 className="text-lg font-semibold text-[#2b3939] mb-2 relative">
              Quick Delivery
            </h3>
            <p className="text-gray-600 mb-3 relative">
              Get your items delivered in under 30 minutes.
            </p>
            <Button
              variant="outlined"
              className="relative z-10 py-2"
              onClick={() => setChatOpen(true)}
            >
              Order Now
            </Button>
          </Card>

          <Card className="p-5 bg-[#f8f6f0] col-span-1 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 bg-[#e0e0e0] rounded-full -mr-10 -mt-10"></div>
            <h3 className="text-lg font-semibold text-[#2b3939] mb-2 relative">
              Personal Assistant
            </h3>
            <p className="text-gray-600 mb-3 relative">
              Ask Maya about products, stores, and more.
            </p>
            <Button
              variant="primary"
              className="relative z-10 py-2"
              onClick={() => setChatOpen(true)}
            >
              Chat Now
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
              >
                Filter
              </Button>
              <Button
                variant="primary"
                className="px-3 py-2 text-sm hidden md:flex"
                icon={<MapPin size={16} />}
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
              },
              {
                name: "Restaurant",
                icon: <ShoppingBag size={24} />,
                color: "bg-[#fdd6fd]",
                type: "restaurant",
              },
              {
                name: "Electronics",
                icon: <Zap size={24} />,
                color: "bg-[#d1f5d3]",
                type: "electronics",
              },
              {
                name: "Fashion",
                icon: <User size={24} />,
                color: "bg-[#ffd6bc]",
                type: "fashion",
              },
              {
                name: "Beauty",
                icon: <User size={24} />,
                color: "bg-[#e5c6ff]",
                type: "beauty",
              },
              {
                name: "Health",
                icon: <Zap size={24} />,
                color: "bg-[#c2f5e9]",
                type: "health",
              },
            ].map((category, index) => (
              <div
                key={index}
                className="flex flex-col items-center justify-center p-4 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all cursor-pointer"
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
              >
                <div
                  className={`w-12 h-12 ${category.color} rounded-full flex items-center justify-center mb-2`}
                >
                  {category.icon}
                </div>
                <span className="text-sm font-medium text-[#2b3939]">
                  {category.name}
                </span>
              </div>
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
            {pastOrders.slice(0, 3).map((order) => (
              <Card key={order.id} className="p-4">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="font-medium text-[#2b3939]">{order.item}</h3>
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
                <Button
                  variant="secondary"
                  className="w-full mt-3 py-2 text-sm"
                  icon={<Eye size={14} />}
                >
                  View Details
                </Button>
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
  };

  // Mobile, Orders, and Schedule tabs
  const renderActiveTabContent = () => {
    switch (activeTab) {
      case "home":
        return <MainContent />;
      case "stores":
        return (
          <div>
            <h2 className="text-2xl font-semibold text-[#2b3939] mb-6">
              All Nearby Stores
            </h2>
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
            <div className="space-y-4">
              {pastOrders.map((order) => (
                <Card key={order.id} className="p-4">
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
                        order.status === "Delivered" ? "accent2" : "accent1"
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
                    <p className="text-sm text-gray-500">{order.address}</p>
                    <Button
                      variant="outlined"
                      className="px-3 py-1 text-sm"
                      icon={<Eye size={14} />}
                    >
                      Details
                    </Button>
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
              {scheduledOrders.map((order) => (
                <Card key={order.id} className="p-4">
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
                  <div className="mt-4 flex gap-2">
                    <Button
                      variant="secondary"
                      className="flex-1 py-2 text-sm"
                      icon={<Eye size={14} />}
                    >
                      Details
                    </Button>
                    <Button
                      variant="outlined"
                      className="flex-1 py-2 text-sm"
                      icon={<X size={14} />}
                    >
                      Cancel
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
            <div className="mt-6">
              <Button
                variant="primary"
                className="w-full py-3"
                icon={<Calendar size={18} />}
              >
                Schedule New Delivery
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
            <Card className="p-6 mb-6">
              <div className="flex items-start">
                <div className="w-16 h-16 rounded-full bg-[#f8f6f0] flex items-center justify-center mr-4 border-2 border-[#2b3939]">
                  <User size={24} className="text-[#2b3939]" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-[#2b3939]">
                    {userProfileData.name}
                  </h3>
                  <p className="text-gray-600">{userProfileData.email}</p>
                  <div className="flex items-center mt-2">
                    <Badge
                      text={userProfileData.membershipTier}
                      variant="accent1"
                    />
                    <span className="ml-2 text-sm text-gray-500">
                      Member since {userProfileData.joinedDate}
                    </span>
                  </div>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <Card className="p-4">
                <h3 className="font-medium text-[#2b3939] mb-3">
                  Account Information
                </h3>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Phone</span>
                    <span className="text-[#2b3939]">
                      {userProfileData.phone}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Address</span>
                    <span className="text-[#2b3939]">
                      {userProfileData.address}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Payment Method</span>
                    <span className="text-[#2b3939]">
                      {userProfileData.preferredPayment}
                    </span>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  className="w-full py-2 mt-4 text-sm"
                >
                  Edit Details
                </Button>
              </Card>

              <Card className="p-4">
                <h3 className="font-medium text-[#2b3939] mb-3">
                  Membership Benefits
                </h3>
                <ul className="space-y-2">
                  {userProfileData.membershipBenefits.map((benefit, index) => (
                    <li key={index} className="flex items-start">
                      <Zap size={14} className="mr-2 mt-1 text-[#2b3939]" />
                      <span className="text-gray-600">{benefit}</span>
                    </li>
                  ))}
                </ul>
                <Button variant="primary" className="w-full py-2 mt-4 text-sm">
                  Upgrade Membership
                </Button>
              </Card>
            </div>

            <Card className="p-4 mb-6">
              <h3 className="font-medium text-[#2b3939] mb-3">
                Saved Locations
              </h3>
              <div className="space-y-3">
                {userProfileData.savedLocations.map((location, index) => (
                  <div
                    key={index}
                    className="flex justify-between items-center p-3 border border-gray-100 rounded-xl"
                  >
                    <div className="flex items-center">
                      <div className="w-8 h-8 rounded-full bg-[#f8f6f0] flex items-center justify-center mr-3">
                        <MapPin size={14} className="text-[#2b3939]" />
                      </div>
                      <div>
                        <p className="font-medium text-[#2b3939]">
                          {location.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {location.address}
                        </p>
                      </div>
                    </div>
                    <Button variant="secondary" className="px-3 py-1 text-xs">
                      Edit
                    </Button>
                  </div>
                ))}
              </div>
              <Button
                variant="outlined"
                className="w-full py-2 mt-4 text-sm"
                icon={<MapPin size={14} />}
              >
                Add New Location
              </Button>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <Button
                variant="secondary"
                className="py-3"
                icon={<Bell size={18} />}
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
          </div>
        );
      default:
        return <MainContent />;
    }
  };

  return (
    <div className="min-h-screen font-sans bg-[#f8f6f0]">
      {/* Header */}
      <header className="sticky top-0 z-10 px-4 py-3 border-b border-gray-200 bg-white">
        <div className="container mx-auto max-w-7xl flex justify-between items-center">
          <div className="flex items-center">
            <button
              className="md:hidden mr-3"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            >
              <Menu size={24} className="text-[#2b3939]" />
            </button>
            <div className="flex items-center">
              <Store size={28} className="mr-2 text-[#2b3939]" />
              <h1 className="text-3xl font-bold text-[#2b3939]">
                Maya<span className="text-[#fdd6fd]">Bazzar</span>
              </h1>
            </div>
          </div>

          <div className="hidden md:flex items-center space-x-6">
            {["home", "stores", "orders", "schedule"].map((tab) => (
              <div key={tab} className="relative">
                <button
                  className={`px-3 py-2 rounded-2xl transition-all duration-300 ${
                    activeTab === tab
                      ? "text-[#2b3939] font-medium"
                      : "text-gray-600 hover:text-[#2b3939]"
                  }`}
                  onClick={() => setActiveTab(tab)}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  {activeTab === tab && (
                    <motion.div
                      layoutId="tab-indicator"
                      className="absolute bottom-0 left-0 right-0 h-1 bg-[#2b3939] rounded-full mx-1"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.3 }}
                    />
                  )}
                </button>
                {activeTab === tab && (
                  <motion.div
                    layoutId="tab-background"
                    className="absolute inset-0 bg-[#f8f6f0] rounded-2xl -z-10"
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
                className="w-full py-2 pl-10 pr-4 rounded-2xl border border-gray-200 focus:outline-none focus:border-[#2b3939] focus:ring-1 focus:ring-[#2b3939] transition-colors"
              />
              <Search
                size={18}
                className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
              />
            </div>
            <button
              className="p-2 rounded-full transition-colors hover:bg-[#f8f6f0] relative md:hidden"
              onClick={() => handleSearch(searchTerm || " ")}
            >
              <Search size={20} className="text-[#2b3939]" />
            </button>
            <button
              className="p-2 rounded-full transition-colors hover:bg-[#f8f6f0] relative"
              onClick={() => setShowNotifications((prev) => !prev)}
            >
              <Bell size={20} className="text-[#2b3939]" />
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-[#fdd6fd] rounded-full text-[#2b3939] text-xs flex items-center justify-center">
                2
              </span>
            </button>
            <button
              className="p-2 rounded-full transition-colors hover:bg-[#f8f6f0]"
              onClick={() => setShowUserProfile((prev) => !prev)}
            >
              <User size={20} className="text-[#2b3939]" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Search Bar (shown on small screens) */}
      <div className="px-4 py-3 border-b border-gray-200 bg-white md:hidden">
        <div className="relative">
          <input
            type="text"
            placeholder="Search products and stores..."
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full py-2 pl-10 pr-4 rounded-2xl border border-gray-200 focus:outline-none focus:border-[#2b3939] focus:ring-1 focus:ring-[#2b3939] transition-colors"
          />
          <Search
            size={18}
            className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
          />
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#333333]"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <motion.div
            initial={{ x: -300 }}
            animate={{ x: 0 }}
            exit={{ x: -300 }}
            className="fixed left-0 top-0 h-full w-3/4 max-w-xs z-50 bg-white shadow-xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center">
                <Store size={24} className="mr-2 text-[#2b3939]" />
                <h2 className="text-xl font-bold text-[#2b3939]">MayaBazzar</h2>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 rounded-full hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-1">
              <button
                className={`w-full text-left p-3 rounded-2xl flex items-center ${
                  activeTab === "home"
                    ? "bg-[#f8f6f0] text-[#2b3939]"
                    : "text-gray-600 hover:bg-[#f8f6f0]"
                }`}
                onClick={() => {
                  setActiveTab("home");
                  setIsMobileMenuOpen(false);
                }}
              >
                <Home size={20} className="mr-3" />
                Home
              </button>

              <button
                className={`w-full text-left p-3 rounded-2xl flex items-center ${
                  activeTab === "stores"
                    ? "bg-[#f8f6f0] text-[#2b3939]"
                    : "text-gray-600 hover:bg-[#f8f6f0]"
                }`}
                onClick={() => {
                  setActiveTab("stores");
                  setIsMobileMenuOpen(false);
                }}
              >
                <Store size={20} className="mr-3" />
                Stores
              </button>

              <button
                className={`w-full text-left p-3 rounded-2xl flex items-center ${
                  activeTab === "orders"
                    ? "bg-[#f8f6f0] text-[#2b3939]"
                    : "text-gray-600 hover:bg-[#f8f6f0]"
                }`}
                onClick={() => {
                  setActiveTab("orders");
                  setIsMobileMenuOpen(false);
                }}
              >
                <Package size={20} className="mr-3" />
                Orders
              </button>

              <button
                className={`w-full text-left p-3 rounded-2xl flex items-center ${
                  activeTab === "schedule"
                    ? "bg-[#f8f6f0] text-[#2b3939]"
                    : "text-gray-600 hover:bg-[#f8f6f0]"
                }`}
                onClick={() => {
                  setActiveTab("schedule");
                  setIsMobileMenuOpen(false);
                }}
              >
                <CalendarIcon size={20} className="mr-3" />
                Schedule
              </button>

              <button
                className={`w-full text-left p-3 rounded-2xl flex items-center ${
                  activeTab === "profile"
                    ? "bg-[#f8f6f0] text-[#2b3939]"
                    : "text-gray-600 hover:bg-[#f8f6f0]"
                }`}
                onClick={() => {
                  setActiveTab("profile");
                  setShowUserProfile(false);
                  setIsMobileMenuOpen(false);
                }}
              >
                <User size={20} className="mr-3" />
                Profile
              </button>

              <div className="pt-4 mt-4 border-t border-gray-100">
                <button
                  className="w-full text-left p-3 rounded-2xl flex items-center text-gray-600 hover:bg-[#f8f6f0]"
                  onClick={() => {
                    setChatOpen(true);
                    setIsMobileMenuOpen(false);
                  }}
                >
                  <MessageSquare size={20} className="mr-3" />
                  Chat with Maya
                </button>

                <button
                  className="w-full text-left p-3 rounded-2xl flex items-center text-gray-600 hover:bg-[#f8f6f0]"
                  onClick={() => {
                    setShowNotifications(true);
                    setIsMobileMenuOpen(false);
                  }}
                >
                  <Bell size={20} className="mr-3" />
                  Notifications
                  <span className="ml-2 bg-[#fdd6fd] text-[#2b3939] text-xs rounded-full w-5 h-5 flex items-center justify-center">
                    2
                  </span>
                </button>

                <button className="w-full text-left p-3 rounded-2xl flex items-center text-gray-600 hover:bg-[#f8f6f0]">
                  <Settings size={20} className="mr-3" />
                  Settings
                </button>
              </div>
            </div>

            <div className="absolute bottom-6 left-0 right-0 px-5">
              <Button
                variant="primary"
                icon={<MessageSquare size={16} />}
                fullWidth
                className="py-3"
                onClick={() => {
                  setChatOpen(true);
                  setIsMobileMenuOpen(false);
                }}
              >
                Ask Maya Assistant
              </Button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Main Content */}
      <main className="container mx-auto max-w-7xl px-4 py-6 pb-24 md:pb-6">
        {/* Welcome Section */}
        <div className="flex flex-col gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-[#2b3939]">
              Welcome, {username}! 👋
            </h1>
            <p className="text-gray-600 mt-1">
              Find local stores and discover products with ease.
            </p>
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

      {/* Chat Widget with Settings */}
      <ChatWidget />
      
      {/* Floating personalization button for Maya */}
      <div className="fixed bottom-24 right-4 z-30">
        <motion.button
          whileHover={{ scale: 1.1, rotate: 15 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => {
            const newPrefs = {...userPreferences};
            newPrefs.aiSuggestions = !newPrefs.aiSuggestions;
            setUserPreferences(newPrefs);
            
            // Show confirmation message
            setChatMessages(prev => [...prev, {
              id: Date.now(),
              type: "bot",
              text: newPrefs.aiSuggestions ? 
                "I've turned on proactive suggestions. I'll occasionally suggest things based on your preferences!" : 
                "I've turned off proactive suggestions. I'll only respond when you ask me something.",
              timestamp: new Date(),
              isProactive: true
            }]);
          }}
          className="bg-[#fdd6fd] p-2.5 rounded-full shadow-lg text-[#2b3939] flex items-center justify-center"
        >
          <Sparkles size={18} />
        </motion.button>
      </div>

      {/* Modals and Panels */}
      <UserProfileMenu />
      <NotificationsPanel />

      {showProductModal && (
        <ProductModal
          product={selectedProduct}
          onClose={() => setShowProductModal(false)}
        />
      )}

      {showStoreDetails && (
        <StoreDetailsModal onClose={() => setShowStoreDetails(false)} />
      )}

      {/* Enhanced Footer */}
      <footer className="mt-auto px-4 py-6 border-t border-gray-200 bg-white text-gray-600">
        <div className="container mx-auto max-w-7xl">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <div className="flex items-center mb-4 md:mb-0">
              <Store size={20} className="mr-2 text-[#2b3939]" />
              <span className="font-medium text-[#2b3939]">MayaBazzar</span>
            </div>
            <p className="text-sm text-center mb-4 md:mb-0">
              © 2025 Saif Mahammed | Nocturnix Technologies Private Limited
            </p>
            <div className="flex gap-4 flex-wrap justify-center">
              <a
                href="#"
                className="text-gray-600 hover:text-[#2b3939] transition-colors"
              >
                Privacy
              </a>
              <a
                href="#"
                className="text-gray-600 hover:text-[#2b3939] transition-colors"
              >
                Terms
              </a>
              <a
                href="#"
                className="text-gray-600 hover:text-[#2b3939] transition-colors"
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
