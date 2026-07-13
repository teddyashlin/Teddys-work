# Teddy's - Software QA Learning Hub

A full-stack web application for discovering and managing high-quality Software Testing YouTube tutorials. Features modern dark/light theme, advanced filtering, and comprehensive admin dashboard.

## 🎯 Tech Stack
- **Frontend**: React 19.2.7 + Vite 8.1.1 with lazy route loading
- **Backend**: Node.js v22.18.0 + Express.js
- **Database**: SQLite3 with 50 seeded tutorials
- **UI Framework**: Material-UI (MUI) v6.1.6 with Emotion styling
- **HTTP Client**: Axios with 12s timeout and AbortController support

## 📁 Folder Structure

```
teddys/
  client/
    src/
      components/
        TutorialCard.jsx       # Memoized card display with hover effects
        SearchFilters.jsx      # Reusable search/topic/difficulty filters
        TutorialFormDialog.jsx # Controlled form for add/edit tutorial dialog
        SectionHeading.jsx     # Memoized section header component
      pages/
        HomePage.jsx           # Hero + featured/trending/recent/categories/channels
        TutorialDetailsPage.jsx # Full tutorial info with YouTube link
        AdminPage.jsx          # CRUD management with search filtering
      hooks/
        useDebouncedValue.js   # 350ms debounced search input
      api.js                   # Axios client with GET/POST/PUT/DELETE functions
      App.jsx                  # Main router with Suspense boundaries
      main.jsx                 # Theme provider wrapper
      theme.js                 # Dark/light mode context with localStorage
    .env.example               # API_URL placeholder
    package.json
    vite.config.js
  server/
    src/
      db.js                    # SQLite query wrapper with promise support
      seed.js                  # Initialize DB with 50 sample tutorials
      sampleTutorials.js       # Tutorial dataset array
      server.js                # Express API with CRUD endpoints
    .env.example               # PORT and NODE_ENV settings
    package.json
    database.db                # SQLite database file (auto-created)
  README.md
  SETUP_GUIDE.md
```

## ✨ Features

### Homepage
- **Hero Section**: "Test Smarter. Learn Faster." with QA highlights
- **Search & Filtering**: Real-time search with 350ms debounce, topic/difficulty filters
- **Featured Tutorials**: Top-rated hand-picked tutorials (6 cards)
- **Trending Section**: Popular tutorials by rating (8 cards)
- **Recently Added**: Latest additions to catalog (6 cards)
- **Categories Grid**: Quick filter by 13 QA domains (Manual Testing, Automation, Selenium, Playwright, Cypress, API Testing, Postman, SQL, Java, Performance, JMeter, Security, ISTQB)
- **Popular Channels**: Creators with tutorial stats and avg rating

### Tutorial Details Page
- Full tutorial metadata (title, channel, topic, difficulty, duration, rating)
- High-quality thumbnail image
- Complete description
- Direct "Watch on YouTube" button (opens in new tab)
- Navigation back to home

### Admin Dashboard
- **Add Tutorial**: Form dialog with validation (required fields, URL format, rating 0-5)
- **Search Filtering**: Real-time search by title/channel/topic (debounced 300ms)
- **Edit Tutorial**: Pre-populated form dialog for updates
- **Delete Tutorial**: Confirmation dialog before removal
- **Table Display**: 50+ tutorials with pagination support (displays up to 200)

