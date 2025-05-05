import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useUser, useClerk } from "@clerk/clerk-react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
  Polyline,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import {
  ResponsiveContainer,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from "recharts";

// Import shadcn/ui components
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

// Fix for Leaflet default icon issue
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
});

// Custom store icon
const storeIcon = new L.Icon({
  iconUrl: "https://cdn-icons-png.flaticon.com/512/3082/3082011.png",
  iconSize: [40, 40],
  iconAnchor: [20, 20],
  popupAnchor: [0, -20],
});

// Store with different statuses
const activeStoreIcon = new L.Icon({
  iconUrl: "https://cdn-icons-png.flaticon.com/512/3082/3082011.png",
  iconSize: [45, 45],
  iconAnchor: [22, 22],
  popupAnchor: [0, -20],
  className: "pulse-icon",
});

const warningStoreIcon = new L.Icon({
  iconUrl: "https://cdn-icons-png.flaticon.com/512/3082/3082011.png",
  iconSize: [45, 45],
  iconAnchor: [22, 22],
  popupAnchor: [0, -20],
  className: "warning-icon",
});

// Custom colored markers for different store-related locations
const createColoredIcon = (color) => {
  return new L.Icon({
    iconUrl: `https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-${color}.png`,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowUrl:
      "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
    shadowSize: [41, 41],
  });
};

// Different colored icons
const marketplaceIcon = createColoredIcon("violet");
const serviceStationIcon = createColoredIcon("orange");
const retailStationIcon = createColoredIcon("green");
const entrepreneurIcon = createColoredIcon("red");
const franchiseHubIcon = createColoredIcon("yellow");
const hubIcon = createColoredIcon("blue");
const supplierIcon = createColoredIcon("black");
const customerIcon = createColoredIcon("green");

