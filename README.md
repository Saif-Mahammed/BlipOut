🛍️ MayaBazzar – Local Store Discovery Platform

Built by Nocturnix Technologies Pvt. Ltd.
MayaBazzar is a vibrant, modern web application that empowers users to discover local stores around them in real-time. Store owners can list their shops, manage their profile, and interact with nearby customers. Powered by a clean React architecture, location-aware intelligence, and a warm marketplace-inspired UI — this is your gateway to the hyperlocal economy.
🚀 Features
👥 User Role:

🔐 Sign up / Log in via Clerk authentication
📍 Detect and use current location
🏪 View nearby stores in real-time
🔍 Browse store info, images, and contact details
❤️ Save favorite stores (coming soon)
🧑‍💼 Store Owner Role:

🔐 Role-based login as "Store Owner"
🛒 Add or update store profile (name, description, image, location)
📸 Upload/store preview image (if configured)
🧭 View customers near your store
📊 Dashboard with insights (coming soon)
🎨 Tech Stack

Tech Use Case
React + Vite Frontend architecture & bundling
Clerk Authentication + Role Management
Tailwind CSS Styling with custom MayaBazzar palette
Zustand Lightweight global state management
Lucide Icons Iconography (store/location-related)
Geolocation API Detect user/store coordinates
🌈 MayaBazzar Theme & Design System

Element Color Hex
Primary Orange #f97316
Accent Green #16a34a
Highlight Amber #facc15
Background Light Neutral #fff7ed
The UI is designed to reflect warmth, friendliness, and energy — aligning with MayaBazzar’s community-first mission.
🛠️ Setup Instructions

# 1. Clone the repo

git clone https://github.com/nocturnix/MayaBazzar.git
cd MayaBazzar

# 2. Install dependencies

npm install

# 3. Add your environment variables

cp .env.example .env

# Set Clerk API keys and base URL

# 4. Run the app

npm run dev
⚙️ Folder Structure (Simplified)
MayaBazzar/
│
├── src/
│ ├── components/ # UI & shared components
│ ├── pages/ # Routes for User & Store dashboards
│ ├── context/ # Zustand store for global state
│ ├── hooks/ # Custom hooks (e.g. useLocation)
│ ├── assets/ # Store icons, svgs
│ └── utils/ # Reusable utilities
│
└── public/ # Static assets & favicon
📦 Roadmap
Dual-role login (User / Store Owner)
Store creation & location tracking
Real-time discovery UI for users
Ratings & Reviews
Notifications
Progressive Web App (PWA) support
🤝 Contributing
We welcome PRs, discussions, and ideas to make MayaBazzar even better.
If you have feedback or want to build modules, please reach out at nocturnixtech@gmail.com

🔐 License
MIT © Saif – Nocturnix Technologies Pvt. Ltd.
