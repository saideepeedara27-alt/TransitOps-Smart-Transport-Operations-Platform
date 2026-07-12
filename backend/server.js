require("dotenv").config();

const crypto = require("crypto");
const express = require("express");
const { MongoClient } = require("mongodb");

const PORT = Number(process.env.API_PORT || process.env.PORT || 8006);
const DB_NAME = process.env.MONGODB_DB || "transitops";
const MONGODB_URI = process.env.MONGODB_URI || "";
const FRONTEND_ORIGINS = (process.env.FRONTEND_ORIGINS || "http://localhost:8005")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const ADMIN_NAME = process.env.ADMIN_NAME || "TransitOps Admin";
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "").toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const ADMIN_ROLES = (process.env.ADMIN_ROLES || "Fleet Manager,Dispatcher,Safety Officer,Financial Analyst")
  .split(",")
  .map((role) => role.trim())
  .filter(Boolean);
const AUTH_TOKEN_SECRET = process.env.AUTH_TOKEN_SECRET || "";
const AUTH_TOKEN_TTL_HOURS = Number(process.env.AUTH_TOKEN_TTL_HOURS || 8);

const collections = [
  "users",
  "vehicles",
  "drivers",
  "trips",
  "maintenanceLogs",
  "fuelLogs",
  "expenses",
  "settings"
];

const seed = {
  users: [],
  vehicles: [
    { id: "veh-van-05", reg: "GJ01AB2345", model: "VAN-05", type: "Van", capacityKg: 500, odometer: 78000, acquisitionCost: 650000, region: "West", status: "Available" },
    { id: "veh-truck-12", reg: "GJ01AB9871", model: "TRUCK-12", type: "Truck", capacityKg: 5000, odometer: 182000, acquisitionCost: 2450000, region: "North", status: "On Trip" },
    { id: "veh-auto-09", reg: "GJ01AR8040", model: "AUTO-09", type: "Auto", capacityKg: 1000, odometer: 46000, acquisitionCost: 490000, region: "Central", status: "In Shop" },
    { id: "veh-van-04", reg: "GJ01AB0097", model: "VAN-04", type: "Van", capacityKg: 750, odometer: 24900, acquisitionCost: 540000, region: "South", status: "Retired" }
  ],
  drivers: [
    { id: "drv-ajay", name: "Ajay", license: "DL-MH013", category: "LMV", expiry: "2028-12-01", contact: "+91 98500xxxxx", safetyScore: 96, licenseStatus: "Valid", status: "Available" },
    { id: "drv-zohra", name: "Zohra", license: "DL-GJ010", category: "HMV", expiry: "2026-09-01", contact: "+91 98000xxxxx", safetyScore: 72, licenseStatus: "Suspended", status: "Suspended" },
    { id: "drv-priya", name: "Priya", license: "DL-PB051", category: "LMV", expiry: "2027-09-01", contact: "+91 97600xxxxx", safetyScore: 89, licenseStatus: "Valid", status: "On Trip" },
    { id: "drv-suresh", name: "Suresh", license: "DL-AD095", category: "HMV", expiry: "2029-09-01", contact: "+91 97900xxxxx", safetyScore: 91, licenseStatus: "Valid", status: "Off Duty" }
  ],
  trips: [
    { id: "trip-001", code: "TR001", vehicleId: "veh-truck-12", vehicleModel: "TRUCK-12", driverId: "drv-priya", driverName: "Priya", source: "Godownpur Depot", destination: "Ambedhalli Hub", cargoKg: 2200, distanceKm: 45, status: "Dispatched", eta: "45 min", createdAt: "2026-07-12T08:30:00.000Z" },
    { id: "trip-003", code: "TR003", vehicleId: "veh-van-05", vehicleModel: "VAN-05", driverId: "drv-ajay", driverName: "Ajay", source: "Vastu Industrial Area", destination: "Saural Warehouse", cargoKg: 430, distanceKm: 32, status: "Completed", eta: "-", createdAt: "2026-07-11T13:10:00.000Z" },
    { id: "trip-006", code: "TR006", vehicleId: "", vehicleModel: "-", driverId: "", driverName: "-", source: "Draft", destination: "Unassigned", cargoKg: 0, distanceKm: 0, status: "Draft", eta: "Awaiting vehicle", createdAt: "2026-07-12T06:00:00.000Z" }
  ],
  maintenanceLogs: [
    { id: "mnt-001", vehicleId: "veh-auto-09", vehicleModel: "AUTO-09", service: "Tyre Replace", cost: 6200, status: "In Shop", date: "2026-07-07" },
    { id: "mnt-002", vehicleId: "veh-truck-12", vehicleModel: "TRUCK-12", service: "Engine Repair", cost: 18000, status: "Completed", date: "2026-07-05" }
  ],
  fuelLogs: [
    { id: "fuel-001", vehicleId: "veh-van-05", vehicleModel: "VAN-05", date: "2026-07-05", litres: 42, cost: 3850, distanceKm: 350 },
    { id: "fuel-002", vehicleId: "veh-truck-12", vehicleModel: "TRUCK-12", date: "2026-07-06", litres: 80, cost: 7900, distanceKm: 510 },
    { id: "fuel-003", vehicleId: "veh-auto-09", vehicleModel: "AUTO-09", date: "2026-07-06", litres: 24, cost: 2050, distanceKm: 160 }
  ],
  expenses: [
    { id: "exp-001", tripCode: "TR001", vehicleModel: "TRUCK-12", type: "Toll", amount: 120, status: "Open", date: "2026-07-12" },
    { id: "exp-002", tripCode: "TR003", vehicleModel: "VAN-05", type: "Misc", amount: 150, status: "Approved", date: "2026-07-11" }
  ],
  settings: [
    { id: "settings", depot: "Godownpur Depot 40N", currency: "INR", dateFormat: "dd/mm/yyyy" }
  ]
};

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return {
    passwordSalt: salt,
    passwordHash: crypto.scryptSync(password, salt, 64).toString("hex")
  };
}