// Store Animation Component
const StoreActivityAnimation = ({
  positions,
  orderId,
  status,
  activityLevel,
}) => {
  const map = useMap();
  const [currentPosition, setCurrentPosition] = useState(positions[0]);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (currentIndex < positions.length - 1) {
      const timer = setTimeout(() => {
        setCurrentIndex((prev) => prev + 1);
        setCurrentPosition(positions[currentIndex + 1]);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [currentIndex, positions]);

  const icon = activityLevel < 30 ? warningStoreIcon : activeStoreIcon;

  return (
    <Marker position={currentPosition} icon={icon}>
      <Popup>
        <div className="text-black">
          <p className="font-bold">Active Store</p>
          <p>Order #{orderId}</p>
          <p>Status: {status}</p>
          <p>Activity: {activityLevel}%</p>
          <div className="mt-2 w-full bg-gray-200 rounded-full h-2.5">
            <div
              className={`h-2.5 rounded-full ${
                activityLevel > 50
                  ? "bg-green-500"
                  : activityLevel > 20
                    ? "bg-yellow-500"
                    : "bg-red-500"
              }`}
              style={{ width: `${activityLevel}%` }}
            ></div>
          </div>
        </div>
      </Popup>
    </Marker>
  );
};

// Expanded initial orders with more variety
const initialOrders = [
  {
    id: 1,
    customer: "Saif",
    location: [13.6347, 79.4212],
    status: "Pending",
    distance: "1.2 km",
    price: 320,
    priority: "Medium",
    type: "Food",
    quantity: "3 items",
    createdAt: "2025-04-09T09:30:00",
    eta: "15 min",
    customerPhone: "+91 9876543210",
    address: "42 Lotus Lane, Tirupati",
    specialInstructions: "Leave at doorstep",
  },
  {
    id: 2,
    customer: "Ayaan",
    location: [13.6379, 79.4321],
    status: "Pending",
    distance: "2.5 km",
    price: 450,
    priority: "High",
    type: "Medicine",
    quantity: "2 items",
    createdAt: "2025-04-09T09:15:00",
    eta: "12 min",
    customerPhone: "+91 9876543211",
    address: "78 Hospital Road, Tirupati",
    specialInstructions: "Urgent delivery, hand to recipient only",
  },
  {
    id: 3,
    customer: "Kiran",
    location: [13.65, 79.48],
    status: "Pending",
    distance: "5.3 km",
    price: 680,
    priority: "Low",
    type: "Electronics",
    quantity: "1 item",
    createdAt: "2025-04-09T08:45:00",
    eta: "25 min",
    customerPhone: "+91 9876543212",
    address: "15 Tech Park, Tirupati",
    specialInstructions: "Handle with care, fragile items",
  },
  {
    id: 4,
    customer: "Priya",
    location: [13.6423, 79.415],
    status: "Pending",
    distance: "3.1 km",
    price: 520,
    priority: "Medium",
    type: "Groceries",
    quantity: "8 items",
    createdAt: "2025-04-09T10:05:00",
    eta: "18 min",
    customerPhone: "+91 9876543213",
    address: "56 Market Street, Tirupati",
    specialInstructions: "Call before delivery",
  },
  {
    id: 5,
    customer: "Rajan",
    location: [13.6489, 79.4198],
    status: "Pending",
    distance: "4.0 km",
    price: 750,
    priority: "High",
    type: "Documents",
    quantity: "1 item",
    createdAt: "2025-04-09T09:55:00",
    eta: "15 min",
    customerPhone: "+91 9876543214",
    address: "23 Business Center, Tirupati",
    specialInstructions: "Signature required",
  },
];

// Static store-related locations with expanded information
const storeLocations = [
  {
    id: 1,
    name: "Marketplace Operations HQ",
    location: [13.6455, 79.4112],
    type: "marketplace",
    icon: marketplaceIcon,
    description: "Main control center for marketplace operations",
    staff: 12,
    capabilities: ["Vendor Management", "Staff Training", "Support Center"],
    operatingHours: "24/7",
    contactPerson: "Rajiv Kumar",
    phone: "+91 9876543220",
    address: "120 Tech Park, Market Zone, Tirupati",
    establishedYear: 2023,
  },
  {
    id: 2,
    name: "StoreFix Service Center",
    location: [13.64, 79.43],
    type: "service",
    icon: serviceStationIcon,
    description: "Repair and maintenance facility for store equipment",
    staff: 8,
    capabilities: ["Repairs", "Maintenance", "Part Replacement", "Diagnostics"],
    operatingHours: "8AM - 8PM",
    contactPerson: "Meera Singh",
    phone: "+91 9876543221",
    address: "45 Industrial Area, Tirupati",
    establishedYear: 2023,
  },
  {
    id: 3,
    name: "RetailSupplies",
    location: [13.635, 79.41],
    type: "retail",
    icon: retailStationIcon,
    description: "Retail equipment and wholesale store",
    staff: 6,
    capabilities: ["Sales", "Rentals", "Accessories", "Consultations"],
    operatingHours: "10AM - 7PM",
    contactPerson: "Vikram Patel",
    phone: "+91 9876543222",
    address: "78 Market Street, Tirupati",
    establishedYear: 2022,
  },
  {
    id: 4,
    name: "RetailVision Innovations",
    location: [13.629, 79.435],
    type: "entrepreneur",
    icon: entrepreneurIcon,
    description: "Retail startup incubator and innovation hub",
    staff: 15,
    capabilities: ["Funding", "Mentoring", "Prototyping", "Testing"],
    operatingHours: "24/7",
    contactPerson: "Neha Sharma",
    phone: "+91 9876543223",
    address: "34 Innovation Park, Tirupati",
    establishedYear: 2023,
    startups: 5,
    fundingRaised: "₹8.5 Crore",
    successStories: ["LocalEats", "FreshGoods", "UrbanMarket"],
    specialization: "Food and Local Goods Marketplaces",
  },
  {
    id: 5,
    name: "Retail Research Lab",
    location: [13.632, 79.425],
    type: "research",
    icon: franchiseHubIcon,
    description: "Advanced retail technology research facility",
    staff: 10,
    capabilities: ["R&D", "Testing", "Prototyping", "Simulation"],
    operatingHours: "9AM - 9PM",
    contactPerson: "Dr. Suresh Rao",
    phone: "+91 9876543224",
    address: "12 University Road, Tirupati",
    establishedYear: 2022,
    currentProjects: 8,
    publications: 15,
    patents: 3,
  },
  {
    id: 6,
    name: "Central Market Hub",
    location: [13.6347, 79.4212],
    type: "hub",
    icon: hubIcon,
    description: "Primary marketplace operation center",
    staff: 20,
    capabilities: ["Logistics", "Storage", "Distribution", "Operations"],
    operatingHours: "24/7",
    contactPerson: "Anand Mehta",
    phone: "+91 9876543225",
    address: "1 Market Way, Tirupati",
    establishedYear: 2023,
  },
  {
    id: 7,
    name: "TechRetail Suppliers",
    location: [13.651, 79.415],
    type: "supplier",
    icon: supplierIcon,
    description: "Retail equipment and supply chain hub",
    staff: 30,
    capabilities: ["Manufacturing", "Assembly", "QA Testing", "Customization"],
    operatingHours: "8AM - 8PM",
    contactPerson: "Deepak Joshi",
    phone: "+91 9876543226",
    address: "56 Industrial Zone, Tirupati",
    establishedYear: 2022,
    productionCapacity: "200 units per month",
    models: "8 different retail equipment models",
    exportMarkets: ["India", "Southeast Asia", "Middle East"],
  },
  {
    id: 8,
    name: "Retail Academy",
    location: [13.638, 79.427],
    type: "entrepreneur",
    icon: entrepreneurIcon,
    description: "Training center for store owners and entrepreneurs",
    staff: 12,
    capabilities: ["Training", "Certification", "Workshops", "Consulting"],
    operatingHours: "9AM - 6PM",
    contactPerson: "Priya Desai",
    phone: "+91 9876543227",
    address: "67 Education Street, Tirupati",
    establishedYear: 2023,
    studentsEnrolled: 150,
    successStories: ["50+ Certified Store Managers", "25+ New Businesses"],
    specialization: "Store Management & Entrepreneurship",
  },
];

// Historical orders for completed orders section
const historicalOrders = [
  {
    id: 101,
    customer: "Ravi",
    location: [13.63, 79.42],
    status: "Completed",
    distance: "2.1 km",
    price: 350,
    priority: "Medium",
    type: "Food",
    quantity: "4 items",
    completedAt: "2025-04-08T15:30:00",
    customerRating: 5,
    feedback: "Excellent service, delivered on time!",
  },
  {
    id: 102,
    customer: "Anjali",
    location: [13.64, 79.43],
    status: "Completed",
    distance: "3.5 km",
    price: 480,
    priority: "Low",
    type: "Books",
    quantity: "2 items",
    completedAt: "2025-04-08T14:15:00",
    customerRating: 4,
    feedback: "Good service, but packaging could be better.",
  },
  {
    id: 103,
    customer: "Mohan",
    location: [13.62, 79.41],
    status: "Completed",
    distance: "1.8 km",
    price: 620,
    priority: "High",
    type: "Medicine",
    quantity: "3 items",
    completedAt: "2025-04-08T12:45:00",
    customerRating: 5,
    feedback: "Very quick delivery for urgent medicine. Lifesaver!",
  },
  {
    id: 104,
    customer: "Lakshmi",
    location: [13.65, 79.44],
    status: "Completed",
    distance: "4.2 km",
    price: 580,
    priority: "Medium",
    type: "Electronics",
    quantity: "1 item",
    completedAt: "2025-04-08T11:20:00",
    customerRating: 5,
    feedback: "Careful handling of my fragile items. Thank you!",
  },
  {
    id: 105,
    customer: "Rahul",
    location: [13.63, 79.44],
    status: "Completed",
    distance: "3.0 km",
    price: 420,
    priority: "Low",
    type: "Groceries",
    quantity: "5 items",
    completedAt: "2025-04-08T10:05:00",
    customerRating: 4,
    feedback: "Everything delivered as ordered. Slightly delayed.",
  },
];

// Store inventory data
const storeInventory = [
  {
    id: "PRD-001",
    name: "Fresh Apples",
    status: "In Stock",
    stockLevel: 85,
    lastRestocked: "2025-03-28",
    shelfLife: "14 days",
    category: "Produce",
    price: "120 units/kg",
    supplier: "Local Farms Co.",
    purchaseDate: "2024-07-15",
    image: "🍎",
  },
  {
    id: "PRD-002",
    name: "Organic Milk",
    status: "Low Stock",
    stockLevel: 32,
    lastRestocked: "2025-04-05",
    shelfLife: "7 days",
    category: "Dairy",
    price: "65 units/liter",
    supplier: "Green Dairy",
    purchaseDate: "2024-08-20",
    image: "🥛",
  },
  {
    id: "PRD-003",
    name: "Whole Wheat Bread",
    status: "Out of Stock",
    stockLevel: 0,
    lastRestocked: "2025-04-10",
    shelfLife: "5 days",
    category: "Bakery",
    price: "40 units/loaf",
    supplier: "City Bakers",
    purchaseDate: "2023-12-10",
    image: "🍞",
  },
  {
    id: "PRD-004",
    name: "Premium Coffee",
    status: "In Stock",
    stockLevel: 72,
    lastRestocked: "2025-03-15",
    shelfLife: "180 days",
    category: "Beverages",
    price: "250 units/pack",
    supplier: "Mountain Brew Co.",
    purchaseDate: "2024-11-03",
    image: "☕",
  },
  {
    id: "PRD-005",
    name: "Chocolate Bars",
    status: "In Stock",
    stockLevel: 91,
    lastRestocked: "2025-04-01",
    shelfLife: "120 days",
    category: "Confectionery",
    price: "85 units/bar",
    supplier: "Sweet Delights",
    purchaseDate: "2025-01-15",
    image: "🍫",
  },
  {
    id: "PRD-006",
    name: "Fresh Bananas",
    status: "In Stock",
    stockLevel: 65,
    lastRestocked: "2025-04-02",
    shelfLife: "7 days",
    category: "Produce",
    price: "60 units/dozen",
    supplier: "Local Farms Co.",
    purchaseDate: "2025-04-02",
    image: "🍌",
  },
  {
    id: "PRD-007",
    name: "Free Range Eggs",
    status: "In Stock",
    stockLevel: 80,
    lastRestocked: "2025-04-01",
    shelfLife: "21 days",
    category: "Dairy",
    price: "90 units/dozen",
    supplier: "Happy Hens Farm",
    purchaseDate: "2025-04-01",
    image: "🥚",
  },
  {
    id: "PRD-008",
    name: "Jasmine Rice",
    status: "In Stock",
    stockLevel: 95,
    lastRestocked: "2025-03-10",
    shelfLife: "365 days",
    category: "Grains",
    price: "110 units/kg",
    supplier: "Golden Grain Co.",
    purchaseDate: "2025-03-10",
    image: "🍚",
  },
  {
    id: "PRD-009",
    name: "Extra Virgin Olive Oil",
    status: "Low Stock",
    stockLevel: 20,
    lastRestocked: "2025-02-15",
    shelfLife: "180 days",
    category: "Oils",
    price: "350 units/bottle",
    supplier: "Mediterranean Imports",
    purchaseDate: "2025-02-15",
    image: "🫒",
  },
  {
    id: "PRD-010",
    name: "Honey",
    status: "In Stock",
    stockLevel: 60,
    lastRestocked: "2025-03-20",
    shelfLife: "720 days",
    category: "Sweeteners",
    price: "220 units/jar",
    supplier: "Wild Bee Apiaries",
    purchaseDate: "2025-03-20",
    image: "🍯",
  },
];

// Monthly data for trend analysis
const monthlyData = [
  { month: "Jan", activity: 420, orders: 180, avgDeliveryTime: 16 },
  { month: "Feb", activity: 380, orders: 165, avgDeliveryTime: 15 },
  { month: "Mar", activity: 450, orders: 200, avgDeliveryTime: 14 },
  { month: "Apr", activity: 500, orders: 220, avgDeliveryTime: 13 },
];

// Weekly activity data for charts
const weeklyActivityData = [
  { day: "Mon", activity: 32 },
  { day: "Tue", activity: 45 },
  { day: "Wed", activity: 28 },
  { day: "Thu", activity: 51 },
  { day: "Fri", activity: 42 },
  { day: "Sat", activity: 48 },
  { day: "Sun", activity: 55 },
];

// Daily activity data
const dailyActivityData = [
  { time: "6AM", activity: 12 },
  { time: "8AM", activity: 18 },
  { time: "10AM", activity: 24 },
  { time: "12PM", activity: 35 },
  { time: "2PM", activity: 29 },
  { time: "4PM", activity: 32 },
  { time: "6PM", activity: 41 },
  { time: "8PM", activity: 38 },
  { time: "10PM", activity: 27 },
];

// Order type distribution
const orderTypeData = [
  { name: "Food", value: 35 },
  { name: "Medicine", value: 20 },
  { name: "Electronics", value: 15 },
  { name: "Documents", value: 10 },
  { name: "Groceries", value: 12 },
  { name: "Others", value: 8 },
];

// Customer data for analytics
const customerData = [
  { month: "Jan", new: 125, returning: 280 },
  { month: "Feb", new: 115, returning: 290 },
  { month: "Mar", new: 135, returning: 310 },
  { month: "Apr", new: 155, returning: 340 },
];

// Order status distribution
const orderStatusData = [
  { name: "Delivered", value: 65 },
  { name: "In Transit", value: 15 },
  { name: "Processing", value: 12 },
  { name: "Cancelled", value: 8 },
];

// Weekly sales data for charts
const weeklySalesData = [
  { day: "Mon", sales: 1200 },
  { day: "Tue", sales: 1800 },
  { day: "Wed", sales: 1400 },
  { day: "Thu", sales: 2100 },
  { day: "Fri", sales: 1900 },
  { day: "Sat", sales: 2400 },
  { day: "Sun", sales: 2200 },
];

// Daily sales data by hour
const dailySalesData = [
  { time: "6AM", sales: 450 },
  { time: "8AM", sales: 650 },
  { time: "10AM", sales: 850 },
  { time: "12PM", sales: 1250 },
  { time: "2PM", sales: 950 },
  { time: "4PM", sales: 1100 },
  { time: "6PM", sales: 1450 },
  { time: "8PM", sales: 1300 },
  { time: "10PM", sales: 900 },
];

// COLORS for pie charts
const COLORS = [
  "#f97316", // orange-500
  "#16a34a", // green-600
  "#facc15", // amber-400
  "#f43f5e", // rose-500
  "#8884d8",
  "#82ca9d",
];

// Weather forecast data
const weatherForecast = [
  {
    day: "Today",
    temp: 32,
    condition: "Sunny",
    windSpeed: 8,
    humidity: 65,
    icon: "☀️",
    businessImpact: 92,
  },
  {
    day: "Tomorrow",
    temp: 30,
    condition: "Partly Cloudy",
    windSpeed: 10,
    humidity: 70,
    icon: "⛅",
    businessImpact: 85,
  },
  {
    day: "Wed",
    temp: 28,
    condition: "Cloudy",
    windSpeed: 12,
    humidity: 75,
    icon: "☁️",
    businessImpact: 80,
  },
  {
    day: "Thu",
    temp: 33,
    condition: "Sunny",
    windSpeed: 7,
    humidity: 60,
    icon: "☀️",
    businessImpact: 95,
  },
  {
    day: "Fri",
    temp: 31,
    condition: "Partly Cloudy",
    windSpeed: 9,
    humidity: 65,
    icon: "⛅",
    businessImpact: 88,
  },
];

// Store Owner Dashboard Component
const StoreOwnerDashboard = () => {
  const { user } = useUser();
  const { signOut } = useClerk();
  const navigate = useNavigate();

  // NOTE: The Clerk development keys warning can be resolved by using production keys in a real deployment.
  // For local development, this warning can be safely ignored.

  // Core state
  const [orders, setOrders] = useState(initialOrders);
  const [activityPoints, setActivityPoints] = useState(320);
  const [completedOrders, setCompletedOrders] = useState(
    historicalOrders.length
  );
  const [activeOrders, setActiveOrders] = useState(0);
  const [centerPosition, setCenterPosition] = useState([13.6347, 79.4212]);
  const [notification, setNotification] = useState(null);
  const [inventory, setInventory] = useState(storeInventory);
  const [availableProducts, setAvailableProducts] = useState(
    storeInventory.filter((product) => product.status !== "Out of Stock").length
  );

  // UI state
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [ordersTab, setOrdersTab] = useState("pending");
  const [notificationCount, setNotificationCount] = useState(3);
  const [showNotificationPanel, setShowNotificationPanel] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Modal states
  const [showOrderDetails, setShowOrderDetails] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showLocationDetails, setShowLocationDetails] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [showEditProductModal, setShowEditProductModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [passwordError, setPasswordError] = useState("");

  // Filter states
  const [showFilters, setShowFilters] = useState(false);
  const [weatherData, setWeatherData] = useState(weatherForecast[0]);
  const [filters, setFilters] = useState({
    priority: "",
    type: "",
    minPrice: "",
    maxPrice: "",
    maxDistance: "",
    sortBy: "createdAt",
  });

  // Location filters
  const [locationFilters, setLocationFilters] = useState({
    type: "",
    search: "",
    sortBy: "name",
  });

  // Store status
  const [storeStatus, setStoreStatus] = useState({
    inventory: 85,
    maintenance: "Good",
    lastChecked: "Today",
  });

  // Completed orders state with historical data
  const [completedOrdersList, setCompletedOrdersList] =
    useState(historicalOrders);

  // System notifications
  const [systemNotifications, setSystemNotifications] = useState([
    {
      id: 1,
      title: "Store Maintenance Required",
      message: "POS system needs software update",
      time: "1 hour ago",
      priority: "high",
      read: false,
      type: "maintenance",
    },
    {
      id: 2,
      title: "Weather Alert",
      message: "High foot traffic expected tomorrow",
      time: "2 hours ago",
      priority: "medium",
      read: false,
      type: "weather",
    },
    {
      id: 3,
      title: "System Update Available",
      message: "Dashboard v2.1 ready to install",
      time: "5 hours ago",
      priority: "low",
      read: false,
      type: "system",
    },
  ]);

  // New product form state
  const [newProduct, setNewProduct] = useState({
    name: "",
    category: "",
    price: "",
    stockLevel: 80,
    supplier: "",
    status: "In Stock",
    shelfLife: "",
    description: "",
    barcode: "",
    weightUnit: "g",
    weight: "",
    storageInstructions: "",
    featured: false,
  });

  // Additional Analytics state
  const [analyticsTimeframe, setAnalyticsTimeframe] = useState("week");
  const [maintenanceStatus, setMaintenanceStatus] = useState([
    {
      id: 1,
      device: "POS Terminal",
      status: "Good",
      lastMaintenance: "2025-03-15",
      nextMaintenance: "2025-06-15",
    },
    {
      id: 2,
      device: "Barcode Scanner",
      status: "Needs Attention",
      lastMaintenance: "2025-01-10",
      nextMaintenance: "2025-04-10",
    },
    {
      id: 3,
      device: "Receipt Printer",
      status: "Good",
      lastMaintenance: "2025-02-20",
      nextMaintenance: "2025-05-20",
    },
    {
      id: 4,
      device: "Security Camera",
      status: "Good",
      lastMaintenance: "2025-03-05",
      nextMaintenance: "2025-06-05",
    },
    {
      id: 5,
      device: "Refrigeration Unit",
      status: "Critical",
      lastMaintenance: "2024-11-30",
      nextMaintenance: "2025-02-28",
    },
  ]);

  // Settings state
  const [storeSettings, setStoreSettings] = useState({
    name: "MayaBazzar Store",
    address: "123 Market Street, Tirupati, Andhra Pradesh",
    phone: "+91 9876543200",
    email: "store@mayabazzar.com",
    operatingHours: "9:00 AM - 9:00 PM",
    deliveryRadius: 10,
    notifications: true,
    autoAccept: false,
  });

  // Store display name (synced with store settings)
  const [storeName, setStoreName] = useState(storeSettings.name);

  useEffect(() => {
    // Check if device is mobile
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
      if (window.innerWidth < 768) {
        setIsSidebarOpen(false);
      }
    };

    // Initial check
    handleResize();
    window.addEventListener("resize", handleResize);

    // Check user role
    const userRole = localStorage.getItem("userRole");
    if (userRole === "user") {
      navigate("/user-dashboard");
    }

    // Count active orders
    const activeCount = orders.filter(
      (order) => order.status === "Accepted"
    ).length;
    setActiveOrders(activeCount);

    // Set up order simulation
    const interval = setInterval(() => {
      setOrders((prevOrders) =>
        prevOrders.map((order) => {
          if (order.status === "Accepted") {
            // Simulate delivery progress
            const newLat = order.location[0] + (Math.random() * 0.001 - 0.0005);
            const newLng = order.location[1] + (Math.random() * 0.001 - 0.0005);
            return { ...order, location: [newLat, newLng] };
          }
          return order;
        })
      );

      // Update inventory levels randomly for simulation
      setInventory((prev) =>
        prev.map((product) => {
          if (product.status === "In Stock") {
            const newLevel = Math.max(
              product.stockLevel - Math.random() * 0.5,
              0
            );
            return {
              ...product,
              stockLevel: newLevel,
              status: newLevel < 15 ? "Low Stock" : "In Stock",
            };
          }
          if (product.status === "Low Stock" && Math.random() > 0.7) {
            const newLevel = Math.min(
              product.stockLevel + Math.random() * 25,
              100
            );
            return {
              ...product,
              stockLevel: newLevel,
              status: "In Stock",
            };
          }
          return product;
        })
      );

      // Update available products count
      setAvailableProducts(
        inventory.filter((product) => product.status !== "Out of Stock").length
      );
    }, 2000);

    return () => clearInterval(interval);
  }, [orders, navigate, inventory]);

  // Filtered store locations based on location filters
  const filteredLocations = useMemo(() => {
    return storeLocations
      .filter((location) => {
        if (locationFilters.type && location.type !== locationFilters.type)
          return false;
        if (locationFilters.search) {
          const searchTerm = locationFilters.search.toLowerCase();
          return (
            location.name.toLowerCase().includes(searchTerm) ||
            location.description.toLowerCase().includes(searchTerm) ||
            location.type.toLowerCase().includes(searchTerm)
          );
        }
        return true;
      })
      .sort((a, b) => {
        switch (locationFilters.sortBy) {
          case "name":
            return a.name.localeCompare(b.name);
          case "type":
            return a.type.localeCompare(b.type);
          case "staff":
            return b.staff - a.staff;
          default:
            return 0;
        }
      });
  }, [locationFilters]);

  // Get available entrepreneurs
  const entrepreneurs = useMemo(() => {
    return storeLocations.filter(
      (location) => location.type === "entrepreneur"
    );
  }, []);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders
      .filter((order) => {
        if (ordersTab === "pending" && order.status !== "Pending") return false;
        if (ordersTab === "active" && order.status !== "Accepted") return false;

        // Apply filters
        if (filters.priority && order.priority !== filters.priority)
          return false;
        if (filters.type && order.type !== filters.type) return false;
        if (filters.minPrice && order.price < Number(filters.minPrice))
          return false;
        if (filters.maxPrice && order.price > Number(filters.maxPrice))
          return false;
        if (
          filters.maxDistance &&
          parseFloat(order.distance) > Number(filters.maxDistance)
        )
          return false;

        return true;
      })
      .sort((a, b) => {
        // Apply sorting
        switch (filters.sortBy) {
          case "price-asc":
            return a.price - b.price;
          case "price-desc":
            return b.price - a.price;
          case "distance-asc":
            return parseFloat(a.distance) - parseFloat(b.distance);
          case "distance-desc":
            return parseFloat(b.distance) - parseFloat(a.distance);
          case "priority":
            const priorityOrder = { High: 1, Medium: 2, Low: 3 };
            return priorityOrder[a.priority] - priorityOrder[b.priority];
          default:
            return new Date(b.createdAt) - new Date(a.createdAt); // Default sort by creation date (newest first)
        }
      });
  }, [orders, ordersTab, filters]);

  // Notification display
  const showNotificationMsg = (message, type = "info") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 5000);
  };

  // Mark all notifications as read
  const markAllNotificationsAsRead = () => {
    setSystemNotifications((prev) =>
      prev.map((note) => ({ ...note, read: true }))
    );
    setNotificationCount(0);
  };

  // Handle order actions
  const handleAccept = (orderId) => {
    // Check if enough products are available
    if (availableProducts <= 0) {
      showNotificationMsg(
        "No products available! Please restock your inventory.",
        "error"
      );
      return;
    }

    setOrders((prevOrders) =>
      prevOrders.map((order) =>
        order.id === orderId ? { ...order, status: "Accepted" } : order
      )
    );

    // Update inventory status - assign products to this order
    const availableProductIndex = inventory.findIndex(
      (product) =>
        product.status === "In Stock" || product.status === "Low Stock"
    );

    if (availableProductIndex !== -1) {
      setInventory((prev) =>
        prev.map((product, idx) =>
          idx === availableProductIndex
            ? {
                ...product,
                stockLevel: Math.max(0, product.stockLevel - 5),
                status: product.stockLevel - 5 <= 15 ? "Low Stock" : "In Stock",
              }
            : product
        )
      );

      if (inventory[availableProductIndex].stockLevel - 5 <= 0) {
        setAvailableProducts((prev) => prev - 1);
      }
    }

    setActiveOrders((prev) => prev + 1);
    showNotificationMsg(
      `Order #${orderId} accepted! Preparing for delivery.`,
      "success"
    );
  };

  const handleReject = (orderId) => {
    setOrders((prevOrders) =>
      prevOrders.filter((order) => order.id !== orderId)
    );
    showNotificationMsg(`Order #${orderId} rejected.`, "info");
  };

  const handleComplete = (orderId) => {
    const completedOrder = orders.find((order) => order.id === orderId);
    const pointsEarned = Math.floor(completedOrder.price / 100); // Convert price to activity points

    // Add order to completed list with timestamp and random rating
    const completedOrderWithTimestamp = {
      ...completedOrder,
      status: "Completed",
      completedAt: new Date().toISOString(),
      customerRating: Math.floor(Math.random() * 2) + 4, // 4-5 rating
      feedback: "Order completed successfully!",
    };

    setCompletedOrdersList((prev) => [...prev, completedOrderWithTimestamp]);

    // Remove from active orders
    setOrders((prevOrders) =>
      prevOrders.filter((order) => order.id !== orderId)
    );

    setActivityPoints((prevPoints) => prevPoints + pointsEarned);
    setCompletedOrders((prev) => prev + 1);
    setActiveOrders((prev) => prev - 1);
    showNotificationMsg(
      `Order #${orderId} completed! Earned ${pointsEarned} activity points`,
      "success"
    );
  };

  // View order details
  const handleViewOrderDetails = (order) => {
    setSelectedOrder(order);
    setShowOrderDetails(true);
  };

  // View location details
  const handleViewLocationDetails = (location) => {
    setSelectedLocation(location);
    setShowLocationDetails(true);
  };

  // Reset filters
  const handleResetFilters = () => {
    setFilters({
      priority: "",
      type: "",
      minPrice: "",
      maxPrice: "",
      maxDistance: "",
      sortBy: "createdAt",
    });
  };

  const handleResetLocationFilters = () => {
    setLocationFilters({
      type: "",
      search: "",
      sortBy: "name",
    });
  };

  // Filter changes
  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleLocationFilterChange = (e) => {
    const { name, value } = e.target;
    setLocationFilters((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Handle add product form
  const handleProductFormChange = (e) => {
    const { name, value } = e.target;
    setNewProduct((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Handle edit product form
  const handleEditProductChange = (e) => {
    const { name, value } = e.target;
    setSelectedProduct((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleAddProduct = () => {
    // Enhanced validation
    if (!newProduct.name || !newProduct.category || !newProduct.price) {
      showNotificationMsg("Please fill out all required fields.", "error");
      return;
    }

    // Generate a unique ID with timestamp for better uniqueness
    const timestamp = new Date().getTime().toString().slice(-6);
    const newId = `PRD-${timestamp}`;

    // Generate appropriate emoji based on category
    let productEmoji = "📦";
    switch (newProduct.category) {
      case "Produce":
        productEmoji = "🥗";
        break;
      case "Dairy":
        productEmoji = "🥛";
        break;
      case "Bakery":
        productEmoji = "🍞";
        break;
      case "Beverages":
        productEmoji = "🧃";
        break;
      case "Confectionery":
        productEmoji = "🍫";
        break;
      case "Grains":
        productEmoji = "🌾";
        break;
      case "Oils":
        productEmoji = "🫒";
        break;
      case "Sweeteners":
        productEmoji = "🍯";
        break;
      default:
        productEmoji = "📦";
    }

    const productToAdd = {
      id: newId,
      name: newProduct.name,
      category: newProduct.category,
      price: `${newProduct.price} units`,
      stockLevel: parseInt(newProduct.stockLevel) || 0,
      supplier: newProduct.supplier,
      status:
        parseInt(newProduct.stockLevel) > 0
          ? parseInt(newProduct.stockLevel) <= 15
            ? "Low Stock"
            : "In Stock"
          : "Out of Stock",
      lastRestocked: new Date().toISOString().split("T")[0],
      shelfLife: newProduct.shelfLife || "30 days",
      purchaseDate: new Date().toISOString().split("T")[0],
      image: productEmoji,
      description:
        newProduct.description || `${newProduct.name} - ${newProduct.category}`,
      barcode:
        newProduct.barcode || `BRC${Math.floor(Math.random() * 10000000)}`,
      weight: newProduct.weight
        ? `${newProduct.weight}${newProduct.weightUnit}`
        : "",
      storageInstructions:
        newProduct.storageInstructions || "Store in a cool, dry place",
      featured: newProduct.featured,
    };

    setInventory((prev) => [...prev, productToAdd]);
    setAvailableProducts((prev) =>
      productToAdd.status !== "Out of Stock" ? prev + 1 : prev
    );

    // Reset form
    setNewProduct({
      name: "",
      category: "",
      price: "",
      stockLevel: 0,
      supplier: "",
      status: "In Stock",
      shelfLife: "",
    });

    setShowAddProductModal(false);
    showNotificationMsg(
      `Product ${productToAdd.name} added successfully!`,
      "success"
    );
  };

  const handleSaveEditedProduct = () => {
    if (!selectedProduct) return;

    // Make sure the status is updated based on stock level
    const updatedStatus = selectedProduct.stockLevel > 0
      ? selectedProduct.stockLevel <= 15
        ? "Low Stock"
        : "In Stock"
      : "Out of Stock";

    // Update the product in the inventory
    setInventory((prev) =>
      prev.map((product) =>
        product.id === selectedProduct.id
          ? {
              ...selectedProduct,
              status: updatedStatus,
              lastRestocked: new Date().toISOString().split("T")[0], // Update restock date
            }
          : product
      )
    );

    // Update available products count if status changed
    const prevProduct = inventory.find(p => p.id === selectedProduct.id);
    if (prevProduct && prevProduct.status !== updatedStatus) {
      if (updatedStatus !== "Out of Stock" && prevProduct.status === "Out of Stock") {
        setAvailableProducts(prev => prev + 1);
      } else if (updatedStatus === "Out of Stock" && prevProduct.status !== "Out of Stock") {
        setAvailableProducts(prev => prev - 1);
      }
    }

    // Close the modal and show notification
    setShowEditProductModal(false);
    showNotificationMsg(
      `Product ${selectedProduct.name} updated successfully!`,
      "success"
    );
  };

  // Generate paths for active orders
  const generateDeliveryPaths = () => {
    const paths = [];
    const storeLocation = [13.6347, 79.4212]; // Your store location

    orders
      .filter((order) => order.status === "Accepted")
      .forEach((order) => {
        paths.push({
          id: order.id,
          path: [storeLocation, order.location],
          color:
            order.priority === "High"
              ? "#f43f5e" // rose-500
              : order.priority === "Medium"
                ? "#f97316" // orange-500
                : "#16a34a", // green-600
          weight:
            order.priority === "High" ? 4 : order.priority === "Medium" ? 3 : 2,
          dashArray: order.priority === "High" ? "" : "5,10",
        });
      });

    return paths;
  };

  // Handle settings change
  const handleSettingsChange = (e) => {
    const { name, value, type, checked } = e.target;
    const newValue = type === "checkbox" ? checked : value;

    setStoreSettings((prev) => ({
      ...prev,
      [name]: newValue,
    }));

    // Update store name in real-time if that's what changed
    if (name === "name") {
      setStoreName(newValue);
    }
  };

  // Handle password form changes
  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setPasswordForm((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Clear any previous errors when user types
    if (passwordError) {
      setPasswordError("");
    }
  };

  // Handle password update
  const handlePasswordSubmit = () => {
    // Simple validation
    if (
      !passwordForm.currentPassword ||
      !passwordForm.newPassword ||
      !passwordForm.confirmPassword
    ) {
      setPasswordError("All password fields are required");
      return;
    }

    if (passwordForm.newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters");
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError("New passwords do not match");
      return;
    }

    // Simulate password change success
    showNotificationMsg("Password updated successfully!", "success");
    setShowPasswordModal(false);
  };

  // Light theme only - no dark mode toggle

  // Theme colors (light theme only with specific color palette)
  const theme = {
    primary: "bg-[#2b3939] hover:bg-[#1e2a2a]",
    secondary: "bg-[#fdd6fd] hover:bg-[#f9c0f9]",
    accent: "bg-[#bce5ff] hover:bg-[#a0d8ff]",
    warning: "bg-[#fdd6fd] hover:bg-[#f9c0f9]",
    background: "bg-[#f8f6f0]",
    text: "text-[#060808]",
    muted: "text-[#2b3939]/70",
    card: "bg-white",
    border: "border-[#2b3939]/20",
    input: "bg-white border-[#2b3939]/20",
    primaryText: "text-[#2b3939]",
    secondaryText: "text-[#fdd6fd]",
    accentText: "text-[#bce5ff]",
    warningText: "text-[#fdd6fd]",
  };

  // Notification badge colors
  const getNotificationBadgeColor = (priority) => {
    switch (priority) {
      case "high":
        return "bg-rose-100 text-rose-800";
      case "medium":
        return "bg-[#fdd6fd] text-[#060808]";
      default:
        return "bg-[#f8f6f0] text-[#2b3939]";
    }
  };

  // Priority badge colors
  const getPriorityBadgeColor = (priority) => {
    switch (priority) {
      case "High":
        return "bg-rose-100 text-rose-800";
      case "Medium":
        return "bg-[#fdd6fd] text-[#060808]";
      default:
        return "bg-[#bce5ff] text-[#060808]";
    }
  };

  // Status badge colors
  const getStatusBadgeColor = (status) => {
    switch (status) {
      case "Pending":
        return "bg-[#fdd6fd] text-[#060808]";
      case "Accepted":
        return "bg-[#bce5ff] text-[#060808]";
      case "Completed":
        return "bg-[#2b3939] text-white";
      default:
        return "bg-[#f8f6f0] text-[#2b3939]";
    }
  };

  // Stock status colors
  const getStockStatusColor = (status) => {
    switch (status) {
      case "In Stock":
        return "bg-[#2b3939] text-white";
      case "Low Stock":
        return "bg-[#fdd6fd] text-[#060808]";
      case "Out of Stock":
        return "bg-rose-100 text-rose-800";
      default:
        return "bg-[#f8f6f0] text-[#2b3939]";
    }
  };

  // Maintenance status colors
  const getMaintenanceStatusColor = (status) => {
    switch (status) {
      case "Good":
        return "bg-[#2b3939] text-white";
      case "Needs Attention":
        return "bg-[#fdd6fd] text-[#060808]";
      case "Critical":
        return "bg-rose-100 text-rose-800";
      default:
        return "bg-[#f8f6f0] text-[#2b3939]";
    }
  };

  // Sidebar content based on active tab
  const renderSidebarContent = () => {
    return (
      <>
        <div className="p-2 sm:p-4 space-y-1">
          <Button
            variant={activeTab === "dashboard" ? "default" : "ghost"}
            className="w-full justify-start text-sm sm:text-base py-2 sm:py-3 h-auto"
            onClick={() => setActiveTab("dashboard")}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6 mr-2 sm:mr-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
              />
            </svg>
            Dashboard
          </Button>

          <Button
            variant={activeTab === "inventory" ? "default" : "ghost"}
            className="w-full justify-start text-sm sm:text-base py-2 sm:py-3 h-auto"
            onClick={() => setActiveTab("inventory")}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6 mr-2 sm:mr-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
              />
            </svg>
            Inventory
          </Button>

          <Button
            variant={activeTab === "settings" ? "default" : "ghost"}
            className="w-full justify-start text-sm sm:text-base py-2 sm:py-3 h-auto"
            onClick={() => setActiveTab("settings")}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6 mr-2 sm:mr-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
            Settings
          </Button>

          <Separator className="my-3 sm:my-4" />

          <Button
            variant="destructive"
            className="w-full justify-start text-sm sm:text-base py-2 sm:py-3 h-auto bg-[#fdd6fd] text-[#060808] hover:bg-[#f9c0f9]"
            onClick={async () => {
              try {
                await signOut();
                navigate("/login");
              } catch (err) {
                console.error(err);
              }
            }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 sm:h-6 sm:w-6 mr-2 sm:mr-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
            Logout
          </Button>
        </div>
      </>
    );
  };

  // Dashboard content
  const renderDashboardContent = () => {
    return (
      <div className="space-y-6">
        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="md:col-span-1">
            <CardHeader className="pb-2">
              <CardDescription className="text-lg text-[#2b3939]/70">
                Completed Orders
              </CardDescription>
              <CardTitle className="text-5xl font-bold">
                {completedOrders}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-base flex justify-between items-center">
                <span className={`${theme.muted} font-medium`}>
                  Order Completion Rate
                </span>
                <Badge
                  variant="outline"
                  className="text-[#2b3939] py-1.5 px-3 text-base"
                >
                  95%
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card className="md:col-span-1">
            <CardHeader className="pb-2">
              <CardDescription className="text-lg text-[#2b3939]/70">
                Active Orders
              </CardDescription>
              <CardTitle className="text-5xl font-bold">
                {activeOrders}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-base flex justify-between items-center">
                <span className={`${theme.muted} font-medium`}>
                  Store Status
                </span>
                <Badge
                  variant="outline"
                  className={`py-1.5 px-3 text-base ${
                    activeOrders > 0
                      ? "text-[#fdd6fd] bg-[#fdd6fd]/10"
                      : "text-[#bce5ff] bg-[#bce5ff]/10"
                  }`}
                >
                  {activeOrders > 0 ? "Busy" : "Ready"}
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card className="md:col-span-1">
            <CardHeader className="pb-2">
              <CardDescription className="text-lg text-[#2b3939]/70">
                Available Products
              </CardDescription>
              <CardTitle className="text-5xl font-bold">
                {availableProducts}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col gap-2">
                <Progress
                  value={(availableProducts / inventory.length) * 100}
                  className="h-4"
                  indicatorclassname={
                    availableProducts > 8
                      ? "bg-[#2b3939]"
                      : availableProducts > 4
                        ? "bg-[#fdd6fd]"
                        : "bg-rose-500"
                  }
                />
                <div className="text-base flex justify-between">
                  <span className={`${theme.muted} font-medium`}>
                    Inventory Status
                  </span>
                  <span className="font-semibold">
                    {Math.round((availableProducts / inventory.length) * 100)}%
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Orders Management */}
          <div className="lg:col-span-1 space-y-6">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex justify-between items-center">
                  <CardTitle>Orders</CardTitle>
                  <Tabs
                    defaultValue="pending"
                    value={ordersTab}
                    onValueChange={setOrdersTab}
                    className="w-full"
                  >
                    <TabsList className="grid w-full grid-cols-3">
                      <TabsTrigger
                        value="pending"
                        className="text-lg py-3 font-medium"
                      >
                        Pending
                      </TabsTrigger>
                      <TabsTrigger
                        value="active"
                        className="text-lg py-3 font-medium"
                      >
                        Active
                      </TabsTrigger>
                      <TabsTrigger
                        value="completed"
                        className="text-lg py-3 font-medium"
                      >
                        History
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
              </CardHeader>
              <CardContent className="px-0">
                <Tabs value={ordersTab} className="w-full">
                  <TabsContent value="pending" className="mt-0">
                    <div className="flex justify-between items-center px-6 py-4">
                      <h3 className="text-xl font-semibold text-[#2b3939]">
                        Pending Orders
                      </h3>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-base px-4 py-2"
                        onClick={() => setShowFilters(!showFilters)}
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          className="h-5 w-5 mr-2"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                          />
                        </svg>
                        {showFilters ? "Hide Filters" : "Filters"}
                      </Button>
                    </div>

                    {/* Filters Section */}
                    {showFilters && (
                      <div className={`p-6 border-t ${theme.border}`}>
                        <div className="grid grid-cols-2 gap-4 mb-4">
                          <div className="space-y-2">
                            <Label htmlFor="priority">Priority</Label>
                            <Select
                              value={filters.priority}
                              onValueChange={(value) =>
                                setFilters((prev) => ({
                                  ...prev,
                                  priority: value,
                                }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Any Priority" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="">Any Priority</SelectItem>
                                <SelectItem value="High">High</SelectItem>
                                <SelectItem value="Medium">Medium</SelectItem>
                                <SelectItem value="Low">Low</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="type">Order Type</Label>
                            <Select
                              value={filters.type}
                              onValueChange={(value) =>
                                setFilters((prev) => ({ ...prev, type: value }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Any Type" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="">Any Type</SelectItem>
                                <SelectItem value="Food">Food</SelectItem>
                                <SelectItem value="Medicine">
                                  Medicine
                                </SelectItem>
                                <SelectItem value="Electronics">
                                  Electronics
                                </SelectItem>
                                <SelectItem value="Documents">
                                  Documents
                                </SelectItem>
                                <SelectItem value="Groceries">
                                  Groceries
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="minPrice">Min Price (₹)</Label>
                            <Input
                              id="minPrice"
                              type="number"
                              value={filters.minPrice}
                              onChange={handleFilterChange}
                              name="minPrice"
                              placeholder="Min"
                            />
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="maxPrice">Max Price (₹)</Label>
                            <Input
                              id="maxPrice"
                              type="number"
                              value={filters.maxPrice}
                              onChange={handleFilterChange}
                              name="maxPrice"
                              placeholder="Max"
                            />
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="maxDistance">
                              Max Distance (km)
                            </Label>
                            <Input
                              id="maxDistance"
                              type="number"
                              value={filters.maxDistance}
                              onChange={handleFilterChange}
                              name="maxDistance"
                              placeholder="Max Distance"
                            />
                          </div>

                          <div className="space-y-2">
                            <Label htmlFor="sortBy">Sort By</Label>
                            <Select
                              value={filters.sortBy}
                              onValueChange={(value) =>
                                setFilters((prev) => ({
                                  ...prev,
                                  sortBy: value,
                                }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Sort By" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="createdAt">
                                  Newest First
                                </SelectItem>
                                <SelectItem value="price-asc">
                                  Price (Low to High)
                                </SelectItem>
                                <SelectItem value="price-desc">
                                  Price (High to Low)
                                </SelectItem>
                                <SelectItem value="distance-asc">
                                  Distance (Near to Far)
                                </SelectItem>
                                <SelectItem value="distance-desc">
                                  Distance (Far to Near)
                                </SelectItem>
                                <SelectItem value="priority">
                                  Priority (High to Low)
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleResetFilters}
                          >
                            Reset Filters
                          </Button>
                        </div>
                      </div>
                    )}

                    <ScrollArea className="h-[400px]">
                      {filteredOrders.length > 0 ? (
                        <div className="px-6 py-2 space-y-2">
                          {filteredOrders.map((order) => (
                            <Card key={order.id} className="p-5">
                              <div className="flex justify-between">
                                <div>
                                  <div className="flex items-center gap-2 mb-2">
                                    <h4 className="font-semibold text-lg">
                                      Order #{order.id}
                                    </h4>
                                    <Badge
                                      variant="secondary"
                                      className={`${getPriorityBadgeColor(
                                        order.priority
                                      )} text-base py-1 px-3`}
                                    >
                                      {order.priority}
                                    </Badge>
                                  </div>
                                  <div className="space-y-2 text-base">
                                    <p>
                                      Customer:{" "}
                                      <span className="font-medium">
                                        {order.customer}
                                      </span>
                                    </p>
                                    <p>
                                      Type:{" "}
                                      <span className="font-medium">
                                        {order.type}
                                      </span>{" "}
                                      ({order.quantity})
                                    </p>
                                    <p>
                                      Distance:{" "}
                                      <span className="font-medium">
                                        {order.distance}
                                      </span>
                                    </p>
                                    <p>
                                      Price:{" "}
                                      <span className="font-semibold text-blue-600">
                                        {order.price} units
                                      </span>
                                    </p>
                                    <p>
                                      ETA:{" "}
                                      <span className="font-medium">
                                        {order.eta}
                                      </span>
                                    </p>
                                  </div>
                                </div>
                              </div>
                              <div className="flex space-x-3 mt-4">
                                <Button
                                  size="sm"
                                  className={`${theme.secondary} text-base py-2 px-4`}
                                  disabled={availableProducts <= 0}
                                  onClick={() => handleAccept(order.id)}
                                >
                                  Accept
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className={`${theme.accentText} text-base py-2 px-4`}
                                  onClick={() => handleReject(order.id)}
                                >
                                  Reject
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-base py-2 px-4"
                                  onClick={() => handleViewOrderDetails(order)}
                                >
                                  Details
                                </Button>
                              </div>
                            </Card>
                          ))}
                        </div>
                      ) : (
                        <div className="py-8 text-center">
                          <p className={`${theme.muted} text-base`}>
                            No pending orders match your filters
                          </p>
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="active" className="mt-0">
                    <ScrollArea className="h-[400px]">
                      {orders.filter((order) => order.status === "Accepted")
                        .length > 0 ? (
                        <div className="px-6 py-2 space-y-2">
                          {orders
                            .filter((order) => order.status === "Accepted")
                            .map((order) => (
                              <Card key={order.id} className="p-5">
                                <div className="flex justify-between">
                                  <div>
                                    <div className="flex items-center gap-2 mb-2">
                                      <h4 className="font-semibold text-lg">
                                        Active Order #{order.id}
                                      </h4>
                                      <Badge
                                        variant="secondary"
                                        className={`${getPriorityBadgeColor(
                                          order.priority
                                        )} text-base py-1 px-3`}
                                      >
                                        {order.priority}
                                      </Badge>
                                    </div>
                                    <div className="space-y-2 text-base">
                                      <p>
                                        Customer:{" "}
                                        <span className="font-medium">
                                          {order.customer}
                                        </span>
                                      </p>
                                      <p>
                                        Type:{" "}
                                        <span className="font-medium">
                                          {order.type}
                                        </span>{" "}
                                        ({order.quantity})
                                      </p>
                                      <p>
                                        Distance:{" "}
                                        <span className="font-medium">
                                          {order.distance}
                                        </span>
                                      </p>
                                      <p>
                                        Price:{" "}
                                        <span className="font-semibold text-green-600">
                                          ₹{order.price}
                                        </span>
                                      </p>
                                      <p>
                                        ETA:{" "}
                                        <span className="font-medium">
                                          {order.eta}
                                        </span>
                                      </p>
                                    </div>

                                    {/* Progress bar */}
                                    <div className="mt-2">
                                      <div className="flex justify-between text-sm font-medium mb-2">
                                        <span>Preparing</span>
                                        <span>On the way</span>
                                        <span>Delivered</span>
                                      </div>
                                      <Progress
                                        value={Math.random() * 60 + 20}
                                        className="h-1.5"
                                        indicatorclassname="bg-gradient-to-r from-orange-500 to-green-500"
                                      />
                                    </div>
                                  </div>
                                </div>
                                <div className="flex space-x-3 mt-4">
                                  <Button
                                    size="sm"
                                    className={`${theme.warning} text-base py-2 px-4`}
                                    onClick={() => handleComplete(order.id)}
                                  >
                                    Complete
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-base py-2 px-4"
                                    onClick={() =>
                                      handleViewOrderDetails(order)
                                    }
                                  >
                                    Details
                                  </Button>
                                </div>
                              </Card>
                            ))}
                        </div>
                      ) : (
                        <div className="py-8 text-center">
                          <p className={`${theme.muted} text-base font-medium`}>
                            No active orders right now
                          </p>
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="completed" className="mt-0">
                    <ScrollArea className="h-[400px]">
                      {completedOrdersList.length > 0 ? (
                        <div className="px-6 py-2 space-y-2">
                          {completedOrdersList.map((order) => (
                            <Card key={order.id} className="p-4">
                              <div className="flex justify-between">
                                <div>
                                  <div className="flex items-center gap-2 mb-1">
                                    <h4 className="font-semibold">
                                      Order #{order.id}
                                    </h4>
                                    <Badge
                                      variant="secondary"
                                      className={getStatusBadgeColor(
                                        order.status
                                      )}
                                    >
                                      {order.status}
                                    </Badge>
                                  </div>
                                  <div className="space-y-1 text-sm">
                                    <p>
                                      Customer:{" "}
                                      <span className="font-medium">
                                        {order.customer}
                                      </span>
                                    </p>
                                    <p>
                                      Type:{" "}
                                      <span className="font-medium">
                                        {order.type}
                                      </span>{" "}
                                      ({order.quantity})
                                    </p>
                                    <p>
                                      Earned:{" "}
                                      <span className="font-medium text-green-600">
                                        ₹{order.price}
                                      </span>
                                    </p>

                                    {/* Rating display */}
                                    {order.customerRating && (
                                      <div className="flex items-center">
                                        <span className="mr-1">Rating:</span>
                                        <div className="flex text-amber-500">
                                          {[...Array(5)].map((_, i) => (
                                            <span
                                              key={i}
                                              className={
                                                i < order.customerRating
                                                  ? "text-amber-500"
                                                  : "text-gray-300"
                                              }
                                            >
                                              ★
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {order.feedback && (
                                      <p className="italic text-xs">
                                        {order.feedback}
                                      </p>
                                    )}

                                    <p className="text-xs mt-1">
                                      Completed on:{" "}
                                      {new Date(
                                        order.completedAt
                                      ).toLocaleString()}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            </Card>
                          ))}
                        </div>
                      ) : (
                        <div className="py-8 text-center">
                          <p className={theme.muted}>No completed orders yet</p>
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>

            {/* Store Status Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Store Status</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-base font-medium">
                      Inventory Level
                    </Label>
                    <Progress
                      value={storeStatus.inventory}
                      className="h-3"
                      indicatorclassname={
                        storeStatus.inventory > 50
                          ? "bg-green-600"
                          : storeStatus.inventory > 20
                            ? "bg-amber-600"
                            : "bg-rose-600"
                      }
                    />
                    <p className="text-base text-right font-medium">
                      {storeStatus.inventory}%
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-base font-medium">
                      Maintenance Status
                    </Label>
                    <p
                      className={`text-base font-medium ${theme.secondaryText}`}
                    >
                      {storeStatus.maintenance}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-base font-medium">
                      Last Inspected
                    </Label>
                    <p className="text-base font-medium">
                      {storeStatus.lastChecked}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-base font-medium">
                      Delivery Range
                    </Label>
                    <p className="text-base font-medium">10 km</p>
                  </div>
                </div>

                <Button
                  className="w-full mt-5 py-3 text-base font-medium"
                  onClick={() => setActiveTab("inventory")}
                >
                  View Inventory
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Map and Analytics */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader className="pb-0">
                <div className="flex justify-between items-center">
                  <CardTitle className="text-xl">Live Operations Map</CardTitle>
                  <div className="flex gap-2">
                    <Button
                      variant={
                        locationFilters.type === "entrepreneur"
                          ? "default"
                          : "outline"
                      }
                      size="sm"
                      className="text-base py-2 px-4"
                      onClick={() =>
                        setLocationFilters((prev) => ({
                          ...prev,
                          type:
                            prev.type === "entrepreneur" ? "" : "entrepreneur",
                        }))
                      }
                    >
                      Show Partners
                    </Button>

                    <Button
                      variant={showLocationDetails ? "default" : "outline"}
                      size="sm"
                      className="text-base py-2 px-4"
                      onClick={() =>
                        setShowLocationDetails(!showLocationDetails)
                      }
                    >
                      {showLocationDetails
                        ? "Hide Locations"
                        : "Show Locations"}
                    </Button>
                  </div>
                </div>
              </CardHeader>

              {showLocationDetails && (
                <div className={`px-6 pt-4 border-b ${theme.border}`}>
                  <div className="flex justify-between items-center mb-4 flex-wrap gap-2">
                    <h3 className="font-medium text-lg">
                      Market Network Locations
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <Select
                        value={locationFilters.type}
                        onValueChange={(value) =>
                          setLocationFilters((prev) => ({
                            ...prev,
                            type: value,
                          }))
                        }
                      >
                        <SelectTrigger className="w-[180px] h-8 text-xs">
                          <SelectValue placeholder="All Types" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="">All Types</SelectItem>
                          <SelectItem value="marketplace">
                            Marketplace
                          </SelectItem>
                          <SelectItem value="service">Service</SelectItem>
                          <SelectItem value="retail">Retail</SelectItem>
                          <SelectItem value="entrepreneur">
                            Entrepreneur
                          </SelectItem>
                          <SelectItem value="research">Research</SelectItem>
                          <SelectItem value="hub">Hub</SelectItem>
                          <SelectItem value="supplier">Supplier</SelectItem>
                        </SelectContent>
                      </Select>

                      <Select
                        value={locationFilters.sortBy}
                        onValueChange={(value) =>
                          setLocationFilters((prev) => ({
                            ...prev,
                            sortBy: value,
                          }))
                        }
                      >
                        <SelectTrigger className="w-[180px] h-8 text-xs">
                          <SelectValue placeholder="Sort By" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="name">Sort by Name</SelectItem>
                          <SelectItem value="type">Sort by Type</SelectItem>
                          <SelectItem value="staff">
                            Sort by Staff Size
                          </SelectItem>
                        </SelectContent>
                      </Select>

                      <Input
                        placeholder="Search locations"
                        value={locationFilters.search}
                        onChange={(e) =>
                          setLocationFilters((prev) => ({
                            ...prev,
                            search: e.target.value,
                          }))
                        }
                        className="h-8 text-xs w-40"
                      />

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleResetLocationFilters}
                        className="h-8 text-xs"
                      >
                        Reset
                      </Button>
                    </div>
                  </div>

                  <ScrollArea className="h-32">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {filteredLocations.map((location) => (
                        <Card
                          key={location.id}
                          className="p-3 cursor-pointer hover:bg-accent"
                          onClick={() => handleViewLocationDetails(location)}
                        >
                          <div className="flex items-start gap-2">
                            <div
                              className={`p-2 rounded-full flex-shrink-0
                              ${
                                location.type === "marketplace"
                                  ? "bg-purple-500"
                                  : location.type === "service"
                                    ? "bg-orange-500"
                                    : location.type === "retail"
                                      ? "bg-green-500"
                                      : location.type === "entrepreneur"
                                        ? "bg-rose-500"
                                        : location.type === "research"
                                          ? "bg-amber-500"
                                          : location.type === "hub"
                                            ? "bg-orange-500"
                                            : "bg-gray-500"
                              }
                              text-white text-sm`}
                            >
                              {location.type === "marketplace" && "🛍️"}
                              {location.type === "service" && "🔧"}
                              {location.type === "retail" && "🏪"}
                              {location.type === "entrepreneur" && "🚀"}
                              {location.type === "research" && "🔬"}
                              {location.type === "hub" && "📦"}
                              {location.type === "supplier" && "🏭"}
                            </div>
                            <div className="flex-1 min-w-0">
                              <h4 className="font-medium text-sm truncate">
                                {location.name}
                              </h4>
                              <p className="text-xs text-muted-foreground truncate">
                                {location.description}
                              </p>
                              <div className="flex items-center mt-1 text-xs text-muted-foreground">
                                <span>Staff: {location.staff}</span>
                                <span className="mx-1">•</span>
                                <span>Est. {location.establishedYear}</span>
                              </div>
                            </div>
                          </div>
                        </Card>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
              )}

              <CardContent className="p-0 h-[500px]">
                {storeSettings.deliveryRadius > 0 ? (
                  <MapContainer
                    center={centerPosition}
                    zoom={13}
                    style={{ height: "100%", width: "100%" }}
                    zoomControl={!isMobile}
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    {/* Current Store Position */}
                    <Marker position={centerPosition}>
                      <Popup>Your Store</Popup>
                    </Marker>

                    {/* Store operating radius */}
                    <Circle
                      center={centerPosition}
                      radius={storeSettings.deliveryRadius * 1000} // Convert km to meters
                      pathOptions={{
                        color: storeSettings.deliveryRadius > 5 ? "#2b3939" : "#fdd6fd",
                        fillColor: storeSettings.deliveryRadius > 5 ? "#2b3939" : "#fdd6fd",
                        fillOpacity: 0.1,
                      }}
                    />

                    {/* Delivery paths for active orders */}
                    {generateDeliveryPaths().map((path) => (
                      <Polyline
                        key={path.id}
                        positions={path.path}
                        pathOptions={{
                          color: path.color,
                          weight: path.weight,
                          dashArray: path.dashArray,
                        }}
                      />
                    ))}

                    {/* Pending Orders */}
                    {orders
                      .filter((order) => order.status === "Pending")
                      .map((order) => (
                        <Marker
                          key={order.id}
                          position={order.location}
                          icon={customerIcon}
                        >
                          <Popup>
                            <div className="text-black text-sm">
                              <p className="font-bold">Order #{order.id}</p>
                              <p>Customer: {order.customer}</p>
                              <p>Type: {order.type}</p>
                              <p>Price: {order.price} units</p>
                              <p>Distance: {order.distance}</p>
                              <div className="flex mt-2 space-x-1">
                                <Button
                                  size="sm"
                                  className="bg-green-600 hover:bg-green-700 text-white h-6 text-xs"
                                  onClick={() => {
                                    document
                                      .querySelector(
                                        ".leaflet-popup-close-button"
                                      )
                                      .click();
                                    handleAccept(order.id);
                                  }}
                                >
                                  Accept
                                </Button>
                                <Button
                                  size="sm"
                                  className="bg-orange-600 hover:bg-orange-700 text-white h-6 text-xs"
                                  onClick={() => {
                                    document
                                      .querySelector(
                                        ".leaflet-popup-close-button"
                                      )
                                      .click();
                                    handleViewOrderDetails(order);
                                  }}
                                >
                                  Details
                                </Button>
                              </div>
                            </div>
                          </Popup>
                        </Marker>
                      ))}

                    {/* Active Orders */}
                    {orders
                      .filter((order) => order.status === "Accepted")
                      .map((order) => (
                        <StoreActivityAnimation
                          key={order.id}
                          positions={[centerPosition, order.location]}
                          orderId={order.id}
                          status="On the way"
                          activityLevel={Math.floor(Math.random() * 60) + 40}
                        />
                      ))}

                    {/* Market-related locations */}
                    {filteredLocations.map((loc) => (
                      <Marker
                        key={loc.id}
                        position={loc.location}
                        icon={loc.icon}
                      >
                        <Popup>
                          <div className="text-black text-sm">
                            <p className="font-bold">{loc.name}</p>
                            <p>{loc.description}</p>
                            <p className="text-xs mt-2">
                              Contact: {loc.contactPerson}
                            </p>
                            <p className="text-xs">Phone: {loc.phone}</p>
                            <Button
                              size="sm"
                              className="bg-orange-600 hover:bg-orange-700 text-white mt-2 h-6 text-xs"
                              onClick={() => {
                                document
                                  .querySelector(".leaflet-popup-close-button")
                                  .click();
                                handleViewLocationDetails(loc);
                              }}
                            >
                              View Details
                            </Button>
                          </div>
                        </Popup>
                      </Marker>
                    ))}
                  </MapContainer>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full bg-gray-100 rounded-md">
                    <div className="text-6xl mb-4">🚫</div>
                    <h3 className="text-2xl font-bold mb-2 text-[#2b3939]">Delivery Service Disabled</h3>
                    <p className="text-base text-[#2b3939]/70 text-center max-w-md px-4">
                      Map and delivery features are currently disabled because the delivery radius is set to zero.
                      Go to Settings to enable delivery service by setting a delivery radius.
                    </p>
                    <Button
                      className="mt-6 bg-[#2b3939] text-white hover:bg-[#1e2a2a]"
                      onClick={() => setActiveTab("settings")}
                    >
                      Go to Settings
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-0 h-[500px]">
                <MapContainer
                  center={centerPosition}
                  zoom={13}
                  style={{ height: "100%", width: "100%" }}
                  zoomControl={!isMobile}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  {/* Delivery paths for active orders */}
                  {generateDeliveryPaths().map((path) => (
                    <Polyline
                      key={path.id}
                      positions={path.path}
                      pathOptions={{
                        color: path.color,
                        weight: path.weight,
                        dashArray: path.dashArray,
                      }}
                    />
                  ))}

                  {/* Pending Orders */}
                  {orders
                    .filter((order) => order.status === "Pending")
                    .map((order) => (
                      <Marker
                        key={order.id}
                        position={order.location}
                        icon={customerIcon}
                      >
                        <Popup>
                          <div className="text-black text-sm">
                            <p className="font-bold">Order #{order.id}</p>
                            <p>Customer: {order.customer}</p>
                            <p>Type: {order.type}</p>
                            <p>Price: ₹{order.price}</p>
                            <p>Distance: {order.distance}</p>
                            <div className="flex mt-2 space-x-1">
                              <Button
                                size="sm"
                                className="bg-green-600 hover:bg-green-700 text-white h-6 text-xs"
                                onClick={() => {
                                  document
                                    .querySelector(
                                      ".leaflet-popup-close-button"
                                    )
                                    .click();
                                  handleAccept(order.id);
                                }}
                              >
                                Accept
                              </Button>
                              <Button
                                size="sm"
                                className="bg-orange-600 hover:bg-orange-700 text-white h-6 text-xs"
                                onClick={() => {
                                  document
                                    .querySelector(
                                      ".leaflet-popup-close-button"
                                    )
                                    .click();
                                  handleViewOrderDetails(order);
                                }}
                              >
                                Details
                              </Button>
                            </div>
                          </div>
                        </Popup>
                      </Marker>
                    ))}

                  {/* Active Orders */}
                  {orders
                    .filter((order) => order.status === "Accepted")
                    .map((order) => (
                      <StoreActivityAnimation
                        key={order.id}
                        positions={[centerPosition, order.location]}
                        orderId={order.id}
                        status="On the way"
                        activityLevel={Math.floor(Math.random() * 60) + 40}
                      />
                    ))}

                  {/* Market-related locations */}
                  {filteredLocations.map((loc) => (
                    <Marker
                      key={loc.id}
                      position={loc.location}
                      icon={loc.icon}
                    >
                      <Popup>
                        <div className="text-black text-sm">
                          <p className="font-bold">{loc.name}</p>
                          <p>{loc.description}</p>
                          <p className="text-xs mt-2">
                            Contact: {loc.contactPerson}
                          </p>
                          <p className="text-xs">Phone: {loc.phone}</p>
                          <Button
                            size="sm"
                            className="bg-orange-600 hover:bg-orange-700 text-white mt-2 h-6 text-xs"
                            onClick={() => {
                              document
                                .querySelector(".leaflet-popup-close-button")
                                .click();
                              handleViewLocationDetails(loc);
                            }}
                          >
                            View Details
                          </Button>
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                </MapContainer>
              </CardContent>
            </Card>

            {/* Weather and Analytics */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex justify-between items-center">
                    <CardTitle className="text-xl">Market Conditions</CardTitle>
                    <Badge
                      variant="outline"
                      className={
                        weatherData.businessImpact > 80
                          ? theme.secondaryText
                          : weatherData.businessImpact > 60
                            ? theme.warningText
                            : theme.accentText
                      }
                    >
                      Impact: {weatherData.businessImpact}%
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex justify-between items-center mb-4">
                    <div className="flex items-center">
                      <div className="text-2xl mr-3">{weatherData.icon}</div>
                      <div>
                        <p className="font-medium text-xl">
                          {weatherData.temp}°C
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {weatherData.condition}
                        </p>
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <p className="font-medium">
                        Wind: {weatherData.windSpeed} km/h
                      </p>
                      <p className="font-medium">
                        Humidity: {weatherData.humidity}%
                      </p>
                    </div>
                  </div>

                  <div className="mb-4">
                    <h3 className="text-sm font-medium mb-2">5-Day Forecast</h3>
                    <ScrollArea className="whitespace-nowrap pb-2">
                      <div className="flex gap-2">
                        {weatherForecast.map((day, index) => (
                          <Card
                            key={index}
                            className={`p-2 text-center w-16 cursor-pointer ${
                              index === weatherForecast.indexOf(weatherData)
                                ? "bg-orange-100 dark:bg-orange-900/30"
                                : ""
                            }`}
                            onClick={() => setWeatherData(day)}
                          >
                            <p className="text-xs font-medium">{day.day}</p>
                            <p className="text-xl my-1">{day.icon}</p>
                            <p className="text-xs">{day.temp}°</p>
                          </Card>
                        ))}
                      </div>
                    </ScrollArea>
                  </div>

                  <div>
                    <h3 className="text-base font-medium mb-3">
                      Business Conditions
                    </h3>
                    <Card className="p-3">
                      <div className="flex justify-between items-center text-base mb-3">
                        <p className="font-medium">Foot Traffic Index</p>
                        <p
                          className={`font-medium ${
                            weatherData.businessImpact > 80
                              ? theme.secondaryText
                              : weatherData.businessImpact > 60
                                ? theme.warningText
                                : theme.accentText
                          }`}
                        >
                          {weatherData.businessImpact}% -{" "}
                          {weatherData.businessImpact > 80
                            ? "Excellent"
                            : weatherData.businessImpact > 60
                              ? "Good"
                              : "Caution"}
                        </p>
                      </div>
                      <Progress
                        value={weatherData.businessImpact}
                        className="h-2 mb-3"
                        indicatorclassname={
                          weatherData.businessImpact > 80
                            ? "bg-green-600"
                            : weatherData.businessImpact > 60
                              ? "bg-amber-600"
                              : "bg-rose-600"
                        }
                      />
                      <div className="text-sm space-y-2 text-muted-foreground">
                        {weatherData.businessImpact > 80 && (
                          <>
                            <p className="font-medium">
                              ✅ Ideal conditions for high customer traffic
                            </p>
                            <p className="font-medium">
                              ✅ Excellent for outdoor displays
                            </p>
                            <p className="font-medium">
                              ✅ Good visibility for signage
                            </p>
                            {weatherData.temp > 30 && (
                              <p className="font-medium">
                                ⚠️ Heat warning ({weatherData.temp}°C): Consider
                                promoting cold drinks & ice cream
                              </p>
                            )}
                          </>
                        )}
                        {weatherData.businessImpact <= 80 &&
                          weatherData.businessImpact > 60 && (
                            <>
                              <p className="font-medium">
                                ✅ Good conditions for store traffic
                              </p>
                              <p className="font-medium">
                                ⚠️ Moderate wind ({weatherData.windSpeed} km/h):
                                Secure outdoor displays
                              </p>
                              <p className="font-medium">
                                ⚠️ Consider indoor promotions
                              </p>
                            </>
                          )}
                        {weatherData.businessImpact <= 60 && (
                          <>
                            <p className="font-medium">
                              ⚠️ Challenging conditions for foot traffic
                            </p>
                            <p className="font-medium">
                              ⚠️ High wind ({weatherData.windSpeed} km/h): Bring
                              in outdoor signage
                            </p>
                            <p className="font-medium">
                              ⚠️ Limited visibility: Focus on online orders
                            </p>
                            <p className="font-medium">
                              ⚠️ Consider special promotions to attract
                              customers
                            </p>
                          </>
                        )}
                      </div>
                    </Card>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xl">Sales Overview</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="mb-4">
                    <h3 className="text-base font-medium mb-3">Weekly Sales</h3>
                    <div className="h-40">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={weeklySalesData}>
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#e5e7eb"
                          />
                          <XAxis dataKey="day" stroke="#666" />
                          <YAxis stroke="#666" />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#fff",
                              border: "1px solid #e5e7eb",
                              color: "#060808",
                            }}
                          />
                          <Bar
                            dataKey="sales"
                            fill="#2b3939"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <Card className="p-3">
                      <p className="text-sm font-medium text-muted-foreground">
                        Total Orders
                      </p>
                      <p className="text-2xl font-bold mt-1">
                        {completedOrders}
                      </p>
                      <p className="text-sm text-green-500 font-medium">
                        ↑ 12% from last week
                      </p>
                    </Card>
                    <Card className="p-3">
                      <p className="text-sm font-medium text-muted-foreground">
                        Avg. Order Value
                      </p>
                      <p className="text-2xl font-bold mt-1">₹478</p>
                      <p className="text-sm text-green-500 font-medium">
                        ↑ 5% from last week
                      </p>
                    </Card>
                  </div>

                  {/* Analytics button removed */}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Inventory Management Content
  const renderInventoryContent = () => {
    const stockStatus = {
      "In Stock": inventory.filter((item) => item.status === "In Stock").length,
      "Low Stock": inventory.filter((item) => item.status === "Low Stock")
        .length,
      "Out of Stock": inventory.filter((item) => item.status === "Out of Stock")
        .length,
    };

    return (
      <div className="space-y-4 sm:space-y-6">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 sm:gap-0">
          <h2 className="text-xl sm:text-3xl font-bold text-[#2b3939]">
            Inventory Management
          </h2>
          <Button
            onClick={() => setShowAddProductModal(true)}
            className="bg-[#2b3939] hover:bg-[#1e2a2a] text-white font-medium text-sm sm:text-base py-2 sm:py-3 px-4 sm:px-6 w-full sm:w-auto"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4 sm:h-5 sm:w-5 mr-1 sm:mr-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            Add New Product
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-base font-medium text-[#2b3939]/70">
                In Stock Products
              </CardDescription>
              <CardTitle className="text-4xl font-bold text-[#2b3939]">
                {stockStatus["In Stock"]}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Progress
                value={(stockStatus["In Stock"] / inventory.length) * 100}
                className="h-2"
                indicatorclassname="bg-green-600"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-base font-medium text-[#2b3939]/70">
                Low Stock Products
              </CardDescription>
              <CardTitle className="text-4xl font-bold text-[#2b3939]">
                {stockStatus["Low Stock"]}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Progress
                value={(stockStatus["Low Stock"] / inventory.length) * 100}
                className="h-2"
                indicatorclassname="bg-amber-600"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-base font-medium text-[#2b3939]/70">
                Out of Stock Products
              </CardDescription>
              <CardTitle className="text-4xl font-bold text-[#2b3939]">
                {stockStatus["Out of Stock"]}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Progress
                value={(stockStatus["Out of Stock"] / inventory.length) * 100}
                className="h-2"
                indicatorclassname="bg-rose-600"
              />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-2xl font-bold text-[#2b3939]">
              Product Inventory
            </CardTitle>
            <CardDescription className="text-base font-medium text-[#2b3939]/70">
              Manage your store inventory and stock levels
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex justify-between items-center mb-6">
              <div className="relative w-80">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 absolute left-3 top-3 text-[#2b3939]/60"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <Input
                  placeholder="Search products..."
                  className="pl-10 py-6 text-base"
                />
              </div>

              <div className="flex gap-3">
                <Select defaultValue="all">
                  <SelectTrigger className="w-40 text-base h-12">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    <SelectItem value="produce">Produce</SelectItem>
                    <SelectItem value="dairy">Dairy</SelectItem>
                    <SelectItem value="bakery">Bakery</SelectItem>
                    <SelectItem value="beverages">Beverages</SelectItem>
                    <SelectItem value="confectionery">Confectionery</SelectItem>
                  </SelectContent>
                </Select>

                <Select defaultValue="all">
                  <SelectTrigger className="w-40 text-base h-12">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="in-stock">In Stock</SelectItem>
                    <SelectItem value="low-stock">Low Stock</SelectItem>
                    <SelectItem value="out-of-stock">Out of Stock</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-md border border-[#2b3939]/20">
              <Table>
                <TableHeader className="bg-[#f8f6f0]">
                  <TableRow>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Product
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Category
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Price
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Stock Level
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Status
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Last Restocked
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {inventory.map((product) => (
                    <TableRow
                      key={product.id}
                      className="hover:bg-[#f8f6f0]/50"
                    >
                      <TableCell className="py-4">
                        <div className="flex items-center gap-3">
                          <div className="text-2xl">{product.image}</div>
                          <div>
                            <p className="font-medium text-base text-[#2b3939]">
                              {product.name}
                            </p>
                            <p className="text-sm text-[#2b3939]/70">
                              {product.id}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-base py-4">
                        {product.category}
                      </TableCell>
                      <TableCell className="text-base font-medium py-4">
                        {product.price}
                      </TableCell>
                      <TableCell className="py-4">
                        <div className="w-full">
                          <Progress
                            value={product.stockLevel}
                            className="h-3 mb-2"
                            indicatorclassname={
                              product.stockLevel > 50
                                ? "bg-[#2b3939]"
                                : product.stockLevel > 20
                                  ? "bg-[#fdd6fd]"
                                  : "bg-rose-600"
                            }
                          />
                          <p className="text-sm font-medium">
                            {product.stockLevel}%
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="py-4">
                        <Badge
                          className={`${getStockStatusColor(product.status)} py-1.5 px-3 text-base`}
                        >
                          {product.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-base py-4">
                        {product.lastRestocked}
                      </TableCell>
                      <TableCell className="py-4">
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-9 px-3 text-base border-[#2b3939]/20 hover:bg-[#f8f6f0]"
                            onClick={() => {
                              setSelectedProduct(product);
                              setShowEditProductModal(true);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-9 px-3 text-base border-[#2b3939]/20 hover:bg-[#f8f6f0]"
                            onClick={() => {
                              // Quick restock function - set to 100%
                              setInventory((prev) =>
                                prev.map((p) =>
                                  p.id === product.id
                                    ? {
                                        ...p,
                                        stockLevel: 100,
                                        status: "In Stock",
                                        lastRestocked: new Date().toISOString().split("T")[0],
                                      }
                                    : p
                                )
                              );
                              // If it was out of stock before, increment available products
                              if (product.status === "Out of Stock") {
                                setAvailableProducts((prev) => prev + 1);
                              }
                              showNotificationMsg(
                                `${product.name} has been restocked to 100%`,
                                "success"
                              );
                            }}
                          >
                            Restock
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center justify-end mt-6">
              <div className="flex items-center space-x-8">
                <div className="flex items-center space-x-3">
                  <p className="text-base font-medium text-[#2b3939]">
                    Rows per page
                  </p>
                  <Select defaultValue="10">
                    <SelectTrigger className="h-10 w-20 text-base border-[#2b3939]/20">
                      <SelectValue placeholder="10" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="20">20</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                      <SelectItem value="100">100</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex w-[120px] items-center justify-center text-base font-medium text-[#2b3939]">
                  Page 1 of 1
                </div>
                <div className="flex items-center space-x-3">
                  <Button
                    variant="outline"
                    className="h-10 w-10 p-0 border-[#2b3939]/20 hover:bg-[#f8f6f0]"
                    disabled
                  >
                    <span className="sr-only">Go to previous page</span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-5 w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M15 19l-7-7 7-7"
                      />
                    </svg>
                  </Button>
                  <Button
                    variant="outline"
                    className="h-10 w-10 p-0 border-[#2b3939]/20 hover:bg-[#f8f6f0]"
                    disabled
                  >
                    <span className="sr-only">Go to next page</span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="h-5 w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 5l7 7-7 7"
                      />
                    </svg>
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Supplier Information */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-2xl font-bold text-[#2b3939]">
              Suppliers
            </CardTitle>
            <CardDescription className="text-base font-medium text-[#2b3939]/70">
              Manage your product suppliers
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border border-[#2b3939]/20">
              <Table>
                <TableHeader className="bg-[#f8f6f0]">
                  <TableRow>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Supplier Name
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Contact
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Products
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Last Order
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Status
                    </TableHead>
                    <TableHead className="text-[#2b3939] font-semibold text-base py-4">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow className="hover:bg-[#f8f6f0]/50">
                    <TableCell className="py-4">
                      <div className="font-medium text-base text-[#2b3939]">
                        Local Farms Co.
                      </div>
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="text-base">Rahul Sharma</div>
                      <div className="text-sm text-[#2b3939]/70">
                        contact@localfarms.in
                      </div>
                    </TableCell>
                    <TableCell className="text-base py-4">
                      Fresh Produce
                    </TableCell>
                    <TableCell className="text-base py-4">2025-04-02</TableCell>
                    <TableCell className="py-4">
                      <Badge
                        variant="outline"
                        className="bg-[#fdd6fd]/10 text-[#2b3939] border-[#fdd6fd] py-1.5 px-3 text-base"
                      >
                        Active
                      </Badge>
                    </TableCell>
                    <TableCell className="py-4">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-9 px-4 text-base border-[#2b3939]/20 hover:bg-[#f8f6f0]"
                      >
                        Order
                      </Button>
                    </TableCell>
                  </TableRow>
                  <TableRow className="hover:bg-[#f8f6f0]/50">
                    <TableCell className="py-4">
                      <div className="font-medium text-base text-[#2b3939]">
                        Green Dairy
                      </div>
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="text-base">Anil Patel</div>
                      <div className="text-sm text-[#2b3939]/70">
                        orders@greendairy.in
                      </div>
                    </TableCell>
                    <TableCell className="text-base py-4">
                      Dairy Products
                    </TableCell>
                    <TableCell className="text-base py-4">2025-04-05</TableCell>
                    <TableCell className="py-4">
                      <Badge
                        variant="outline"
                        className="bg-[#fdd6fd]/10 text-[#2b3939] border-[#fdd6fd] py-1.5 px-3 text-base"
                      >
                        Active
                      </Badge>
                    </TableCell>
                    <TableCell className="py-4">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-9 px-4 text-base border-[#2b3939]/20 hover:bg-[#f8f6f0]"
                      >
                        Order
                      </Button>
                    </TableCell>
                  </TableRow>
                  <TableRow className="hover:bg-[#f8f6f0]/50">
                    <TableCell className="py-4">
                      <div className="font-medium text-base text-[#2b3939]">
                        City Bakers
                      </div>
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="text-base">Priya Iyer</div>
                      <div className="text-sm text-[#2b3939]/70">
                        bakery@citybakers.in
                      </div>
                    </TableCell>
                    <TableCell className="text-base py-4">
                      Bakery Items
                    </TableCell>
                    <TableCell className="text-base py-4">2025-04-10</TableCell>
                    <TableCell className="py-4">
                      <Badge
                        variant="outline"
                        className="bg-[#fdd6fd]/10 text-[#2b3939] border-[#fdd6fd] py-1.5 px-3 text-base"
                      >
                        Active
                      </Badge>
                    </TableCell>
                    <TableCell className="py-4">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-9 px-4 text-base border-[#2b3939]/20 hover:bg-[#f8f6f0]"
                      >
                        Order
                      </Button>
                    </TableCell>
                  </TableRow>
                  <TableRow className="hover:bg-[#f8f6f0]/50">
                    <TableCell className="py-4">
                      <div className="font-medium text-base text-[#2b3939]">
                        Mountain Brew Co.
                      </div>
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="text-base">Vijay Menon</div>
                      <div className="text-sm text-[#2b3939]/70">
                        info@mountainbrew.in
                      </div>
                    </TableCell>
                    <TableCell className="text-base py-4">Beverages</TableCell>
                    <TableCell className="text-base py-4">2025-03-15</TableCell>
                    <TableCell className="py-4">
                      <Badge
                        variant="outline"
                        className="bg-[#fdd6fd]/10 text-[#2b3939] border-[#fdd6fd] py-1.5 px-3 text-base"
                      >
                        Active
                      </Badge>
                    </TableCell>
                    <TableCell className="py-4">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-9 px-4 text-base border-[#2b3939]/20 hover:bg-[#f8f6f0]"
                      >
                        Order
                      </Button>
                    </TableCell>
                  </TableRow>
                  <TableRow className="hover:bg-[#f8f6f0]/50">
                    <TableCell className="py-4">
                      <div className="font-medium text-base text-[#2b3939]">
                        Sweet Delights
                      </div>
                    </TableCell>
                    <TableCell className="py-4">
                      <div className="text-base">Meera Shah</div>
                      <div className="text-sm text-[#2b3939]/70">
                        orders@sweetdelights.in
                      </div>
                    </TableCell>
                    <TableCell className="text-base py-4">
                      Confectionery
                    </TableCell>
                    <TableCell className="text-base py-4">2025-04-01</TableCell>
                    <TableCell className="py-4">
                      <Badge
                        variant="outline"
                        className="bg-[#fdd6fd]/10 text-[#2b3939] border-[#fdd6fd] py-1.5 px-3 text-base"
                      >
                        Active
                      </Badge>
                    </TableCell>
                    <TableCell className="py-4">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-9 px-4 text-base border-[#2b3939]/20 hover:bg-[#f8f6f0]"
                      >
                        Order
                      </Button>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  // Analytics Content
  const renderAnalyticsContent = () => {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-3xl font-bold">Analytics Dashboard</h2>
          <div className="flex gap-2">
            <Select
              value={analyticsTimeframe}
              onValueChange={setAnalyticsTimeframe}
            >
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Timeframe" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="day">Daily</SelectItem>
                <SelectItem value="week">Weekly</SelectItem>
                <SelectItem value="month">Monthly</SelectItem>
                <SelectItem value="quarter">Quarterly</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4 mr-2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                />
              </svg>
              Export
            </Button>
          </div>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Sales</CardDescription>
              <CardTitle className="text-3xl">₹{earnings}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs flex justify-between items-center">
                <span className={theme.muted}>vs previous period</span>
                <Badge variant="outline" className="text-green-600">
                  +12.5%
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Orders</CardDescription>
              <CardTitle className="text-3xl">{completedOrders}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs flex justify-between items-center">
                <span className={theme.muted}>vs previous period</span>
                <Badge variant="outline" className="text-green-600">
                  +8.2%
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Avg. Order Value</CardDescription>
              <CardTitle className="text-3xl">₹478</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs flex justify-between items-center">
                <span className={theme.muted}>vs previous period</span>
                <Badge variant="outline" className="text-green-600">
                  +3.8%
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Conversion Rate</CardDescription>
              <CardTitle className="text-3xl">68.5%</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xs flex justify-between items-center">
                <span className={theme.muted}>vs previous period</span>
                <Badge variant="outline" className="text-amber-600">
                  -1.2%
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Sales Trends</CardTitle>
              <CardDescription>
                {analyticsTimeframe === "day"
                  ? "Hourly"
                  : analyticsTimeframe === "week"
                    ? "Daily"
                    : analyticsTimeframe === "month"
                      ? "Weekly"
                      : "Monthly"}{" "}
                sales breakdown
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={
                      analyticsTimeframe === "day"
                        ? dailySalesData
                        : weeklySalesData
                    }
                    margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="colorSales"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="#f97316"
                          stopOpacity={0.8}
                        />
                        <stop
                          offset="95%"
                          stopColor="#f97316"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey={analyticsTimeframe === "day" ? "time" : "day"}
                      stroke="#666"
                    />
                    <YAxis stroke="#666" />
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#fff",
                        border: "1px solid #e5e7eb",
                        color: "#060808",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="sales"
                      stroke="#f97316"
                      fillOpacity={1}
                      fill="url(#colorSales)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Monthly Performance</CardTitle>
              <CardDescription>Sales and orders by month</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="month" stroke="#666" />
                    <YAxis yAxisId="left" stroke="#f97316" />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      stroke="#16a34a"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#fff",
                        border: "1px solid #e5e7eb",
                        color: "#060808",
                      }}
                    />
                    <Legend />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="sales"
                      name="Sales"
                      stroke="#f97316"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="orders"
                      name="Orders"
                      stroke="#16a34a"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Distribution and Customer Data */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Order Distribution</CardTitle>
              <CardDescription>Breakdown by product type</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80 flex justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={orderTypeData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={2}
                      dataKey="value"
                      label={({ name, percent }) =>
                        `${name}: ${(percent * 100).toFixed(0)}%`
                      }
                      labelLine={false}
                    >
                      {orderTypeData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#fff",
                        border: "1px solid #e5e7eb",
                        color: "#060808",
                      }}
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Customer Analytics</CardTitle>
              <CardDescription>New vs. returning customers</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={customerData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="month" stroke="#666" />
                    <YAxis stroke="#666" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#fff",
                        border: "1px solid #e5e7eb",
                        color: "#060808",
                      }}
                    />
                    <Legend />
                    <Bar
                      dataKey="new"
                      name="New Customers"
                      fill="#f97316"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="returning"
                      name="Returning Customers"
                      fill="#16a34a"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Order Status and Delivery Time */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Order Status Distribution</CardTitle>
              <CardDescription>Current order status breakdown</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80 flex justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={orderStatusData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={2}
                      dataKey="value"
                      label={({ name, percent }) =>
                        `${name}: ${(percent * 100).toFixed(0)}%`
                      }
                      labelLine={false}
                    >
                      {orderStatusData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={COLORS[index % COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#fff",
                        border: "1px solid #e5e7eb",
                        color: "#060808",
                      }}
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Average Delivery Time</CardTitle>
              <CardDescription>Monthly delivery performance</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="month" stroke="#666" />
                    <YAxis stroke="#666" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#fff",
                        border: "1px solid #e5e7eb",
                        color: "#060808",
                      }}
                      formatter={(value) => [
                        `${value} minutes`,
                        "Avg. Delivery Time",
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="avgDeliveryTime"
                      name="Avg. Delivery Time"
                      stroke="#f97316"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Top Products and Peak Hours */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Top Products</CardTitle>
              <CardDescription>Best performing items by sales</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Quantity</TableHead>
                    <TableHead className="text-right">Sales (₹)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="text-lg">🍎</div>
                        <div>Fresh Apples</div>
                      </div>
                    </TableCell>
                    <TableCell>Produce</TableCell>
                    <TableCell className="text-right">428</TableCell>
                    <TableCell className="text-right">₹51,360</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="text-lg">🥚</div>
                        <div>Free Range Eggs</div>
                      </div>
                    </TableCell>
                    <TableCell>Dairy</TableCell>
                    <TableCell className="text-right">356</TableCell>
                    <TableCell className="text-right">₹32,040</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="text-lg">🥛</div>
                        <div>Organic Milk</div>
                      </div>
                    </TableCell>
                    <TableCell>Dairy</TableCell>
                    <TableCell className="text-right">312</TableCell>
                    <TableCell className="text-right">₹20,280</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="text-lg">☕</div>
                        <div>Premium Coffee</div>
                      </div>
                    </TableCell>
                    <TableCell>Beverages</TableCell>
                    <TableCell className="text-right">286</TableCell>
                    <TableCell className="text-right">₹71,500</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="text-lg">🍞</div>
                        <div>Whole Wheat Bread</div>
                      </div>
                    </TableCell>
                    <TableCell>Bakery</TableCell>
                    <TableCell className="text-right">243</TableCell>
                    <TableCell className="text-right">₹9,720</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Peak Business Hours</CardTitle>
              <CardDescription>
                Sales distribution by time of day
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailySalesData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="time" stroke="#666" />
                    <YAxis stroke="#666" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#fff",
                        border: "1px solid #e5e7eb",
                        color: "#060808",
                      }}
                    />
                    <Bar
                      dataKey="sales"
                      name="Sales (₹)"
                      fill="#f97316"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  };

  // Maintenance Content
  const renderMaintenanceContent = () => {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-3xl font-bold">Store Maintenance</h2>
          <Button>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4 mr-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            Schedule Maintenance
          </Button>
        </div>

        {/* Maintenance Status Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Equipment Status</CardDescription>
              <CardTitle className="text-3xl">85%</CardTitle>
            </CardHeader>
            <CardContent>
              <Progress
                value={85}
                className="h-2"
                indicatorclassname="bg-green-600"
              />
              <p className="text-sm text-muted-foreground mt-2">
                Overall equipment condition
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>POS System</CardDescription>
              <CardTitle className="text-3xl">Good</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm">
                <p className="flex justify-between">
                  <span>Software Version:</span>
                  <span className="font-medium">v3.4.2</span>
                </p>
                <p className="flex justify-between mt-1">
                  <span>Last Updated:</span>
                  <span className="font-medium">2025-04-01</span>
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Next Inspection</CardDescription>
              <CardTitle className="text-3xl">15 Days</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm">
                <p className="flex justify-between">
                  <span>Scheduled Date:</span>
                  <span className="font-medium">May 20, 2025</span>
                </p>
                <p className="flex justify-between mt-1">
                  <span>Inspection Type:</span>
                  <span className="font-medium">Quarterly</span>
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Maintenance Schedule */}
        <Card>
          <CardHeader>
            <CardTitle>Equipment Maintenance Schedule</CardTitle>
            <CardDescription>
              Status and upcoming maintenance timeline
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Device</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last Maintenance</TableHead>
                  <TableHead>Next Maintenance</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {maintenanceStatus.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.device}</TableCell>
                    <TableCell>
                      <Badge className={getMaintenanceStatusColor(item.status)}>
                        {item.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{item.lastMaintenance}</TableCell>
                    <TableCell>{item.nextMaintenance}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm">
                          Schedule
                        </Button>
                        <Button variant="outline" size="sm">
                          Log Issue
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Recent Maintenance Logs */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Maintenance Logs</CardTitle>
            <CardDescription>History of maintenance activities</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Equipment</TableHead>
                  <TableHead>Technician</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead>Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>2025-04-01</TableCell>
                  <TableCell>POS Terminal</TableCell>
                  <TableCell>Rajesh Kumar</TableCell>
                  <TableCell>Routine Check</TableCell>
                  <TableCell>
                    All systems operational, software updated to v3.4.2
                  </TableCell>
                  <TableCell>₹1,200</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>2025-03-15</TableCell>
                  <TableCell>Security Camera</TableCell>
                  <TableCell>Vikram Singh</TableCell>
                  <TableCell>Routine Check</TableCell>
                  <TableCell>
                    Cleaned lenses, adjusted angles, all functioning normally
                  </TableCell>
                  <TableCell>₹850</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>2025-03-05</TableCell>
                  <TableCell>Receipt Printer</TableCell>
                  <TableCell>Anand Mehta</TableCell>
                  <TableCell>Routine Check</TableCell>
                  <TableCell>
                    Printer head cleaned, paper roll replaced
                  </TableCell>
                  <TableCell>₹600</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>2025-02-20</TableCell>
                  <TableCell>Barcode Scanner</TableCell>
                  <TableCell>Priya Sharma</TableCell>
                  <TableCell>Repair</TableCell>
                  <TableCell>
                    Scanner lens replaced, recalibrated reading sensitivity
                  </TableCell>
                  <TableCell>₹1,500</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>2025-01-10</TableCell>
                  <TableCell>Refrigeration Unit</TableCell>
                  <TableCell>Suresh Patel</TableCell>
                  <TableCell>Emergency</TableCell>
                  <TableCell>
                    Compressor failure, replaced and recalibrated system
                  </TableCell>
                  <TableCell>₹8,500</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Maintenance Service Providers */}
        <Card>
          <CardHeader>
            <CardTitle>Service Providers</CardTitle>
            <CardDescription>
              Maintenance vendors and technicians
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service Provider</TableHead>
                  <TableHead>Specialization</TableHead>
                  <TableHead>Contact Person</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell className="font-medium">
                    TechFix Solutions
                  </TableCell>
                  <TableCell>POS Systems</TableCell>
                  <TableCell>Rajesh Kumar</TableCell>
                  <TableCell>+91 98765 43210</TableCell>
                  <TableCell>rajesh@techfix.in</TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm">
                        Call
                      </Button>
                      <Button variant="outline" size="sm">
                        Email
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">
                    SecureTech Systems
                  </TableCell>
                  <TableCell>Security Equipment</TableCell>
                  <TableCell>Vikram Singh</TableCell>
                  <TableCell>+91 98765 43211</TableCell>
                  <TableCell>vikram@securetech.in</TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm">
                        Call
                      </Button>
                      <Button variant="outline" size="sm">
                        Email
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">
                    CoolSystems Inc.
                  </TableCell>
                  <TableCell>Refrigeration</TableCell>
                  <TableCell>Suresh Patel</TableCell>
                  <TableCell>+91 98765 43212</TableCell>
                  <TableCell>suresh@coolsystems.in</TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm">
                        Call
                      </Button>
                      <Button variant="outline" size="sm">
                        Email
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-medium">
                    PrintTech Services
                  </TableCell>
                  <TableCell>Printers & Scanners</TableCell>
                  <TableCell>Priya Sharma</TableCell>
                  <TableCell>+91 98765 43213</TableCell>
                  <TableCell>priya@printtech.in</TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm">
                        Call
                      </Button>
                      <Button variant="outline" size="sm">
                        Email
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    );
  };

  // Settings Content
  const renderSettingsContent = () => {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-3xl font-bold">Store Settings</h2>
          <Button
            className="bg-[#2b3939] hover:bg-[#1e2a2a] text-white"
            onClick={() =>
              showNotificationMsg(
                "Store settings saved successfully!",
                "success"
              )
            }
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 mr-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
            Save Changes
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Store Information */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Store Information</CardTitle>
              <CardDescription>
                Manage your store's basic information
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="storeName">Store Name</Label>
                  <Input
                    id="storeName"
                    value={storeSettings.name}
                    onChange={handleSettingsChange}
                    name="name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    value={storeSettings.phone}
                    onChange={handleSettingsChange}
                    name="phone"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  value={storeSettings.email}
                  onChange={handleSettingsChange}
                  name="email"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="address">Store Address</Label>
                <Input
                  id="address"
                  value={storeSettings.address}
                  onChange={handleSettingsChange}
                  name="address"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="operatingHours">Operating Hours</Label>
                  <Input
                    id="operatingHours"
                    value={storeSettings.operatingHours}
                    onChange={handleSettingsChange}
                    name="operatingHours"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="deliveryRadius">Delivery Radius (km): {storeSettings.deliveryRadius}</Label>
                  <div className="p-3 sm:p-4 bg-white border border-[#2b3939]/20 rounded-lg shadow-sm">
                    <div className="flex items-center justify-between mb-2 sm:mb-3">
                      <span className="text-xs sm:text-sm font-medium text-[#2b3939]">
                        {storeSettings.deliveryRadius === 0 ? "Disabled" : `Current: ${storeSettings.deliveryRadius} km`}
                      </span>
                      <Badge
                        className={`text-xs py-0.5 px-2 sm:text-sm sm:py-1 sm:px-3 ${
                          storeSettings.deliveryRadius === 0
                            ? "bg-rose-500 text-white"
                            : storeSettings.deliveryRadius > 5
                              ? "bg-[#2b3939] text-white"
                              : "bg-[#fdd6fd] text-[#060808]"
                        }`}
                      >
                        {storeSettings.deliveryRadius === 0
                          ? "Disabled"
                          : storeSettings.deliveryRadius > 5
                            ? "Extended"
                            : "Limited"}
                      </Badge>
                    </div>
                    <div className="flex items-center">
                      <Input
                        id="deliveryRadius"
                        type="range"
                        min="0"
                        max="20"
                        step="1"
                        value={storeSettings.deliveryRadius}
                        onChange={handleSettingsChange}
                        name="deliveryRadius"
                        className="w-full accent-[#2b3939]"
                      />
                    </div>
                    <div className="h-2 w-full bg-[#f8f6f0] rounded-full mt-2 sm:mt-3 overflow-hidden">
                      <div
                        className={`h-2 ${
                          storeSettings.deliveryRadius === 0
                            ? "bg-rose-500"
                            : storeSettings.deliveryRadius > 5
                              ? "bg-[#2b3939]"
                              : "bg-[#fdd6fd]"
                        }`}
                        style={{ width: `${(storeSettings.deliveryRadius / 20) * 100}%` }}
                      ></div>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      {storeSettings.deliveryRadius === 0
                        ? "Delivery service is disabled. Map and orders will be hidden."
                        : `Offering delivery within ${storeSettings.deliveryRadius} km radius`}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Profile */}
          <Card>
            <CardHeader>
              <CardTitle>Store Owner Profile</CardTitle>
              <CardDescription>Manage your account details</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-center">
                <Avatar className="h-24 w-24">
                  <AvatarImage src="" />
                  <AvatarFallback className="text-xl">
                    {user?.fullName ? user.fullName.charAt(0) : "S"}
                  </AvatarFallback>
                </Avatar>
              </div>

              <div className="space-y-2">
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
                  value={user?.fullName || "Store Owner"}
                  readOnly
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="userEmail">Email Address</Label>
                <Input
                  id="userEmail"
                  value={
                    user?.emailAddresses?.[0]?.emailAddress ||
                    "store@mayabazzar.com"
                  }
                  readOnly
                />
              </div>

              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setPasswordForm({
                    currentPassword: "",
                    newPassword: "",
                    confirmPassword: "",
                  });
                  setShowPasswordModal(true);
                }}
              >
                Change Password
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Application Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Application Settings</CardTitle>
            <CardDescription>
              Configure your dashboard preferences
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="notifications">Push Notifications</Label>
                    <p className="text-sm text-muted-foreground">
                      Receive notifications for new orders and updates
                    </p>
                  </div>
                  <Switch
                    id="notifications"
                    checked={storeSettings.notifications}
                    onCheckedChange={(checked) =>
                      setStoreSettings((prev) => ({
                        ...prev,
                        notifications: checked,
                      }))
                    }
                    name="notifications"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="autoAccept">Auto-Accept Orders</Label>
                    <p className="text-sm text-muted-foreground">
                      Automatically accept new orders when inventory is
                      available
                    </p>
                  </div>
                  <Switch
                    id="autoAccept"
                    checked={storeSettings.autoAccept}
                    onCheckedChange={(checked) =>
                      setStoreSettings((prev) => ({
                        ...prev,
                        autoAccept: checked,
                      }))
                    }
                    name="autoAccept"
                  />
                </div>

                {/* Light theme only - dark mode removed */}
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Default Dashboard View</Label>
                  <Select defaultValue="dashboard">
                    <SelectTrigger>
                      <SelectValue placeholder="Select default view" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dashboard">Main Dashboard</SelectItem>
                      <SelectItem value="inventory">
                        Inventory Management
                      </SelectItem>
                      <SelectItem value="settings">Settings</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Currency Format</Label>
                  <Select defaultValue="inr">
                    <SelectTrigger>
                      <SelectValue placeholder="Select currency format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="inr">Indian Rupee (₹)</SelectItem>
                      <SelectItem value="usd">US Dollar ($)</SelectItem>
                      <SelectItem value="eur">Euro (€)</SelectItem>
                      <SelectItem value="gbp">British Pound (£)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Date Format</Label>
                  <Select defaultValue="dd-mm-yyyy">
                    <SelectTrigger>
                      <SelectValue placeholder="Select date format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dd-mm-yyyy">DD-MM-YYYY</SelectItem>
                      <SelectItem value="mm-dd-yyyy">MM-DD-YYYY</SelectItem>
                      <SelectItem value="yyyy-mm-dd">YYYY-MM-DD</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <Separator />

            <div className="space-y-4">
              <h3 className="text-lg font-medium">Data Management</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Button variant="outline" className="w-full">
                    Export Store Data
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    Download all store data in CSV format
                  </p>
                </div>
                <div className="space-y-2">
                  <Button variant="outline" className="w-full">
                    Backup Settings
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    Create a backup of your current store settings
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Developer Settings */}
        <Card>
          <CardHeader>
            <CardTitle>Developer Settings</CardTitle>
            <CardDescription>Advanced configuration options</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label>API Access Token</Label>
                <div className="flex">
                  <Input value="••••••••••••••••••••••••••••••" readOnly />
                  <Button variant="outline" className="ml-2">
                    Copy
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Use this token to access the MayaBazzar API
                </p>
              </div>
              <div className="space-y-2">
                <Label>Webhook URL</Label>
                <Input placeholder="https://your-service.com/webhook" />
                <p className="text-xs text-muted-foreground">
                  Receive real-time updates about store events
                </p>
              </div>
            </div>

            <div className="mt-6">
              <h3 className="text-sm font-medium mb-2">Integration Status</h3>
              <div className="space-y-2">
                <div className="flex justify-between items-center p-2 border rounded-md">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={theme.secondaryText}>
                      Active
                    </Badge>
                    <span>Payment Gateway Integration</span>
                  </div>
                  <Button variant="ghost" size="sm">
                    Configure
                  </Button>
                </div>
                <div className="flex justify-between items-center p-2 border rounded-md">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={theme.secondaryText}>
                      Active
                    </Badge>
                    <span>Inventory Sync</span>
                  </div>
                  <Button variant="ghost" size="sm">
                    Configure
                  </Button>
                </div>
                <div className="flex justify-between items-center p-2 border rounded-md">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={theme.accentText}>
                      Inactive
                    </Badge>
                    <span>Email Marketing Integration</span>
                  </div>
                  <Button variant="ghost" size="sm">
                    Enable
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  };

  // Main render function - renders the appropriate content based on activeTab
  const renderMainContent = () => {
    switch (activeTab) {
      case "dashboard":
        return renderDashboardContent();
      case "inventory":
        return renderInventoryContent();
      case "settings":
        return renderSettingsContent();
      default:
        return renderDashboardContent();
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f6f0] text-[#060808] font-['Satoshi',sans-serif]">
      {/* Header */}
      <header className="p-2 sm:p-4 bg-white shadow-md sticky top-0 z-40">
        <div className="flex justify-between items-center">
          <div className="flex items-center">
            <Button
              variant="ghost"
              size="icon"
              className="mr-1 sm:mr-2 h-8 w-8 sm:h-10 sm:w-10"
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5 sm:h-6 sm:w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </Button>
            <h1 className="text-lg sm:text-2xl font-bold text-[#2b3939] flex items-center truncate">
              <span className="mr-1 sm:mr-2">🏪</span>
              <span className="truncate max-w-[180px] sm:max-w-full">
                {storeName}
              </span>
            </h1>
          </div>
          <div className="flex items-center space-x-2 sm:space-x-3">
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowNotificationPanel(!showNotificationPanel)}
                className="relative h-8 w-8 sm:h-10 sm:w-10"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-4 w-4 sm:h-5 sm:w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                  />
                </svg>
                {notificationCount > 0 && (
                  <span className="absolute top-0 right-0 bg-red-500 text-white text-xs rounded-full w-4 h-4 sm:w-5 sm:h-5 flex items-center justify-center">
                    {notificationCount}
                  </span>
                )}
              </Button>

              {showNotificationPanel && (
                <Card className="absolute right-0 mt-2 w-72 sm:w-80 z-50">
                  <CardHeader className="pb-2 sm:pb-3">
                    <div className="flex justify-between items-center">
                      <CardTitle className="text-sm sm:text-base">
                        Notifications
                      </CardTitle>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={markAllNotificationsAsRead}
                        className="h-7 text-xs sm:text-sm py-1 px-2"
                      >
                        Mark all read
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="max-h-60 sm:max-h-72 overflow-y-auto p-0">
                    {systemNotifications.length > 0 ? (
                      <div>
                        {systemNotifications.map((notification) => (
                          <div
                            key={notification.id}
                            className={`p-3 sm:p-4 ${
                              notification.read ? "" : "bg-[#f8f6f0]"
                            } hover:bg-[#f0ede7] border-b ${theme.border}`}
                          >
                            <div className="flex items-start">
                              <div
                                className={`mt-1 mr-2 sm:mr-3 p-1.5 sm:p-2 rounded-full ${
                                  notification.type === "maintenance"
                                    ? "bg-rose-500"
                                    : notification.type === "weather"
                                      ? "bg-amber-500"
                                      : notification.type === "system"
                                        ? "bg-orange-500"
                                        : "bg-green-500"
                                } text-white text-xs`}
                              >
                                {notification.type === "maintenance" && "🔧"}
                                {notification.type === "weather" && "🌤️"}
                                {notification.type === "system" && "🖥️"}
                                {notification.type === "order" && "📦"}
                              </div>
                              <div>
                                <h4
                                  className={`font-medium text-xs sm:text-sm ${
                                    notification.priority === "high"
                                      ? "text-rose-500"
                                      : ""
                                  }`}
                                >
                                  {notification.title}
                                </h4>
                                <p className="text-xs text-muted-foreground">
                                  {notification.message}
                                </p>
                                <p className="text-xs mt-1 text-muted-foreground">
                                  {notification.time}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 text-center text-muted-foreground">
                        <p className="text-xs sm:text-sm">No notifications</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
            <div className="flex items-center space-x-1 sm:space-x-2">
              <Avatar className="h-7 w-7 sm:h-9 sm:w-9">
                <AvatarImage src="" />
                <AvatarFallback className="bg-orange-500 text-white text-xs sm:text-sm">
                  {user?.fullName ? user.fullName.charAt(0) : "S"}
                </AvatarFallback>
              </Avatar>
              <div className="hidden md:block">
                <p className="text-xs sm:text-sm font-medium">
                  {user?.fullName || "Saif"}
                </p>
                <p className="text-xs text-muted-foreground">Store Owner</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content with Sidebar */}
      <div className="flex relative">
        {/* Sidebar */}
        <div
          className={`${
            isSidebarOpen ? "w-48 sm:w-64" : "w-0 md:w-12 lg:w-16"
          } transition-all duration-300 bg-[#f8f6f0] min-h-[calc(100vh-56px)] sm:min-h-[calc(100vh-64px)] shadow-lg ${
            isMobile && !isSidebarOpen ? "hidden" : ""
          }`}
        >
          {isSidebarOpen ? (
            renderSidebarContent()
          ) : (
            <div className="p-2 sm:p-4 space-y-2 hidden md:block">
              <Button
                variant={activeTab === "dashboard" ? "default" : "ghost"}
                className="w-full p-2 sm:p-3 justify-center"
                onClick={() => setActiveTab("dashboard")}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
                  />
                </svg>
              </Button>

              <Button
                variant={activeTab === "inventory" ? "default" : "ghost"}
                className="w-full p-2 sm:p-3 justify-center"
                onClick={() => setActiveTab("inventory")}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                  />
                </svg>
              </Button>

              <Button
                variant={activeTab === "settings" ? "default" : "ghost"}
                className="w-full p-2 sm:p-3 justify-center"
                onClick={() => setActiveTab("settings")}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                </svg>
              </Button>

              <Separator className="my-3 sm:my-4" />

              <Button
                variant="destructive"
                className="w-full p-2 sm:p-3 justify-center bg-[#fdd6fd] text-[#060808] hover:bg-[#f9c0f9]"
                onClick={async () => {
                  try {
                    await signOut();
                    navigate("/login");
                  } catch (err) {
                    console.error(err);
                  }
                }}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5 sm:h-6 sm:w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                  />
                </svg>
              </Button>
            </div>
          )}
        </div>

        {/* Main Content */}
        <div className={`flex-1 p-3 sm:p-6`}>{renderMainContent()}</div>
      </div>

      {/* Order Details Dialog */}
      <Dialog open={showOrderDetails} onOpenChange={setShowOrderDetails}>
        <DialogContent className="sm:max-w-[600px] bg-white">
          <DialogHeader>
            <DialogTitle>Order #{selectedOrder?.id} Details</DialogTitle>
          </DialogHeader>
          {selectedOrder && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h3 className="font-medium mb-2 text-sm">Order Information</h3>
                <Card className="p-4">
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">
                        Status
                      </span>
                      <Badge
                        className={getStatusBadgeColor(selectedOrder.status)}
                      >
                        {selectedOrder.status}
                      </Badge>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Type
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.type}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Priority
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.priority}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Quantity
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.quantity}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Distance
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.distance}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Points
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.price} units
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Created At
                      </span>
                      <p className="font-medium text-sm">
                        {new Date(selectedOrder.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">ETA</span>
                      <p className="font-medium text-sm">{selectedOrder.eta}</p>
                    </div>
                  </div>
                </Card>
              </div>

              <div>
                <h3 className="font-medium mb-2 text-sm">
                  Customer Information
                </h3>
                <Card className="p-4">
                  <div className="space-y-2">
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Name
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.customer}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Phone
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.customerPhone || "N/A"}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Address
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.address || "N/A"}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Special Instructions
                      </span>
                      <p className="font-medium text-sm">
                        {selectedOrder.specialInstructions || "None"}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Location
                      </span>
                      <p className="font-medium text-xs">
                        Lat: {selectedOrder.location[0].toFixed(6)}, Long:{" "}
                        {selectedOrder.location[1].toFixed(6)}
                      </p>
                    </div>
                  </div>
                </Card>

                <div className="mt-4 h-40">
                  <MapContainer
                    center={selectedOrder.location}
                    zoom={15}
                    style={{ height: "100%", width: "100%" }}
                    zoomControl={!isMobile}
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <Marker position={centerPosition}>
                      <Popup>Your Store</Popup>
                    </Marker>
                    <Marker
                      position={selectedOrder.location}
                      icon={customerIcon}
                    >
                      <Popup>
                        <div className="text-black text-sm">
                          <p className="font-bold">Delivery Destination</p>
                          <p>Customer: {selectedOrder.customer}</p>
                          <p>Address: {selectedOrder.address || "N/A"}</p>
                        </div>
                      </Popup>
                    </Marker>
                    <Polyline
                      positions={[centerPosition, selectedOrder.location]}
                      pathOptions={{
                        color:
                          selectedOrder.priority === "High"
                            ? "#f43f5e" // rose-500
                            : selectedOrder.priority === "Medium"
                              ? "#f97316" // orange-500
                              : "#16a34a", // green-600
                        weight:
                          selectedOrder.priority === "High"
                            ? 4
                            : selectedOrder.priority === "Medium"
                              ? 3
                              : 2,
                        dashArray:
                          selectedOrder.priority === "High" ? "" : "5,10",
                      }}
                    />
                  </MapContainer>
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setShowOrderDetails(false)}
            >
              Close
            </Button>

            {selectedOrder?.status === "Pending" && (
              <>
                <Button
                  className={theme.secondary}
                  onClick={() => {
                    handleAccept(selectedOrder.id);
                    setShowOrderDetails(false);
                  }}
                  disabled={availableProducts <= 0}
                >
                  Accept Order
                </Button>
                <Button
                  variant="outline"
                  className={theme.accentText}
                  onClick={() => {
                    handleReject(selectedOrder.id);
                    setShowOrderDetails(false);
                  }}
                >
                  Reject Order
                </Button>
              </>
            )}

            {selectedOrder?.status === "Accepted" && (
              <Button
                className={theme.warning}
                onClick={() => {
                  handleComplete(selectedOrder.id);
                  setShowOrderDetails(false);
                }}
              >
                Mark as Completed
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Location Details Dialog */}
      <Dialog open={showLocationDetails} onOpenChange={setShowLocationDetails}>
        <DialogContent className="sm:max-w-[600px] bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center">
              {selectedLocation?.type === "marketplace" && (
                <span className="mr-2">🛍️</span>
              )}
              {selectedLocation?.type === "service" && (
                <span className="mr-2">🔧</span>
              )}
              {selectedLocation?.type === "retail" && (
                <span className="mr-2">🏪</span>
              )}
              {selectedLocation?.type === "entrepreneur" && (
                <span className="mr-2">🚀</span>
              )}
              {selectedLocation?.type === "research" && (
                <span className="mr-2">🔬</span>
              )}
              {selectedLocation?.type === "hub" && (
                <span className="mr-2">📦</span>
              )}
              {selectedLocation?.type === "supplier" && (
                <span className="mr-2">🏭</span>
              )}
              {selectedLocation?.name}
            </DialogTitle>
          </DialogHeader>
          {selectedLocation && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Card className="p-4">
                  <h3 className="font-medium mb-2 text-sm">
                    Basic Information
                  </h3>
                  <div className="space-y-2">
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Type
                      </span>
                      <p className="font-medium text-sm capitalize">
                        {selectedLocation.type}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Description
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.description}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Address
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.address}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Contact Person
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.contactPerson}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Phone
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.phone}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Operating Hours
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.operatingHours}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Staff
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.staff} employees
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">
                        Established
                      </span>
                      <p className="font-medium text-sm">
                        {selectedLocation.establishedYear}
                      </p>
                    </div>
                  </div>

                  {/* Special Fields based on location type */}
                  {selectedLocation.type === "entrepreneur" && (
                    <div className="mt-4">
                      <h3
                        className={`font-medium mb-2 text-sm ${theme.accentText}`}
                      >
                        Business Partner Details
                      </h3>
                      <div className="space-y-2">
                        {selectedLocation.startups && (
                          <div>
                            <span className="text-sm text-muted-foreground">
                              Startups Incubated
                            </span>
                            <p className="font-medium text-sm">
                              {selectedLocation.startups}
                            </p>
                          </div>
                        )}
                        {selectedLocation.fundingRaised && (
                          <div>
                            <span className="text-sm text-muted-foreground">
                              Funding Raised
                            </span>
                            <p className="font-medium text-sm">
                              {selectedLocation.fundingRaised}
                            </p>
                          </div>
                        )}
                        {selectedLocation.successStories && (
                          <div>
                            <span className="text-sm text-muted-foreground">
                              Success Stories
                            </span>
                            <p className="font-medium text-sm">
                              {selectedLocation.successStories.join(", ")}
                            </p>
                          </div>
                        )}
                        {selectedLocation.studentsEnrolled && (
                          <div>
                            <span className="text-sm text-muted-foreground">
                              Trainees Enrolled
                            </span>
                            <p className="font-medium text-sm">
                              {selectedLocation.studentsEnrolled}
                            </p>
                          </div>
                        )}
                        {selectedLocation.specialization && (
                          <div>
                            <span className="text-sm text-muted-foreground">
                              Specialization
                            </span>
                            <p className="font-medium text-sm">
                              {selectedLocation.specialization}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {selectedLocation.type === "research" && (
                    <div className="mt-4">
                      <h3
                        className={`font-medium mb-2 text-sm ${theme.warningText}`}
                      >
                        Research Metrics
                      </h3>
                      <div className="space-y-2">
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Current Projects
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.currentProjects}
                          </p>
                        </div>
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Publications
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.publications}
                          </p>
                        </div>
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Patents
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.patents}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedLocation.type === "supplier" && (
                    <div className="mt-4">
                      <h3 className="font-medium mb-2 text-sm">
                        Supplier Details
                      </h3>
                      <div className="space-y-2">
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Production Capacity
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.productionCapacity}
                          </p>
                        </div>
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Models
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.models}
                          </p>
                        </div>
                        <div>
                          <span className="text-sm text-muted-foreground">
                            Export Markets
                          </span>
                          <p className="font-medium text-sm">
                            {selectedLocation.exportMarkets.join(", ")}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </Card>
              </div>

              <div className="space-y-4">
                <Card className="p-4">
                  <h3 className="font-medium mb-2 text-sm">Capabilities</h3>
                  <ul className="space-y-1">
                    {selectedLocation.capabilities.map((capability, index) => (
                      <li key={index} className="flex items-center text-sm">
                        <span className={`mr-2 ${theme.primaryText}`}>✓</span>
                        <span>{capability}</span>
                      </li>
                    ))}
                  </ul>
                </Card>

                <div className="h-40">
                  <MapContainer
                    center={selectedLocation.location}
                    zoom={15}
                    style={{ height: "100%", width: "100%" }}
                    zoomControl={!isMobile}
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <Marker position={centerPosition}>
                      <Popup>Your Store</Popup>
                    </Marker>
                    <Marker
                      position={selectedLocation.location}
                      icon={selectedLocation.icon}
                    >
                      <Popup>
                        <div className="text-black text-sm">
                          <p className="font-bold">{selectedLocation.name}</p>
                          <p>{selectedLocation.description}</p>
                          <p className="text-xs mt-1">
                            {selectedLocation.address}
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                    <Polyline
                      positions={[centerPosition, selectedLocation.location]}
                      pathOptions={{
                        color: "#f97316", // orange-500
                        weight: 3,
                        dashArray: "5,10",
                      }}
                    />
                  </MapContainer>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button size="sm">Schedule Meeting</Button>
                  <Button size="sm" variant="outline">
                    Call {selectedLocation.contactPerson.split(" ")[0]}
                  </Button>
                  {selectedLocation.type === "entrepreneur" && (
                    <Button size="sm" className={theme.warning}>
                      Partnership Opportunities
                    </Button>
                  )}
                  {selectedLocation.type === "service" && (
                    <Button size="sm" className={theme.accent}>
                      Schedule Maintenance
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowLocationDetails(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Business Partner Modal */}
      <Dialog open={showPartnerModal} onOpenChange={setShowPartnerModal}>
        <DialogContent className="sm:max-w-[900px] max-h-[90vh] overflow-y-auto bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center">
              <span className="mr-2">🚀</span>
              Retail Business Partners
            </DialogTitle>
            <DialogDescription>
              Connect with partners in your retail ecosystem
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <h3 className={`font-medium mb-2 text-sm ${theme.accentText}`}>
                Innovation Partners
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                Connect with these entrepreneurs to explore collaboration
                opportunities and grow your store business.
              </p>
              <ScrollArea className="h-96">
                <div className="space-y-2">
                  {entrepreneurs.map((entrepreneur) => (
                    <Card
                      key={entrepreneur.id}
                      className="p-3 cursor-pointer hover:bg-accent transition-colors"
                      onClick={() => {
                        setSelectedLocation(entrepreneur);
                        setShowPartnerModal(false);
                        setShowLocationDetails(true);
                      }}
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-medium text-sm">
                            {entrepreneur.name}
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            {entrepreneur.description}
                          </p>
                        </div>
                        <div className="p-2 rounded-full bg-rose-500 text-white text-xs">
                          🚀
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        <span>Staff: {entrepreneur.staff}</span>
                        <span className="mx-1">•</span>
                        <span>Est. {entrepreneur.establishedYear}</span>
                      </div>
                      <div className="mt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs h-7 w-full"
                        >
                          View Details
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            </div>

            <div className="md:col-span-2 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4">
                  <div className="flex items-center mb-2">
                    <div className="p-2 rounded-full bg-orange-500 text-white mr-2 text-xs">
                      💡
                    </div>
                    <h4 className="font-medium text-sm">Innovation Hubs</h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    These centers foster new retail technologies and
                    applications through research, incubation, and testing
                    facilities.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Badge variant="outline" className="text-xs">
                      LocalEats
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      FreshGoods
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      UrbanMarket
                    </Badge>
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center mb-2">
                    <div className="p-2 rounded-full bg-green-500 text-white mr-2 text-xs">
                      🍃
                    </div>
                    <h4 className="font-medium text-sm">
                      Sustainable Solutions
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Partners developing eco-friendly retail solutions, including
                    organic products and recycled packaging.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Badge variant="outline" className="text-xs">
                      EcoStore
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      GreenPackage
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      LocalHarvest
                    </Badge>
                  </div>
                </Card>
              </div>

              <Card className="p-4">
                <h4 className="font-medium mb-2 text-sm">
                  Upcoming Retailer Events
                </h4>
                <Table>
                  <TableBody>
                    <TableRow>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">
                            Local Market Summit
                          </p>
                          <p className="text-xs text-muted-foreground">
                            May 10-12, 2025 • Tirupati Convention Center
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm">
                          Register
                        </Button>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">
                            Retail Business Pitch Competition
                          </p>
                          <p className="text-xs text-muted-foreground">
                            June 5, 2025 • RetailVision Innovations HQ
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm">
                          Register
                        </Button>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">
                            Retail Technology Workshop
                          </p>
                          <p className="text-xs text-muted-foreground">
                            July 15, 2025 • Retail Academy
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm">
                          Register
                        </Button>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </Card>

              <Card className="p-4">
                <h4 className="font-medium mb-2 text-sm">
                  Partnership Opportunities
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <Card className="p-3 text-center bg-[#f8f6f0]">
                    <p className="font-medium text-sm">Product Collaboration</p>
                    <p className={`text-xs mt-1 ${theme.primaryText}`}>
                      Joint product development
                    </p>
                  </Card>
                  <Card className="p-3 text-center bg-[#fdd6fd]/40">
                    <p className="font-medium text-sm">Staff Training</p>
                    <p className={`text-xs mt-1 ${theme.secondaryText}`}>
                      Skill development program
                    </p>
                  </Card>
                  <Card className="p-3 text-center bg-[#bce5ff]/40">
                    <p className="font-medium text-sm">
                      Technology Integration
                    </p>
                    <p className={`text-xs mt-1 ${theme.warningText}`}>
                      Access partner innovations
                    </p>
                  </Card>
                  <Card className="p-3 text-center bg-[#f8f6f0]">
                    <p className="font-medium text-sm">Business Investment</p>
                    <p className={`text-xs mt-1 ${theme.accentText}`}>
                      Fund promising ventures
                    </p>
                  </Card>
                </div>
              </Card>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowPartnerModal(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Password Modal */}
      <Dialog open={showPasswordModal} onOpenChange={setShowPasswordModal}>
        <DialogContent className="sm:max-w-[400px] bg-white">
          <DialogHeader className="border-b border-[#2b3939]/10 pb-4">
            <DialogTitle className="text-[#2b3939]">
              Change Password
            </DialogTitle>
            <DialogDescription className="text-[#2b3939]/70">
              Update your password to secure your account
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {passwordError && (
              <div className="bg-rose-50 text-rose-600 p-3 rounded-md text-sm border border-rose-200 mb-4">
                {passwordError}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="currentPassword" className="text-[#2b3939]">
                Current Password
              </Label>
              <Input
                id="currentPassword"
                name="currentPassword"
                type="password"
                value={passwordForm.currentPassword}
                onChange={handlePasswordChange}
                className="border-[#2b3939]/20"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="newPassword" className="text-[#2b3939]">
                New Password
              </Label>
              <Input
                id="newPassword"
                name="newPassword"
                type="password"
                value={passwordForm.newPassword}
                onChange={handlePasswordChange}
                className="border-[#2b3939]/20"
              />
              <p className="text-xs text-[#2b3939]/70">
                Password must be at least 8 characters long
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword" className="text-[#2b3939]">
                Confirm New Password
              </Label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                value={passwordForm.confirmPassword}
                onChange={handlePasswordChange}
                className="border-[#2b3939]/20"
              />
            </div>
          </div>

          <DialogFooter className="pt-4 border-t border-[#2b3939]/10">
            <Button
              variant="outline"
              onClick={() => setShowPasswordModal(false)}
              className="border-[#2b3939]/20"
            >
              Cancel
            </Button>
            <Button
              onClick={handlePasswordSubmit}
              className="bg-[#2b3939] hover:bg-[#1e2a2a] text-white px-6"
            >
              Update Password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Product Modal */}
      <Dialog open={showAddProductModal} onOpenChange={setShowAddProductModal}>
        <DialogContent className="sm:max-w-[700px] md:max-w-[700px] bg-[#f8f6f0]">
          <DialogHeader className="border-b border-[#2b3939]/10 pb-4">
            <DialogTitle className="text-[#2b3939] font-['Satoshi',sans-serif] text-2xl font-bold">
              Add New Product
            </DialogTitle>
            <DialogDescription className="text-[#2b3939]/70 text-base">
              Add a new product to your inventory
            </DialogDescription>
          </DialogHeader>

          <Tabs defaultValue="basic" className="mt-2">
            <TabsList className="grid w-full grid-cols-3 mb-4">
              <TabsTrigger
                value="basic"
                className="font-['Satoshi',sans-serif] text-sm sm:text-base py-2 sm:py-3"
              >
                Basic Info
              </TabsTrigger>
              <TabsTrigger
                value="details"
                className="font-['Satoshi',sans-serif] text-sm sm:text-base py-2 sm:py-3"
              >
                Details
              </TabsTrigger>
              <TabsTrigger
                value="storage"
                className="font-['Satoshi',sans-serif] text-sm sm:text-base py-2 sm:py-3"
              >
                Storage & Display
              </TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="p-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                <div className="space-y-3 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label
                      htmlFor="name"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                    >
                      Product Name <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="name"
                      name="name"
                      value={newProduct.name}
                      onChange={handleProductFormChange}
                      placeholder="Fresh Apples"
                      className="border-[#2b3939]/20 bg-white focus:border-[#bce5ff] focus:ring-[#bce5ff] h-9 sm:h-10"
                    />
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <Label
                      htmlFor="category"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                    >
                      Category <span className="text-rose-500">*</span>
                    </Label>
                    <Select
                      value={newProduct.category}
                      onValueChange={(value) =>
                        setNewProduct((prev) => ({ ...prev, category: value }))
                      }
                    >
                      <SelectTrigger className="border-[#2b3939]/20 bg-white focus:ring-[#bce5ff] h-9 sm:h-10">
                        <SelectValue placeholder="Select a category" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Produce">Produce</SelectItem>
                        <SelectItem value="Dairy">Dairy</SelectItem>
                        <SelectItem value="Bakery">Bakery</SelectItem>
                        <SelectItem value="Beverages">Beverages</SelectItem>
                        <SelectItem value="Confectionery">
                          Confectionery
                        </SelectItem>
                        <SelectItem value="Grains">Grains</SelectItem>
                        <SelectItem value="Oils">Oils</SelectItem>
                        <SelectItem value="Sweeteners">Sweeteners</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <Label
                      htmlFor="description"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                    >
                      Description
                    </Label>
                    <Textarea
                      id="description"
                      name="description"
                      value={newProduct.description}
                      onChange={handleProductFormChange}
                      placeholder="Brief description of the product"
                      className="min-h-[70px] sm:min-h-[80px] border-[#2b3939]/20 bg-white focus:border-[#bce5ff] focus:ring-[#bce5ff]"
                    />
                  </div>
                </div>

                <div className="space-y-3 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label
                      htmlFor="price"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                    >
                      Price (₹) <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="price"
                      name="price"
                      value={newProduct.price}
                      onChange={handleProductFormChange}
                      placeholder="120"
                      className="border-[#2b3939]/20 bg-white focus:border-[#bce5ff] focus:ring-[#bce5ff] h-9 sm:h-10"
                    />
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <Label
                      htmlFor="supplier"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                    >
                      Supplier
                    </Label>
                    <Select
                      value={newProduct.supplier}
                      onValueChange={(value) =>
                        setNewProduct((prev) => ({ ...prev, supplier: value }))
                      }
                    >
                      <SelectTrigger className="border-[#2b3939]/20 bg-white focus:ring-[#bce5ff] h-9 sm:h-10">
                        <SelectValue placeholder="Select a supplier" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Local Farms Co.">
                          Local Farms Co.
                        </SelectItem>
                        <SelectItem value="Green Dairy">Green Dairy</SelectItem>
                        <SelectItem value="City Bakers">City Bakers</SelectItem>
                        <SelectItem value="Mountain Brew Co.">
                          Mountain Brew Co.
                        </SelectItem>
                        <SelectItem value="Sweet Delights">
                          Sweet Delights
                        </SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <Label
                      htmlFor="barcode"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                    >
                      Barcode
                    </Label>
                    <Input
                      id="barcode"
                      name="barcode"
                      value={newProduct.barcode}
                      onChange={handleProductFormChange}
                      placeholder="Enter barcode or leave empty"
                      className="border-[#2b3939]/20 bg-white focus:border-[#bce5ff] focus:ring-[#bce5ff] h-9 sm:h-10"
                    />
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="details" className="p-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                <div className="space-y-3 sm:space-y-4">
                  <div className="space-y-2">
                    <Label
                      htmlFor="stockLevel"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium text-[#2b3939]"
                    >
                      Initial Stock Level (%)
                    </Label>
                    <div className="p-3 sm:p-4 bg-white border border-[#2b3939]/20 rounded-lg shadow-sm">
                      <div className="flex items-center justify-between mb-2 sm:mb-3">
                        <span className="text-xs sm:text-sm font-medium text-[#2b3939]">
                          Current: {newProduct.stockLevel}%
                        </span>
                        <Badge
                          className={`text-xs py-0.5 px-2 sm:text-sm sm:py-1 sm:px-3 ${
                            parseInt(newProduct.stockLevel) > 50
                              ? "bg-[#2b3939] text-white"
                              : parseInt(newProduct.stockLevel) > 20
                                ? "bg-[#fdd6fd] text-[#060808]"
                                : "bg-rose-500 text-white"
                          }`}
                        >
                          {parseInt(newProduct.stockLevel) > 50
                            ? "In Stock"
                            : parseInt(newProduct.stockLevel) > 20
                              ? "Low Stock"
                              : "Out of Stock"}
                        </Badge>
                      </div>
                      <div className="flex items-center">
                        <Input
                          id="stockLevel"
                          name="stockLevel"
                          type="range"
                          min="0"
                          max="100"
                          step="5"
                          value={newProduct.stockLevel}
                          onChange={handleProductFormChange}
                          className="w-full accent-[#2b3939]"
                        />
                      </div>
                      <div className="h-2 w-full bg-[#f8f6f0] rounded-full mt-2 sm:mt-3 overflow-hidden">
                        <div
                          className={`h-2 ${
                            parseInt(newProduct.stockLevel) > 50
                              ? "bg-[#2b3939]"
                              : parseInt(newProduct.stockLevel) > 20
                                ? "bg-[#fdd6fd]"
                                : "bg-rose-500"
                          }`}
                          style={{ width: `${newProduct.stockLevel}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1 sm:space-y-2">
                    <Label
                      htmlFor="weight"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                    >
                      Weight
                    </Label>
                    <div className="flex space-x-2">
                      <Input
                        id="weight"
                        name="weight"
                        value={newProduct.weight}
                        onChange={handleProductFormChange}
                        placeholder="500"
                        className="flex-grow border-[#2b3939]/20 bg-white focus:border-[#bce5ff] focus:ring-[#bce5ff] h-9 sm:h-10"
                      />
                      <Select
                        value={newProduct.weightUnit}
                        onValueChange={(value) =>
                          setNewProduct((prev) => ({
                            ...prev,
                            weightUnit: value,
                          }))
                        }
                      >
                        <SelectTrigger className="w-16 sm:w-24 border-[#2b3939]/20 bg-white focus:ring-[#bce5ff] h-9 sm:h-10">
                          <SelectValue placeholder="Unit" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="g">g</SelectItem>
                          <SelectItem value="kg">kg</SelectItem>
                          <SelectItem value="ml">ml</SelectItem>
                          <SelectItem value="L">L</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label
                      htmlFor="shelfLife"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                    >
                      Shelf Life
                    </Label>
                    <Input
                      id="shelfLife"
                      name="shelfLife"
                      value={newProduct.shelfLife}
                      onChange={handleProductFormChange}
                      placeholder="14 days"
                      className="border-[#2b3939]/20 bg-white focus:border-[#bce5ff] focus:ring-[#bce5ff] h-9 sm:h-10"
                    />
                  </div>

                  <div className="pt-2 sm:pt-4">
                    <Label className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium mb-2 sm:mb-3 block">
                      Status
                    </Label>
                    <div className="grid grid-cols-3 gap-1 sm:gap-2">
                      <Badge className="py-1 sm:py-2 justify-center bg-[#2b3939] text-xs sm:text-sm">
                        In Stock
                      </Badge>
                      <Badge className="py-1 sm:py-2 justify-center bg-[#fdd6fd] text-[#060808] text-xs sm:text-sm">
                        Low Stock
                      </Badge>
                      <Badge className="py-1 sm:py-2 justify-center bg-rose-100 text-rose-600 text-xs sm:text-sm">
                        Out of Stock
                      </Badge>
                    </div>
                    <p className="text-xs text-[#2b3939]/70 mt-2">
                      Status is automatically set based on stock level
                    </p>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="storage" className="p-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                <div className="space-y-3 sm:space-y-4">
                  <div className="space-y-1 sm:space-y-2">
                    <Label
                      htmlFor="storageInstructions"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                    >
                      Storage Instructions
                    </Label>
                    <Textarea
                      id="storageInstructions"
                      name="storageInstructions"
                      value={newProduct.storageInstructions}
                      onChange={handleProductFormChange}
                      placeholder="Store in a cool, dry place"
                      className="min-h-[70px] sm:min-h-[80px] border-[#2b3939]/20 bg-white focus:border-[#bce5ff] focus:ring-[#bce5ff]"
                    />
                  </div>

                  <div className="flex items-center space-x-2 pt-1 sm:pt-2">
                    <Switch
                      id="featured"
                      checked={newProduct.featured}
                      onCheckedChange={(checked) =>
                        setNewProduct((prev) => ({
                          ...prev,
                          featured: checked,
                        }))
                      }
                      className="data-[state=checked]:bg-[#2b3939]"
                    />
                    <Label
                      htmlFor="featured"
                      className="font-['Satoshi',sans-serif] text-sm sm:text-base"
                    >
                      Feature this product on dashboard
                    </Label>
                  </div>
                </div>

                <div className="space-y-3 sm:space-y-4">
                  <div className="border rounded-md p-3 sm:p-4 bg-white border-[#2b3939]/20 shadow-sm">
                    <h3 className="font-['Satoshi',sans-serif] font-medium mb-2 text-sm sm:text-base text-[#2b3939]">
                      Product Preview
                    </h3>
                    <div className="bg-[#f8f6f0] rounded-md p-3 sm:p-4 text-[#060808] border border-[#2b3939]/10">
                      <div className="flex items-center space-x-2 sm:space-x-3">
                        <div className="text-2xl sm:text-3xl bg-white p-2 sm:p-3 rounded-lg shadow-sm">
                          {newProduct.category === "Produce"
                            ? "🥗"
                            : newProduct.category === "Dairy"
                              ? "🥛"
                              : newProduct.category === "Bakery"
                                ? "🍞"
                                : newProduct.category === "Beverages"
                                  ? "🧃"
                                  : newProduct.category === "Confectionery"
                                    ? "🍫"
                                    : newProduct.category === "Grains"
                                      ? "🌾"
                                      : newProduct.category === "Oils"
                                        ? "🫒"
                                        : newProduct.category === "Sweeteners"
                                          ? "🍯"
                                          : "📦"}
                        </div>
                        <div>
                          <h4 className="font-medium text-sm sm:text-base text-[#2b3939]">
                            {newProduct.name || "Product Name"}
                          </h4>
                          <p className="text-xs sm:text-sm text-[#2b3939]/70">
                            {newProduct.category || "Category"}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 sm:mt-4 bg-white p-2 sm:p-3 rounded-md border border-[#2b3939]/10">
                        <div className="flex justify-between items-center mb-1 sm:mb-2">
                          <p className="text-xs sm:text-sm font-medium text-[#2b3939]">
                            Price:
                          </p>
                          <p className="text-xs sm:text-sm font-bold">
                            {newProduct.price
                              ? `₹${newProduct.price}`
                              : "₹0.00"}
                          </p>
                        </div>
                        <div className="flex justify-between items-center">
                          <p className="text-xs sm:text-sm font-medium text-[#2b3939]">
                            Stock Level:
                          </p>
                          <p className="text-xs sm:text-sm font-bold">
                            {newProduct.stockLevel}%
                          </p>
                        </div>
                        {newProduct.featured && (
                          <Badge className="mt-2 sm:mt-3 bg-[#bce5ff] text-[#060808] hover:bg-[#a0d8ff] text-xs sm:text-sm">
                            Featured Product
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="pt-4 sm:pt-6 mt-3 sm:mt-4 border-t border-[#2b3939]/10 flex-col sm:flex-row space-y-2 sm:space-y-0 gap-2">
            <Button
              variant="outline"
              onClick={() => setShowAddProductModal(false)}
              className="w-full sm:w-auto border-[#2b3939]/20 text-[#2b3939] hover:bg-[#f8f6f0] hover:text-[#2b3939] text-sm sm:text-base py-2 h-9 sm:h-10"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddProduct}
              className="w-full sm:w-auto bg-[#2b3939] hover:bg-[#1e2a2a] text-white px-4 sm:px-8 py-2 sm:py-3 text-sm sm:text-base font-medium shadow-sm h-9 sm:h-10"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4 sm:h-5 sm:w-5 mr-1 sm:mr-2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                />
              </svg>
              Add Product
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Product Modal */}
      <Dialog open={showEditProductModal} onOpenChange={setShowEditProductModal}>
        <DialogContent className="sm:max-w-[700px] md:max-w-[700px] bg-white">
          <DialogHeader className="border-b border-[#2b3939]/10 pb-4">
            <DialogTitle className="text-[#2b3939] font-['Satoshi',sans-serif] text-2xl font-bold">
              Edit Product
            </DialogTitle>
            <DialogDescription className="text-[#2b3939]/70 text-base">
              Make changes to the product information
            </DialogDescription>
          </DialogHeader>

          {selectedProduct && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label
                    htmlFor="edit-name"
                    className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                  >
                    Product Name <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="edit-name"
                    name="name"
                    value={selectedProduct.name}
                    onChange={handleEditProductChange}
                    className="border-[#2b3939]/20 bg-white focus:border-[#bce5ff] focus:ring-[#bce5ff] h-9 sm:h-10"
                  />
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor="edit-category"
                    className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                  >
                    Category <span className="text-rose-500">*</span>
                  </Label>
                  <Select
                    value={selectedProduct.category}
                    onValueChange={(value) =>
                      setSelectedProduct((prev) => ({ ...prev, category: value }))
                    }
                  >
                    <SelectTrigger className="border-[#2b3939]/20 bg-white focus:ring-[#bce5ff] h-9 sm:h-10" id="edit-category">
                      <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Produce">Produce</SelectItem>
                      <SelectItem value="Dairy">Dairy</SelectItem>
                      <SelectItem value="Bakery">Bakery</SelectItem>
                      <SelectItem value="Beverages">Beverages</SelectItem>
                      <SelectItem value="Confectionery">Confectionery</SelectItem>
                      <SelectItem value="Grains">Grains</SelectItem>
                      <SelectItem value="Oils">Oils</SelectItem>
                      <SelectItem value="Sweeteners">Sweeteners</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor="edit-price"
                    className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                  >
                    Price (units) <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="edit-price"
                    name="price"
                    value={selectedProduct.price?.replace(/\D+/g, '') || ''}
                    onChange={(e) => {
                      const numericValue = e.target.value;
                      setSelectedProduct((prev) => ({
                        ...prev,
                        price: `${numericValue} units${prev.price?.includes('/') ? prev.price.slice(prev.price.indexOf('/')) : ''}`
                      }));
                    }}
                    className="border-[#2b3939]/20 bg-white focus:border-[#bce5ff] focus:ring-[#bce5ff] h-9 sm:h-10"
                  />
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor="edit-supplier"
                    className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                  >
                    Supplier
                  </Label>
                  <Select
                    value={selectedProduct.supplier}
                    onValueChange={(value) =>
                      setSelectedProduct((prev) => ({ ...prev, supplier: value }))
                    }
                  >
                    <SelectTrigger className="border-[#2b3939]/20 bg-white focus:ring-[#bce5ff] h-9 sm:h-10" id="edit-supplier">
                      <SelectValue placeholder="Select a supplier" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Local Farms Co.">Local Farms Co.</SelectItem>
                      <SelectItem value="Green Dairy">Green Dairy</SelectItem>
                      <SelectItem value="City Bakers">City Bakers</SelectItem>
                      <SelectItem value="Mountain Brew Co.">Mountain Brew Co.</SelectItem>
                      <SelectItem value="Sweet Delights">Sweet Delights</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label
                    htmlFor="edit-stockLevel"
                    className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                  >
                    Stock Level (%)
                  </Label>
                  <div className="p-3 sm:p-4 bg-white border border-[#2b3939]/20 rounded-lg shadow-sm">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs sm:text-sm font-medium text-[#2b3939]">
                        Current: {selectedProduct.stockLevel}%
                      </span>
                      <Badge
                        className={`text-xs py-0.5 px-2 sm:text-sm sm:py-1 sm:px-3 ${
                          selectedProduct.stockLevel > 50
                            ? "bg-[#2b3939] text-white"
                            : selectedProduct.stockLevel > 20
                              ? "bg-[#fdd6fd] text-[#060808]"
                              : "bg-rose-500 text-white"
                        }`}
                      >
                        {selectedProduct.stockLevel > 50
                          ? "In Stock"
                          : selectedProduct.stockLevel > 20
                            ? "Low Stock"
                            : "Out of Stock"}
                      </Badge>
                    </div>
                    <div className="flex items-center">
                      <Input
                        id="edit-stockLevel"
                        name="stockLevel"
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={selectedProduct.stockLevel}
                        onChange={handleEditProductChange}
                        className="w-full accent-[#2b3939]"
                      />
                    </div>
                    <div className="h-2 w-full bg-[#f8f6f0] rounded-full mt-2 overflow-hidden">
                      <div
                        className={`h-2 ${
                          selectedProduct.stockLevel > 50
                            ? "bg-[#2b3939]"
                            : selectedProduct.stockLevel > 20
                              ? "bg-[#fdd6fd]"
                              : "bg-rose-500"
                        }`}
                        style={{ width: `${selectedProduct.stockLevel}%` }}
                      ></div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor="edit-shelfLife"
                    className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium"
                  >
                    Shelf Life
                  </Label>
                  <Input
                    id="edit-shelfLife"
                    name="shelfLife"
                    value={selectedProduct.shelfLife}
                    onChange={handleEditProductChange}
                    className="border-[#2b3939]/20 bg-white focus:border-[#bce5ff] focus:ring-[#bce5ff] h-9 sm:h-10"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="font-['Satoshi',sans-serif] text-sm sm:text-base font-medium">
                    Product Icon
                  </Label>
                  <div className="flex justify-center items-center h-20 bg-[#f8f6f0] rounded-md border border-[#2b3939]/20">
                    <div className="text-5xl">{selectedProduct.image}</div>
                  </div>
                  <p className="text-xs text-[#2b3939]/70 text-center">
                    Icon is automatically assigned based on product category
                  </p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="pt-4 border-t border-[#2b3939]/10">
            <Button
              variant="outline"
              onClick={() => setShowEditProductModal(false)}
              className="border-[#2b3939]/20"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveEditedProduct}
              className="bg-[#2b3939] hover:bg-[#1e2a2a] text-white px-6"
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Notification Toast */}
      {notification && (
        <div
          className={`fixed bottom-6 right-6 p-5 rounded-lg shadow-xl z-50 animate-in fade-in slide-in-from-bottom-5 border-2 ${
            notification.type === "success"
              ? "bg-[#2b3939] border-[#2b3939]"
              : notification.type === "error"
                ? "bg-rose-600 border-rose-700"
                : notification.type === "warning"
                  ? "bg-[#fdd6fd] border-[#f9c0f9] text-[#060808]"
                  : "bg-[#bce5ff] border-[#a0d8ff] text-[#060808]"
          } ${notification.type === "success" || notification.type === "error" ? "text-white" : "text-[#060808]"} max-w-md`}
        >
          <div className="flex items-center gap-3">
            <div className="text-xl">
              {notification.type === "success" && <span>✅</span>}
              {notification.type === "error" && <span>❌</span>}
              {notification.type === "warning" && <span>⚠️</span>}
              {notification.type === "info" && <span>ℹ️</span>}
            </div>
            <span className="text-base font-medium">
              {notification.message}
            </span>
          </div>
        </div>
      )}
    </div>
  );
  };

export default StoreOwnerDashboard;