### Theme System
- Dark/Light mode toggle in navigation bar
- Automatic persistence to localStorage
- Glassmorphism design with MUI theming
- Primary color: Cyan (#06b6d4), Secondary: Amber (#f59e0b)

## 🚀 Getting Started

### Prerequisites
- Node.js v20+ 
- npm v10+
- Port 4000 (backend) and 5174 (frontend) available

### Installation

```bash
# 1. Install dependencies
cd teddys/server
npm install

cd ../client
npm install

# 2. Environment setup (optional - defaults work out of the box)
# Server: server/.env (default PORT=4000)
# Client: client/.env.example → client/.env (default API_URL=http://localhost:4000/api)
```

### Development Mode

```bash
# Terminal 1: Start backend on port 4000
cd teddys/server
npm start
# Output: "Teddy's API running on port 4000"

# Terminal 2: Start frontend on port 5174 (auto-detects if in use)
cd teddys/client
npm run dev
# Output: "➜ Local: http://localhost:5174/"
```

Navigate to `http://localhost:5174` in your browser.

### Production Build

```bash
# Build frontend (creates optimized dist/ folder with code-splitting)
cd teddys/client
npm run build
# Output: "✓ 980 modules transformed... gzip 119.18KB"

# Backend requires no build - runs directly with Node
```

### Database Initialization

The database auto-initializes on first backend startup. To reseed with original 50 tutorials:

```bash
cd teddys/server
npm run seed
# Creates database.db with tutorials table and sample data
```

## 🔌 API Endpoints

### Health & Info
- `GET /api/health` → `{status: "ok"}`
- `GET /api/topics` → Array of 13 topic strings
- `GET /api/meta` → Featured (6), Trending (8), Recent (8), Channels (8), Categories, Difficulties

### Tutorial CRUD
- `GET /api/tutorials?q=search&topic=Selenium&difficulty=Beginner&sort=rating&direction=desc&limit=20`
  - Query params: search (string), topic (string), difficulty (Beginner/Intermediate/Advanced), sort (rating/recent/title), direction (asc/desc), limit (1-100, default 20)
  - Returns: Array of tutorials with pagination
  
- `GET /api/tutorials/:id` → Single tutorial object or 404

- `POST /api/tutorials` → Create new tutorial
  - Body: `{title, youtubeUrl, channel, topic, difficulty, duration, rating, description, thumbnailUrl}`
  - Validates: required fields, URL format, rating 0-5, topic in whitelist

- `PUT /api/tutorials/:id` → Update existing tutorial
  - Body: Same as POST
  - Returns: Updated tutorial object or 404

- `DELETE /api/tutorials/:id` → Remove tutorial
  - Returns: 204 No Content or 404

### Error Handling
- Invalid request: 400 with error message
- Not found: 404 with error message
- Server error: 500 with error message
- Invalid SQL operations: 400 with constraint error details

## 🎨 Code Quality

- **Linting**: Oxlint with 0 warnings/errors across 12 source files
- **Bundle Size**: 119.18KB gzipped (code-split by route)
- **Performance**: 
  - Lazy-loaded routes (HomePage, TutorialDetailsPage, AdminPage)
  - Debounced search (350ms) to reduce API calls
  - Memoized components (TutorialCard, SearchFilters)
  - AbortController cleanup on unmount to prevent memory leaks
  - Lazy image loading on all cards

## 📊 Sample Data

Database includes 50 quality tutorials across:
- **Channels**: Naveen AutomationLabs, Postman, SDET-QA, Test Automation University, LambdaTest, Rahul Shetty Academy, and more
- **Topics**: 13 QA domains from Manual Testing to ISTQB certification prep
- **Difficulties**: Beginner (18), Intermediate (16), Advanced (16)
- **Ratings**: 4.2 - 4.9 stars (high quality curated content)

## 🛠️ Development Commands

```bash
# Client
npm run dev        # Start dev server (Vite)
npm run build      # Production build with code-splitting
npm run lint       # Run Oxlint (0 errors/warnings)
npm run preview    # Preview production build locally

# Server
npm start          # Start Express API on port 4000
npm run seed       # Reset database with 50 sample tutorials
```

## 📝 Notes

- Frontend development with React 19 strict mode (Suspense + AbortController)
- Material-UI v6 with Emotion CSS-in-JS
- SQLite auto-persists changes to `teddys/server/database.db`
- CORS enabled for localhost frontend development
- YouTube URLs stored and validated in database
- Responsive design tested at mobile (375px), tablet (768px), desktop (1440px)
- `GET /api/tutorials/:id`
- `POST /api/tutorials`
- `PUT /api/tutorials/:id`
- `DELETE /api/tutorials/:id`

## Environment

### Server (`server/.env`)
```
PORT=4000
DATABASE_PATH=./data/teddys.db
```

### Client (`client/.env`)
```
VITE_API_URL=http://localhost:4000/api
```

## Run

### 1) Install dependencies
```bash
cd server
npm install

cd ../client
npm install --legacy-peer-deps
```

### 2) Seed database
```bash
cd ../server
npm run seed
```

### 3) Start backend
```bash
npm start
```

### 4) Start frontend (new terminal)
```bash
cd ../client
npm run dev
```

Open `http://localhost:5173`.