function verifyPassword(password, user) {
  if (!user?.passwordHash || !user?.passwordSalt) return false;
  const stored = Buffer.from(user.passwordHash, "hex");
  const candidate = crypto.scryptSync(password, user.passwordSalt, 64);
  return stored.length === candidate.length && crypto.timingSafeEqual(stored, candidate);
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", AUTH_TOKEN_SECRET).update(body).digest("base64url");
  return `${body}.${signature}`;
}

function issueToken(user, role) {
  return signToken({
    sub: user.id,
    email: user.email,
    name: user.name,
    role,
    exp: Date.now() + AUTH_TOKEN_TTL_HOURS * 60 * 60 * 1000
  });
}

function verifyToken(token) {
  const [body, signature] = String(token || "").split(".");
  if (!body || !signature) return null;
  const expected = crypto.createHmac("sha256", AUTH_TOKEN_SECRET).update(body).digest("base64url");
  const receivedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (receivedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload.exp || Date.now() > Number(payload.exp)) return null;
    return payload;
  } catch (error) {
    return null;
  }
}

function sanitizeUser(user) {
  if (!user) return user;
  const { password, passwordHash, passwordSalt, _id, ...safe } = user;
  return safe;
}

class MongoStore {
  constructor(uri) {
    this.mode = "mongodb-atlas";
    this.client = new MongoClient(uri);
  }

  collection(name) {
    return this.client.db(DB_NAME).collection(name);
  }

  async init() {
    await this.client.connect();
    await this.collection("vehicles").createIndex({ reg: 1 }, { unique: true });
    await this.collection("drivers").createIndex({ license: 1 }, { unique: true });
    await this.collection("users").createIndex({ email: 1 }, { unique: true });
    for (const name of collections) {
      const count = await this.collection(name).countDocuments();
      if (count === 0 && seed[name]?.length) await this.collection(name).insertMany(seed[name]);
    }
    await this.collection("users").updateMany({ password: { $exists: true } }, { $unset: { password: "" } });
    await this.ensureAdminUser();
  }

  async ensureAdminUser() {
    const credentials = hashPassword(ADMIN_PASSWORD);
    await this.collection("users").updateOne(
      { email: ADMIN_EMAIL },
      {
        $set: {
          id: "usr-admin",
          name: ADMIN_NAME,
          email: ADMIN_EMAIL,
          roles: ADMIN_ROLES,
          ...credentials,
          updatedAt: new Date().toISOString()
        },
        $setOnInsert: { createdAt: new Date().toISOString() }
      },
      { upsert: true }
    );
  }

  async all(name) {
    const rows = await this.collection(name).find({}, { projection: { _id: 0 } }).toArray();
    return name === "users" ? rows.map(sanitizeUser) : rows;
  }
  async findUserByEmail(email) {
    return this.collection("users").findOne({ email: String(email || "").toLowerCase() });
  }
  async find(name, id) {
    return this.collection(name).findOne({ id }, { projection: { _id: 0 } });
  }
  async insert(name, doc) {
    const next = { ...doc, id: doc.id || crypto.randomUUID() };
    await this.collection(name).insertOne(next);
    delete next._id;
    return next;
  }
  async update(name, id, patch) {
    await this.collection(name).updateOne({ id }, { $set: { ...patch, id } });
    return this.find(name, id);
  }
}

