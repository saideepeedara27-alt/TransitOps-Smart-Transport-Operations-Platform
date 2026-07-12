# TransitOps: Smart Transport Operations Platform

TransitOps is a unified real-time fleet operations command center designed for dispatchers, fleet managers, and safety officers. The platform provides live telemetry maps, driver management, operational logging (maintenance, fuel, expenses), and built-in driver support workflows.

The codebase is split into a React/Vite client and a Node.js Express server backed by MongoDB Atlas.

---

## Core Features

- **Mission Control Dashboard**: At-a-glance KPI metrics including Fleet Utilization, Fuel Efficiency (km/L), Operating Costs, and Return on Investment (ROI).
- **Fleet Management**: Comprehensive registry tracking vehicle model, registration numbers, odometer metrics, acquisition cost, regional deployment, and current availability status.
- **Live Maps & Telemetry**: Live rendering of vehicle positions and track history (breadcrumbs) projected dynamically from GPS coordinates onto a layout canvas.
- **Driver Management**: Records licensing category, expiry status, contact details, active status, and real-time safety scores.
- **Operations Dispatch**: Interface to draft, assign, and dispatch vehicles and drivers to cargo runs.
- **Maintenance & Expense Logs**: Logging module for tracking service repair bills, fuel transactions, and trip toll expenses.
- **Driver Support Tickets**: Priority-based triage ticketing system (Urgent to Normal) to support drivers encountering route delays or document queries.
- **Telemetry Webhook Ingestion**: Dedicated endpoint supporting raw latitude/longitude inputs from hardware tracking devices to update fleet markers on the map dynamically.

---

## Tech Stack

### Frontend
- **Framework**: React 18 with Vite
- **Styling**: Native CSS (Custom dark-mode dashboard aesthetics with glassmorphic metrics cards, grids, and status badges)
- **API Client**: Built-in `fetch` utility mapping local/remote API base routes

### Backend
- **Framework**: Node.js & Express
- **Database**: MongoDB Atlas with native connection persistence and automated indexing
- **Security**: JWT (JSON Web Tokens) for authenticated administrative endpoints
- **Data Seeds**: Auto-population of default vehicles, drivers, and initial settings on clean database connections

---

## Repository Structure

```text
├── backend/
│   ├── server.js          # Main entrypoint (Express routes, MongoDB configuration, data seed templates)
│   ├── .env.example       # Template environment configuration (DB credentials, secrets)
│   ├── package.json       # Backend dependencies (express, mongodb, dotenv)
│   └── package-lock.json  # Node dependency locks
├── frontend/
│   ├── index.html         # HTML layout template
│   ├── vite.config.js     # Dev server configuration (host/port bindings)
│   ├── .env.example       # Template client configuration (VITE_API_BASE_URL)
│   ├── src/
│   │   ├── main.jsx       # Consolidated React app (views, state, forms, UI sections)
│   │   └── styles.css     # Unified custom CSS styles and dark UI themes
│   ├── package.json       # Frontend scripts and dependencies
│   └── package-lock.json  # Vite dependency locks
└── README.md              # Project documentation
```

---

## Setup & Configuration

### Prerequisites
- Node.js (v18 or higher recommended)
- A running MongoDB Atlas cluster

### 1. Database Setup
1. Create a MongoDB Atlas cluster and database.
2. Obtain your connection string (e.g. `mongodb+srv://...`).
3. The server automatically initializes indexes and populates default collection seeds (initial vehicles, drivers, expenses, etc.) if the collection sizes are zero at first startup.

### 2. Backend Environment Variables
Navigate to the `backend/` directory and copy the template configuration:
```bash
cd backend
cp .env.example .env
```
Open `.env` and fill in the required variables:
- **`MONGODB_URI`**: Your MongoDB connection string.
- **`MONGODB_DB`**: Database name (defaults to `transitops`).
- **`ADMIN_EMAIL`**: The email used to log in to the administrator portal.
- **`ADMIN_PASSWORD`**: A secure administrator password.
- **`AUTH_TOKEN_SECRET`**: A cryptographically random secret (at least 32 characters) for signing JWT auth tokens.
- **`TRACKER_INGEST_KEY`**: A unique secret token required by external telemetry webhooks.

### 3. Frontend Environment Variables
Navigate to the `frontend/` directory and copy the template configuration:
```bash
cd frontend
cp .env.example .env
```
Open `.env` and configure:
- **`VITE_API_BASE_URL`**: Point to the location of the Express server API (e.g., `http://localhost:8006`).

---

## Running the Application

### Launch Backend
Start the Express API:
```bash
cd backend
npm install
npm run dev
```
By default, the backend will bind to port `8006`. On successful startup and database connection, the terminal will display:
`TransitOps API running on http://localhost:8006 (mongodb-atlas:<DB_NAME>)`

### Launch Frontend
Start the React Vite client:
```bash
cd frontend
npm install
npm run dev
```
By default, the client runs on port `8005`. Open [http://localhost:8005](http://localhost:8005) in your browser.

---

## API Specifications & Telemetry Ingestion

All administrative routes (creating/editing vehicles, drivers, trips, fuel entries, etc.) require a `Bearer <token>` token passed inside the `Authorization` header, obtained via `POST /api/auth/login`.

### Telemetry Webhook (`POST /api/tracker/telemetry`)
This endpoint accepts telemetry logs from external GPS tracking hardware. It is unauthenticated by JWT but requires the secret ingest key matching the backend `.env` configuration.

- **URL**: `/api/tracker/telemetry`
- **Method**: `POST`
- **Headers**:
  - `Content-Type: application/json`
  - `x-tracker-key: <TRACKER_INGEST_KEY>`
- **Request Body Parameters**:
  - `vehicleNumber` (string, required) - Vehicle registration number (e.g. `GJ01AB2345`)
  - `lat` (number, required) - Current Latitude
  - `lng` (number, required) - Current Longitude
  - `speedKph` (number, optional) - Vehicle Speed in km/h
  - `heading` (string, optional) - Direction heading or location zone
  - `accuracyM` (number, optional) - GPS coordinate precision in meters

**Example Ingest Request using curl:**
```bash
curl -X POST http://localhost:8006/api/tracker/telemetry \
  -H "Content-Type: application/json" \
  -H "x-tracker-key: replace-with-a-random-geo-tracker-ingest-key" \
  -d '{
    "vehicleNumber": "GJ01AB2345",
    "lat": 23.0450,
    "lng": 72.5600,
    "speedKph": 55,
    "heading": "Heading North",
    "accuracyM": 5
  }'
```

---

## Live Map Coordinates Projection

To display live positions without complex mapping plugins, the dashboard translates coordinate boundaries to percentage layout positions inside a grid layout:
- Coordinate bounding box:
  - Latitude: `22.94` to `23.12`
  - Longitude: `72.46` to `72.68`
- The backend normalizes input coordinates to percentage values:
  - `x`: projected longitude percentage from `0%` (West) to `100%` (East)
  - `y`: projected latitude percentage from `0%` (North) to `100%` (South)
- The React application renders vehicles as absolute overlay elements using the calculated `x` and `y` coordinates.