const app = express();
app.use(express.json({ limit: "1mb" }));

app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && FRONTEND_ORIGINS.includes(origin)) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("vary", "Origin");
  }
  res.setHeader("access-control-allow-headers", "content-type, authorization");
  res.setHeader("access-control-allow-methods", "GET,POST,PUT,PATCH,OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  return next();
});

let store;

function nextTripCode(trips) {
  const max = trips.reduce((value, trip) => {
    const number = Number(String(trip.code || "").replace(/\D/g, ""));
    return Number.isFinite(number) ? Math.max(value, number) : value;
  }, 0);
  return `TR${String(max + 1).padStart(3, "0")}`;
}

function statusCounts(items) {
  return items.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, {});
}

async function bootstrap() {
  const [vehicles, drivers, trips, maintenanceLogs, fuelLogs, expenses, settings] = await Promise.all([
    store.all("vehicles"),
    store.all("drivers"),
    store.all("trips"),
    store.all("maintenanceLogs"),
    store.all("fuelLogs"),
    store.all("expenses"),
    store.all("settings")
  ]);
  return {
    meta: { mode: store.mode, database: DB_NAME, persistent: true },
    vehicles,
    drivers,
    trips,
    maintenanceLogs,
    fuelLogs,
    expenses,
    settings: settings[0] || seed.settings[0],
    analytics: buildAnalytics({ vehicles, drivers, trips, maintenanceLogs, fuelLogs, expenses })
  };
}

function buildAnalytics({ vehicles, drivers, trips, maintenanceLogs, fuelLogs, expenses }) {
  const fuelCost = fuelLogs.reduce((sum, log) => sum + Number(log.cost || 0), 0);
  const maintenanceCost = maintenanceLogs.reduce((sum, log) => sum + Number(log.cost || 0), 0);
  const expenseCost = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const fuelLitres = fuelLogs.reduce((sum, log) => sum + Number(log.litres || 0), 0);
  const fuelDistance = fuelLogs.reduce((sum, log) => sum + Number(log.distanceKm || 0), 0);
  const usableVehicles = vehicles.filter((vehicle) => vehicle.status !== "Retired").length || 1;
  const activeVehicles = vehicles.filter((vehicle) => vehicle.status === "On Trip").length;
  const acquisition = vehicles.reduce((sum, vehicle) => sum + Number(vehicle.acquisitionCost || 0), 0) || 1;
  const revenue = trips.filter((trip) => trip.status === "Completed").length * 24000 + activeVehicles * 12000;
  return {
    vehicleStatus: statusCounts(vehicles),
    driverStatus: statusCounts(drivers),
    activeTrips: trips.filter((trip) => trip.status === "Dispatched").length,
    pendingTrips: trips.filter((trip) => trip.status === "Draft").length,
    driversOnDuty: drivers.filter((driver) => driver.status === "Available" || driver.status === "On Trip").length,
    fleetUtilization: Math.round((activeVehicles / usableVehicles) * 100),
    fuelEfficiency: fuelLitres ? Number((fuelDistance / fuelLitres).toFixed(1)) : 0,
    operationalCost: fuelCost + maintenanceCost + expenseCost,
    roi: Number((((revenue - (maintenanceCost + fuelCost)) / acquisition) * 100).toFixed(1))
  };
}

function requireBody(fields, body) {
  const missing = fields.filter((field) => body[field] === undefined || body[field] === "");
  if (missing.length) {
    const error = new Error(`Missing fields: ${missing.join(", ")}`);
    error.status = 400;
    throw error;
  }
}

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function requireAuth(req, res, next) {
  const header = req.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const payload = verifyToken(token);
  if (!payload) return res.status(401).json({ error: "Authentication required." });
  req.user = payload;
  return next();
}

app.get("/api/health", asyncHandler(async (req, res) => {
  res.json({ ok: true, mode: store.mode, database: DB_NAME, persistent: true });
}));

app.post("/api/auth/login", asyncHandler(async (req, res) => {
  requireBody(["email", "password", "role"], req.body);
  const { email, password, role } = req.body;
  const user = await store.findUserByEmail(email);
  if (!user || !verifyPassword(password, user) || !user.roles.includes(role)) return res.status(401).json({ error: "Invalid credentials or role access." });
  res.json({ user: { id: user.id, name: user.name, email: user.email, role }, token: issueToken(user, role) });
}));

app.use("/api", requireAuth);

app.get("/api/me", asyncHandler(async (req, res) => {
  const user = await store.findUserByEmail(req.user.email);
  if (!user || !user.roles.includes(req.user.role)) return res.status(401).json({ error: "Invalid credentials or role access." });
  res.json({ user: { ...sanitizeUser(user), role: req.user.role } });
}));

app.get("/api/bootstrap", asyncHandler(async (req, res) => res.json(await bootstrap())));

app.post("/api/vehicles", async (req, res, next) => {
  try {
    requireBody(["reg", "model", "type", "capacityKg"], req.body);
    const vehicles = await store.all("vehicles");
    if (vehicles.some((vehicle) => vehicle.reg === req.body.reg)) return res.status(409).json({ error: "Registration number already exists." });
    const vehicle = await store.insert("vehicles", { ...req.body, capacityKg: Number(req.body.capacityKg), odometer: Number(req.body.odometer || 0), acquisitionCost: Number(req.body.acquisitionCost || 0), status: req.body.status || "Available" });
    res.status(201).json(vehicle);
  } catch (error) { next(error); }
});

app.put("/api/vehicles/:id", asyncHandler(async (req, res) => {
  const updated = await store.update("vehicles", req.params.id, { ...req.body, capacityKg: Number(req.body.capacityKg), odometer: Number(req.body.odometer || 0), acquisitionCost: Number(req.body.acquisitionCost || 0) });
  if (!updated) return res.status(404).json({ error: "Vehicle not found." });
  res.json(updated);
}));

app.patch("/api/vehicles/:id/status", asyncHandler(async (req, res) => {
  const updated = await store.update("vehicles", req.params.id, { status: req.body.status });
  if (!updated) return res.status(404).json({ error: "Vehicle not found." });
  res.json(updated);
}));

app.post("/api/drivers", async (req, res, next) => {
  try {
    requireBody(["name", "license", "category", "expiry"], req.body);
    const drivers = await store.all("drivers");
    if (drivers.some((driver) => driver.license === req.body.license)) return res.status(409).json({ error: "License number already exists." });
    const driver = await store.insert("drivers", { ...req.body, safetyScore: Number(req.body.safetyScore || 0), licenseStatus: req.body.licenseStatus || "Valid", status: req.body.status || "Available" });
    res.status(201).json(driver);
  } catch (error) { next(error); }
});

app.put("/api/drivers/:id", asyncHandler(async (req, res) => {
  const updated = await store.update("drivers", req.params.id, { ...req.body, safetyScore: Number(req.body.safetyScore || 0) });
  if (!updated) return res.status(404).json({ error: "Driver not found." });
  res.json(updated);
}));

app.patch("/api/drivers/:id/status", asyncHandler(async (req, res) => {
  const patch = { status: req.body.status };
  if (req.body.licenseStatus) patch.licenseStatus = req.body.licenseStatus;
  const updated = await store.update("drivers", req.params.id, patch);
  if (!updated) return res.status(404).json({ error: "Driver not found." });
  res.json(updated);
}));

app.post("/api/trips/dispatch", async (req, res, next) => {
  try {
    requireBody(["source", "destination", "vehicleId", "driverId", "cargoKg", "distanceKm"], req.body);
    const [vehicles, drivers, trips] = await Promise.all([store.all("vehicles"), store.all("drivers"), store.all("trips")]);
    const vehicle = vehicles.find((item) => item.id === req.body.vehicleId);
    const driver = drivers.find((item) => item.id === req.body.driverId);
    if (!vehicle || vehicle.status !== "Available") return res.status(409).json({ error: "Vehicle is not available for dispatch." });
    if (!driver || driver.status !== "Available" || driver.licenseStatus !== "Valid") return res.status(409).json({ error: "Driver is not available or license is blocked." });
    if (Number(req.body.cargoKg) > Number(vehicle.capacityKg)) return res.status(409).json({ error: "Cargo weight exceeds vehicle capacity." });

    await store.update("vehicles", vehicle.id, { status: "On Trip" });
    await store.update("drivers", driver.id, { status: "On Trip" });
    const trip = await store.insert("trips", {
      code: nextTripCode(trips),
      vehicleId: vehicle.id,
      vehicleModel: vehicle.model,
      driverId: driver.id,
      driverName: driver.name,
      source: req.body.source,
      destination: req.body.destination,
      cargoKg: Number(req.body.cargoKg),
      distanceKm: Number(req.body.distanceKm),
      status: "Dispatched",
      eta: req.body.eta || "45 min",
      createdAt: new Date().toISOString()
    });
    res.status(201).json(trip);
  } catch (error) { next(error); }
});

async function closeTrip(id, status) {
  const trip = await store.find("trips", id);
  if (!trip) return null;
  const updated = await store.update("trips", id, { status, eta: status === "Completed" ? "-" : "Cancelled" });
  if (trip.vehicleId) await store.update("vehicles", trip.vehicleId, { status: "Available" });
  if (trip.driverId) await store.update("drivers", trip.driverId, { status: "Available" });
  return updated;
}

app.patch("/api/trips/:id/complete", asyncHandler(async (req, res) => {
  const updated = await closeTrip(req.params.id, "Completed");
  if (!updated) return res.status(404).json({ error: "Trip not found." });
  res.json(updated);
}));

app.patch("/api/trips/:id/cancel", asyncHandler(async (req, res) => {
  const updated = await closeTrip(req.params.id, "Cancelled");
  if (!updated) return res.status(404).json({ error: "Trip not found." });
  res.json(updated);
}));

app.post("/api/maintenance", async (req, res, next) => {
  try {
    requireBody(["vehicleId", "service", "cost", "date"], req.body);
    const vehicle = await store.find("vehicles", req.body.vehicleId);
    if (!vehicle || vehicle.status === "Retired" || vehicle.status === "On Trip") return res.status(409).json({ error: "Vehicle cannot enter maintenance from current status." });
    if (req.body.status !== "Completed") await store.update("vehicles", vehicle.id, { status: "In Shop" });
    const log = await store.insert("maintenanceLogs", { ...req.body, vehicleModel: vehicle.model, cost: Number(req.body.cost || 0), status: req.body.status || "In Shop" });
    res.status(201).json(log);
  } catch (error) { next(error); }
});

app.patch("/api/maintenance/:id/close", asyncHandler(async (req, res) => {
  const log = await store.find("maintenanceLogs", req.params.id);
  if (!log) return res.status(404).json({ error: "Maintenance log not found." });
  const updated = await store.update("maintenanceLogs", log.id, { status: "Completed" });
  const vehicle = await store.find("vehicles", log.vehicleId);
  if (vehicle && vehicle.status !== "Retired") await store.update("vehicles", vehicle.id, { status: "Available" });
  res.json(updated);
}));

app.post("/api/fuel", async (req, res, next) => {
  try {
    requireBody(["vehicleId", "date", "litres", "cost"], req.body);
    const vehicle = await store.find("vehicles", req.body.vehicleId);
    if (!vehicle) return res.status(404).json({ error: "Vehicle not found." });
    const log = await store.insert("fuelLogs", { ...req.body, vehicleModel: vehicle.model, litres: Number(req.body.litres), cost: Number(req.body.cost), distanceKm: Number(req.body.distanceKm || 0) });
    res.status(201).json(log);
  } catch (error) { next(error); }
});

app.post("/api/expenses", async (req, res, next) => {
  try {
    requireBody(["tripCode", "vehicleModel", "type", "amount"], req.body);
    const expense = await store.insert("expenses", { ...req.body, amount: Number(req.body.amount), status: req.body.status || "Open", date: req.body.date || new Date().toISOString().slice(0, 10) });
    res.status(201).json(expense);
  } catch (error) { next(error); }
});

app.get("/api/reports.csv", asyncHandler(async (req, res) => {
  const data = await bootstrap();
  const rows = [
    ["Metric", "Value"],
    ["Fleet Utilization", `${data.analytics.fleetUtilization}%`],
    ["Fuel Efficiency", `${data.analytics.fuelEfficiency} km/l`],
    ["Operational Cost", data.analytics.operationalCost],
    ["Vehicle ROI", `${data.analytics.roi}%`],
    ["Active Trips", data.analytics.activeTrips],
    ["Pending Trips", data.analytics.pendingTrips]
  ];
  res.setHeader("content-type", "text/csv");
  res.setHeader("content-disposition", "attachment; filename=transitops-report.csv");
  res.send(rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n"));
}));

app.use((req, res) => {
  res.status(404).json({ error: "Route not found." });
});

app.use((error, req, res, next) => {
  res.status(error.status || 500).json({ error: error.message || "Server error" });
});

(async () => {
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is required. Add your MongoDB Atlas connection string to backend/.env.");
  }
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD are required in backend/.env.");
  }
  if (!AUTH_TOKEN_SECRET || AUTH_TOKEN_SECRET.length < 32) {
    throw new Error("AUTH_TOKEN_SECRET must be at least 32 characters in backend/.env.");
  }
  store = new MongoStore(MONGODB_URI);
  await store.init();
  app.listen(PORT, () => {
    console.log(`TransitOps API running on http://localhost:${PORT} (${store.mode}:${DB_NAME})`);
  });
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
