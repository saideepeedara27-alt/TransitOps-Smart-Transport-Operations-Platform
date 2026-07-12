import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
const today = () => new Date().toISOString().slice(0, 10);

const navItems = [
  ["dashboard", "Mission Control"],
  ["fleet", "Fleet"],
  ["tracking", "Live Map"],
  ["drivers", "Drivers"],
  ["support", "Driver Support"],
  ["trips", "Trips"],
  ["maintenance", "Maintenance"],
  ["finance", "Fuel & Expenses"],
  ["analytics", "Analytics"],
  ["settings", "Settings"]
];

const searchableViews = {
  fleet: "Search vehicle number, model, tracker...",
  tracking: "Enter vehicle number...",
  drivers: "Search driver, license, status...",
  support: "Search issue, driver, vehicle...",
  trips: "Search trip, route, vehicle..."
};

let authToken = "";

const api = {
  setToken(token) {
    authToken = token || "";
  },
  async request(path, options = {}) {
    const headers = {
      "content-type": "application/json",
      ...(authToken ? { authorization: `Bearer ${authToken}` } : {}),
      ...(options.headers || {})
    };
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers,
      ...options
    });
    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (error) {
        data = { error: text };
      }
    }
    if (!response.ok) throw new Error(data?.error || "Request failed");
    return data;
  },
  async raw(path, options = {}) {
    const headers = {
      ...(authToken ? { authorization: `Bearer ${authToken}` } : {}),
      ...(options.headers || {})
    };
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers,
      ...options
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(text || "Request failed");
    }
    return response;
  },
  get(path) {
    return this.request(path);
  },
  post(path, body) {
    return this.request(path, { method: "POST", body: JSON.stringify(body) });
  },
  put(path, body) {
    return this.request(path, { method: "PUT", body: JSON.stringify(body) });
  },
  patch(path, body = {}) {
    return this.request(path, { method: "PATCH", body: JSON.stringify(body) });
  }
};

function money(value) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value || 0));
}

function statusClass(value) {
  return String(value || "").toLowerCase().replaceAll(" ", "-");
}

function normalizeVehicleNumber(value) {
  return String(value || "").replace(/[\s-]/g, "").toUpperCase();
}

function formatPing(value) {
  if (!value) return "No ping";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  return date.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function locationFor(vehicle) {
  return vehicle?.location || { x: 50, y: 50, lat: 0, lng: 0, speedKph: 0, heading: "No telemetry", trail: [] };
}

function Status({ value }) {
  return <span className={`status ${statusClass(value)}`}>{value}</span>;
}

function Kpi({ label, value, hint, tone = "" }) {
  return (
    <article className={`kpi ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </article>
  );
}

function Table({ headers, rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length ? rows : (
            <tr>
              <td colSpan={headers.length}>
                <div className="empty-state">No matching records.</div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState("dashboard");
  const [query, setQuery] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState("");
  const [errorNotice, setErrorNotice] = useState("");
  const [modal, setModal] = useState(null);

  function logout() {
    api.setToken("");
    setUser(null);
    setData(null);
  }

  async function loadData() {
    setLoading(true);
    try {
      const next = await api.get("/api/bootstrap");
      setData(next);
      setErrorNotice("");
    } catch (error) {
      setErrorNotice(`API unavailable: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user) loadData();
  }, [user]);

  function showToast(message) {
    setToast(message);
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => setToast(""), 2600);
  }

  async function mutate(action, success) {
    try {
      await action();
      await loadData();
      showToast(success);
      setModal(null);
    } catch (error) {
      showToast(error.message);
    }
  }

  const title = navItems.find(([id]) => id === view)?.[1] || "Dashboard";
  const searchPlaceholder = searchableViews[view];

  if (!user) return <Login onLogin={setUser} />;

  return (
    <section className={`app-view view-${view}`}>
      <aside className="sidebar">
        <div className="side-brand">
          <div className="brand-sigil mini" aria-hidden="true">
            <span>TO</span>
            <i></i>
            <b></b>
          </div>
          <div>
            <em>TransitOps</em>
            <strong>Command Deck</strong>
            <span>Fleet intelligence</span>
          </div>
        </div>
        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map(([id, label]) => (
            <button key={id} className={`nav-button ${view === id ? "active" : ""}`} onClick={() => setView(id)} type="button">
              {label}<span></span>
            </button>
          ))}
        </nav>
        <div className="pulse-status">
          <span className={`status-dot ${data ? "online" : ""}`}></span>
          <div>
            <strong>Command Pulse</strong>
            <span>{data ? "Live operations" : "Waiting for API"}</span>
          </div>
        </div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <div>
            <p className="eyebrow">Control Room</p>
            <h2 id="pageTitle">{title}</h2>
          </div>
          <div className="top-actions">
            {searchPlaceholder && (
              <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder={searchPlaceholder} />
            )}
            <button className="ghost-action" type="button" onClick={loadData}>{loading ? "Syncing" : "Refresh"}</button>
            <button className="ghost-action signout-action" type="button" onClick={logout}>Sign out</button>
          </div>
        </header>
        {errorNotice && <section className="notice">{errorNotice}</section>}
        <section className="view-root">
          {data ? <ViewRouter view={view} data={data} query={query} mutate={mutate} openModal={setModal} /> : <div className="empty-state">Loading command center...</div>}
        </section>
      </main>

      {modal && <FormModal modal={modal} close={() => setModal(null)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </section>
  );
}

function Login({ onLogin }) {
  const [form, setForm] = useState({ email: "", password: "", role: "Dispatcher" });
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    try {
      const result = await api.post("/api/auth/login", form);
      api.setToken(result.token);
      onLogin(result.user);
    } catch (error) {
      setMessage(error.message);
    }
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  return (
    <section className="login-view">
      <div className="login-stage" aria-hidden="true">
        <div className="stage-copy">
          <strong>See every vehicle before the route changes.</strong>
          <p>3D dispatch view with tracker pings, route pressure, service alerts, and fleet readiness signals.</p>
        </div>
        <div className="fleet-scene">
          <article className="fleet-photo photo-main" style={{ "--photo": "url('https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=1200&q=80')" }}>
            <span>Highway Fleet</span>
          </article>
          <article className="fleet-photo photo-side" style={{ "--photo": "url('https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=900&q=80')" }}>
            <span>Loading Bay</span>
          </article>
          <article className="fleet-photo photo-low" style={{ "--photo": "url('https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=900&q=80')" }}>
            <span>Urban Route</span>
          </article>
          <svg className="route-scan" viewBox="0 0 620 360" aria-hidden="true">
            <path d="M40 292 C126 206, 208 230, 286 146 S452 62, 574 106" />
            <path d="M68 318 C160 276, 252 306, 356 226 S486 176, 594 206" />
          </svg>
          <div className="scene-metric metric-one"><span>ETA Risk</span><strong>04</strong></div>
          <div className="scene-metric metric-two"><span>Moving</span><strong>18</strong></div>
        </div>
      </div>
      <form className="login-panel" onSubmit={submit}>
        <div className="login-brand">
          <div className="brand-sigil" aria-hidden="true">
            <span>TO</span>
            <i></i>
            <b></b>
          </div>
          <div className="brand-title">
            <span>TransitOps</span>
            <h1>Command Deck</h1>
            <p>Fleet intelligence workspace</p>
          </div>
        </div>
        <div className="login-copy">
          <h2>Access the control room</h2>
          <p>Coordinate tracking, dispatch, driver readiness, maintenance, and cost decisions from one live workspace.</p>
        </div>
        <label>Email
          <input type="email" value={form.email} onChange={(event) => update("email", event.target.value)} placeholder="admin@example.com" required />
        </label>
        <label>Password
          <input type="password" value={form.password} onChange={(event) => update("password", event.target.value)} placeholder="Enter admin password" required />
        </label>
        <label>Role
          <select value={form.role} onChange={(event) => update("role", event.target.value)}>
            <option>Fleet Manager</option>
            <option>Dispatcher</option>
            <option>Safety Officer</option>
            <option>Financial Analyst</option>
          </select>
        </label>
        <button className="primary-action" type="submit">Enter Workspace</button>
        <p className="form-message">{message}</p>
      </form>
    </section>
  );
}

function ViewRouter(props) {
  const views = {
    dashboard: Dashboard,
    fleet: Fleet,
    tracking: Tracking,
    drivers: Drivers,
    support: SupportDesk,
    trips: Trips,
    maintenance: Maintenance,
    finance: Finance,
    analytics: Analytics,
    settings: Settings
  };
  const Component = views[props.view] || Dashboard;
  return <Component {...props} />;
}

function filterRows(rows, query, fields) {
  const search = query.trim().toLowerCase();
  if (!search) return rows;
  return rows.filter((row) => fields.some((field) => String(row[field] || "").toLowerCase().includes(search)));
}

function Tracking({ data, query, mutate }) {
  const trackedVehicles = data.vehicles.filter((vehicle) => vehicle.location);
  const [vehicleNumber, setVehicleNumber] = useState(trackedVehicles[0]?.reg || "");

  useEffect(() => {
    if (query.trim()) setVehicleNumber(query);
  }, [query]);

  const search = normalizeVehicleNumber(vehicleNumber);
  const visibleVehicles = trackedVehicles.filter((vehicle) => {
    if (!search) return true;
    return normalizeVehicleNumber(vehicle.reg).includes(search)
      || normalizeVehicleNumber(vehicle.model).includes(search)
      || normalizeVehicleNumber(vehicle.trackerId).includes(search);
  });
  const selected = search ? visibleVehicles[0] || null : trackedVehicles[0] || null;
  const mapVehicles = search ? visibleVehicles : trackedVehicles;
  const selectedLocation = locationFor(selected);
  const selectedTrailPoints = selected
    ? (selectedLocation.trail || []).map((point) => `${point.x},${point.y}`).join(" ")
    : "";
  const moving = trackedVehicles.filter((vehicle) => Number(locationFor(vehicle).speedKph) > 0).length;
  const stale = trackedVehicles.filter((vehicle) => {
    const time = new Date(locationFor(vehicle).updatedAt).getTime();
    return Number.isFinite(time) && Date.now() - time > 30 * 60 * 1000;
  }).length;

  async function simulatePing() {
    if (!selected) return;
    const current = locationFor(selected);
    const nextLat = Number(current.lat || 23.03) + 0.004;
    const nextLng = Number(current.lng || 72.56) + 0.006;
    await mutate(
      () => api.patch(`/api/vehicles/${selected.id}/location`, {
        lat: nextLat,
        lng: nextLng,
        speedKph: selected.status === "Retired" ? 0 : 38,
        heading: "GPS Tracker Ping",
        zone: "Live Tracker",
        accuracyM: 11,
        trackerId: selected.trackerId,
        batteryPct: Math.max(12, Number(current.batteryPct || 96) - 1),
        ignition: selected.status !== "Retired"
      }),
      `Tracker ping received for ${selected.reg}.`
    );
  }

  return (
    <>
      <div className="toolbar">
        <div>
          <p className="eyebrow">Geo Tracker</p>
          <h2>Track by vehicle number</h2>
        </div>
        <div className="tracking-search">
          <input value={vehicleNumber} onChange={(event) => setVehicleNumber(event.target.value)} placeholder="GJ01AB9871" />
          <button className="secondary-action" type="button" onClick={simulatePing} disabled={!selected}>Simulate Ping</button>
        </div>
      </div>

      <div className="kpi-grid">
        <Kpi label="Tracked Vehicles" value={trackedVehicles.length} hint="geo trackers registered" />
        <Kpi label="Moving Now" value={moving} hint="speed above zero" tone="green" />
        <Kpi label="Stale Signals" value={stale} hint="older than 30 minutes" tone="amber" />
        <Kpi label="Selected Vehicle" value={selected?.reg || "-"} hint={selected?.trackerId || "No tracker"} tone="violet" />
      </div>

      <div className="tracking-layout">
        <section className="tracking-map panel">
          <div className="map-hud">
            <span>Fleet Grid</span>
            <strong>{selected?.reg || "No match"}</strong>
          </div>
          <svg className="map-base" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <rect className="map-zone zone-depot" x="12" y="58" width="24" height="18" rx="3" />
            <rect className="map-zone zone-service" x="40" y="70" width="22" height="14" rx="3" />
            <rect className="map-zone zone-north" x="58" y="13" width="25" height="16" rx="3" />
            <path className="road road-ring" d="M12 76 C26 54, 39 45, 52 38 S78 26, 91 14" />
            <path className="road road-primary" d="M10 50 C25 48, 38 51, 51 48 S74 38, 92 40" />
            <path className="road road-primary" d="M50 8 C47 23, 50 36, 53 50 S56 76, 51 92" />
            <path className="road road-secondary" d="M18 23 C30 33, 40 40, 52 49 S70 61, 83 76" />
            <path className="road road-secondary" d="M9 83 C24 82, 38 76, 52 70 S78 59, 92 58" />
            <circle className="hub-dot" cx="24" cy="67" r="2.4" />
            <circle className="hub-dot" cx="51" cy="77" r="2.4" />
            <circle className="hub-dot" cx="70" cy="21" r="2.4" />
          </svg>
          <div className="map-label north">North Hub</div>
          <div className="map-label depot">Main Depot</div>
          <div className="map-label workshop">Service Bay</div>
          <svg className="map-trails" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {mapVehicles.map((vehicle) => {
              const location = locationFor(vehicle);
              const points = (location.trail || []).map((point) => `${point.x},${point.y}`).join(" ");
              return points ? <polyline key={vehicle.id} className={selected?.id === vehicle.id ? "selected-trail" : ""} points={points} /> : null;
            })}
            {selectedTrailPoints && <polyline className="active-trail" points={selectedTrailPoints} />}
          </svg>
          {mapVehicles.map((vehicle) => {
            const location = locationFor(vehicle);
            const isSelected = selected?.id === vehicle.id;
            return (
              <button
                key={vehicle.id}
                className={`map-pin ${statusClass(vehicle.status)} ${isSelected ? "selected" : ""}`}
                style={{ left: `${location.x}%`, top: `${location.y}%` }}
                type="button"
                onClick={() => setVehicleNumber(vehicle.reg)}
                title={`${vehicle.reg} ${Math.round(Number(location.speedKph || 0))} km/h`}
              >
                <span>{vehicle.reg}</span>
              </button>
            );
          })}
          {!mapVehicles.length && <div className="map-empty">No vehicle found for this number.</div>}
          <div className="map-legend" aria-hidden="true">
            <span><i className="moving"></i>Moving</span>
            <span><i className="idle"></i>Idle</span>
            <span><i className="service"></i>Service</span>
          </div>
        </section>

        <section className="panel tracking-detail">
          <div className="panel-head">
            <div>
              <h3>{selected?.reg || "No vehicle found"}</h3>
              <p>{selected?.model || "Try another registration number"}</p>
            </div>
            {selected && <Status value={selected.status} />}
          </div>
          {selected && (
            <>
              <div className="tracker-plate">
                <strong>{Math.round(Number(selectedLocation.speedKph || 0))}</strong>
                <span>km/h</span>
              </div>
              <div className="telemetry-grid">
                <div><span>Tracker ID</span><strong>{selected.trackerId || selectedLocation.trackerId || "-"}</strong></div>
                <div><span>Last ping</span><strong>{formatPing(selectedLocation.updatedAt)}</strong></div>
                <div><span>Latitude</span><strong>{Number(selectedLocation.lat || 0).toFixed(5)}</strong></div>
                <div><span>Longitude</span><strong>{Number(selectedLocation.lng || 0).toFixed(5)}</strong></div>
                <div><span>Heading</span><strong>{selectedLocation.heading}</strong></div>
                <div><span>Zone</span><strong>{selectedLocation.zone}</strong></div>
                <div><span>Accuracy</span><strong>{Math.round(Number(selectedLocation.accuracyM || 0))} m</strong></div>
                <div><span>Battery</span><strong>{selectedLocation.batteryPct ?? "-"}%</strong></div>
              </div>
              <div className="tracking-list">
                {visibleVehicles.map((vehicle) => {
                  const location = locationFor(vehicle);
                  return (
                    <button key={vehicle.id} className={selected.id === vehicle.id ? "active" : ""} type="button" onClick={() => setVehicleNumber(vehicle.reg)}>
                      <span>{vehicle.reg}</span>
                      <strong>{Math.round(Number(location.speedKph || 0))} km/h</strong>
                      <small>{formatPing(location.updatedAt)}</small>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}

function Dashboard({ data }) {
  const { analytics, vehicles, drivers, supportTickets = [], trips } = data;
  const recentTrips = trips.slice(0, 5);
  const availableVehicles = vehicles.filter((v) => v.status === "Available").length;
  const blockedVehicles = vehicles.filter((v) => ["In Shop", "Retired"].includes(v.status)).length;
  const suspendedDrivers = drivers.filter((d) => d.status === "Suspended" || d.licenseStatus !== "Valid").length;
  const openDriverIssues = supportTickets.filter((ticket) => ticket.status !== "Resolved").length;
  return (
    <>
      <section className="mission-banner">
        <div>
          <p className="eyebrow">Live Operations Ledger</p>
          <h2>Every fleet decision backed by real-time command signals.</h2>
          <p>Dispatch locks assets, maintenance removes vehicles from assignment, finance events update reports, and tracker pings keep the control room current.</p>
        </div>
        <div className="mission-orbit" aria-hidden="true">
          <span></span><span></span><span></span><span></span>
        </div>
      </section>
      <div className="kpi-grid">
        <Kpi label="Active Vehicles" value={vehicles.filter((v) => v.status !== "Retired").length} hint="registered in operation" tone="green" />
        <Kpi label="Available Vehicles" value={vehicles.filter((v) => v.status === "Available").length} hint="ready for dispatch" />
        <Kpi label="Fleet Utilization" value={`${analytics.fleetUtilization}%`} hint="live assignment ratio" tone="violet" />
        <Kpi label="Operational Cost" value={money(analytics.operationalCost)} hint="fuel + maintenance + expense" tone="amber" />
      </div>
      <section className="ops-mesh">
        <article>
          <span>Ready Capacity</span>
          <strong>{availableVehicles}</strong>
          <p>Vehicles that can be assigned immediately.</p>
        </article>
        <article>
          <span>Blocked Assets</span>
          <strong>{blockedVehicles}</strong>
          <p>In shop or retired vehicles excluded from dispatch.</p>
        </article>
        <article>
          <span>Driver Risk</span>
          <strong>{suspendedDrivers}</strong>
          <p>Suspended or non-valid licenses guarded by RBAC rules.</p>
        </article>
        <article>
          <span>Driver Issues</span>
          <strong>{openDriverIssues}</strong>
          <p>Open requests waiting for admin office action.</p>
        </article>
      </section>
      <div className="grid-hero">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Live Trip Stream</h3>
              <p>Dispatch movement and status transitions.</p>
            </div>
          </div>
          <div className="route-board">
            {recentTrips.map((trip) => (
              <article className="route-card" key={trip.id}>
                <Status value={trip.status} />
                <div>
                  <strong>{trip.code}: {trip.source} to {trip.destination}</strong>
                  <p>{trip.vehicleModel} with {trip.driverName} - {trip.cargoKg} kg - {trip.distanceKm} km</p>
                </div>
                <strong>{trip.eta}</strong>
              </article>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Resource Balance</h3>
              <p>Vehicle and driver operating states.</p>
            </div>
          </div>
          <div className="bars">
            <Bar label="Vehicles" value={analytics.fleetUtilization} tone="cyan" />
            <Bar label="Drivers" value={Math.round((analytics.driversOnDuty / Math.max(drivers.length, 1)) * 100)} tone="green" />
            <Bar label="Cost Load" value={Math.min(Math.round(analytics.operationalCost / 500), 100)} tone="amber" />
            <Bar label="Safety" value={Math.round(drivers.reduce((sum, d) => sum + Number(d.safetyScore || 0), 0) / Math.max(drivers.length, 1))} tone="violet" />
          </div>
        </section>
      </div>
    </>
  );
}

function Fleet({ data, query, mutate, openModal }) {
  const rows = filterRows(data.vehicles, query, ["reg", "model", "trackerId", "type", "region", "status"]);
  return (
    <>
      <div className="toolbar">
        <div>
          <p className="eyebrow">Vehicle Registry</p>
          <h2>Fleet intelligence layer</h2>
        </div>
        <button className="secondary-action" type="button" onClick={() => openModal(vehicleModal(null, mutate))}>Add Vehicle</button>
      </div>
      <section className="panel">
        <Table headers={["Reg No", "Model", "Tracker", "Type", "Capacity", "Odometer", "Acquisition", "Region", "Status", "Actions"]} rows={rows.map((vehicle) => (
          <tr key={vehicle.id}>
            <td>{vehicle.reg}</td>
            <td><strong>{vehicle.model}</strong></td>
            <td>{vehicle.trackerId || "-"}</td>
            <td>{vehicle.type}</td>
            <td>{vehicle.capacityKg} kg</td>
            <td>{vehicle.odometer.toLocaleString("en-IN")}</td>
            <td>{money(vehicle.acquisitionCost)}</td>
            <td>{vehicle.region}</td>
            <td><Status value={vehicle.status} /></td>
            <td>
              <div className="inline-actions">
                <button className="mini-action" onClick={() => openModal(vehicleModal(vehicle, mutate))} type="button">Edit</button>
                <button className="mini-action" disabled={vehicle.status === "On Trip"} onClick={() => mutate(() => api.patch(`/api/vehicles/${vehicle.id}/status`, { status: vehicle.status === "Retired" ? "Available" : "Retired" }), "Vehicle status updated.")} type="button">
                  {vehicle.status === "Retired" ? "Restore" : "Retire"}
                </button>
              </div>
            </td>
          </tr>
        ))} />
      </section>
    </>
  );
}

function Drivers({ data, query, mutate, openModal }) {
  const rows = filterRows(data.drivers, query, ["name", "license", "category", "status", "licenseStatus"]);
  return (
    <>
      <div className="toolbar">
        <div>
          <p className="eyebrow">Safety Registry</p>
          <h2>Driver readiness and compliance</h2>
        </div>
        <button className="secondary-action" type="button" onClick={() => openModal(driverModal(null, mutate))}>Add Driver</button>
      </div>
      <section className="panel">
        <Table headers={["Driver", "License", "Class", "Expiry", "Contact", "Safety", "License", "Duty", "Actions"]} rows={rows.map((driver) => (
          <tr key={driver.id}>
            <td><strong>{driver.name}</strong></td>
            <td>{driver.license}</td>
            <td>{driver.category}</td>
            <td>{driver.expiry}</td>
            <td>{driver.contact}</td>
            <td>{driver.safetyScore}</td>
            <td><Status value={driver.licenseStatus} /></td>
            <td><Status value={driver.status} /></td>
            <td>
              <div className="inline-actions">
                <button className="mini-action" onClick={() => openModal(driverModal(driver, mutate))} type="button">Edit</button>
                <button className="mini-action" disabled={driver.status === "On Trip"} onClick={() => mutate(() => api.patch(`/api/drivers/${driver.id}/status`, driver.status === "Suspended" ? { status: "Available", licenseStatus: "Valid" } : { status: "Suspended", licenseStatus: "Suspended" }), "Driver status updated.")} type="button">
                  {driver.status === "Suspended" ? "Restore" : "Suspend"}
                </button>
              </div>
            </td>
          </tr>
        ))} />
      </section>
    </>
  );
}

function SupportDesk({ data, query, mutate }) {
  const tickets = data.supportTickets || [];
  const activeTickets = tickets.filter((ticket) => ticket.status !== "Resolved");
  const urgentTickets = activeTickets.filter((ticket) => ticket.priority === "Urgent");
  const reviewTickets = tickets.filter((ticket) => ticket.status === "In Review");
  const resolvedTickets = tickets.filter((ticket) => ticket.status === "Resolved");
  const rows = filterRows(tickets, query, ["ticketCode", "driverName", "vehicleReg", "vehicleModel", "category", "priority", "status", "message"]);
  const latestTickets = [...rows].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  const categories = [...new Set(tickets.map((ticket) => ticket.category))];

  function progressTicket(ticket, status) {
    return mutate(
      () => api.patch(`/api/support-tickets/${ticket.id}`, { status, officeNote: status === "Resolved" ? "Issue resolved by admin office." : "Admin office is reviewing this issue." }),
      status === "Resolved" ? `${ticket.ticketCode} resolved.` : `${ticket.ticketCode} moved to review.`
    );
  }

  return (
    <>
      <div className="toolbar">
        <div>
          <p className="eyebrow">Driver Help Desk</p>
          <h2>Query and issue status board</h2>
        </div>
      </div>

      <div className="kpi-grid">
        <Kpi label="Open Issues" value={activeTickets.length} hint="waiting for office action" tone="amber" />
        <Kpi label="Urgent Issues" value={urgentTickets.length} hint="needs fast response" tone="violet" />
        <Kpi label="In Review" value={reviewTickets.length} hint="office is working now" tone="green" />
        <Kpi label="Resolved" value={resolvedTickets.length} hint="closed driver queries" />
      </div>

      <div className="support-layout">
        <section className="panel support-queue">
          <div className="panel-head">
            <div>
              <h3>Support Queue</h3>
              <p>Issues received by call, radio, WhatsApp, or office message.</p>
            </div>
          </div>
          <div className="support-ticket-list">
            {latestTickets.length ? latestTickets.map((ticket) => (
              <article className={`support-ticket ${statusClass(ticket.priority)}`} key={ticket.id}>
                <div className="support-ticket-head">
                  <div>
                    <strong>{ticket.ticketCode}</strong>
                    <span>{ticket.driverName} / {ticket.vehicleReg}</span>
                  </div>
                  <Status value={ticket.status} />
                </div>
                <p>{ticket.message}</p>
                <div className="support-meta">
                  <span>{ticket.category}</span>
                  <span>{ticket.priority}</span>
                  <span>{ticket.channel}</span>
                  <span>{formatPing(ticket.updatedAt || ticket.createdAt)}</span>
                </div>
                <div className="support-note">{ticket.officeNote || "Waiting for office note."}</div>
                <div className="inline-actions">
                  <button className="mini-action" disabled={ticket.status === "In Review" || ticket.status === "Resolved"} onClick={() => progressTicket(ticket, "In Review")} type="button">Review</button>
                  <button className="mini-action" disabled={ticket.status === "Resolved"} onClick={() => progressTicket(ticket, "Resolved")} type="button">Resolve</button>
                </div>
              </article>
            )) : <div className="empty-state">No support issues found.</div>}
          </div>
        </section>

        <section className="panel support-status-panel">
          <div className="panel-head">
            <div>
              <h3>Office Channels</h3>
              <p>Driver contact methods tracked outside the app.</p>
            </div>
          </div>
          <div className="support-lanes">
            <article>
              <span>Phone / WhatsApp</span>
              <strong>{tickets.filter((ticket) => ["Phone", "WhatsApp"].includes(ticket.channel)).length}</strong>
              <p>Calls and messages received by the admin office.</p>
            </article>
            <article>
              <span>Radio / Office</span>
              <strong>{tickets.filter((ticket) => ["Radio", "App"].includes(ticket.channel)).length}</strong>
              <p>Operational queries logged from internal channels.</p>
            </article>
            {categories.map((category) => (
              <article key={category}>
                <span>{category}</span>
                <strong>{tickets.filter((ticket) => ticket.category === category).length}</strong>
                <p>{activeTickets.filter((ticket) => ticket.category === category).length} active right now.</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

function Trips({ data, query, mutate }) {
  const vehicles = data.vehicles.filter((vehicle) => vehicle.status === "Available");
  const drivers = data.drivers.filter((driver) => driver.status === "Available" && driver.licenseStatus === "Valid");
  const [form, setForm] = useState({
    source: "Godownpur Depot",
    destination: "Ambedhalli Hub",
    vehicleId: vehicles[0]?.id || "",
    driverId: drivers[0]?.id || "",
    cargoKg: 450,
    distanceKm: 35
  });
  const vehicleChoices = vehicles.map((vehicle) => vehicle.id).join("|");
  const driverChoices = drivers.map((driver) => driver.id).join("|");

  useEffect(() => {
    setForm((current) => ({
      ...current,
      vehicleId: vehicles.some((vehicle) => vehicle.id === current.vehicleId) ? current.vehicleId : vehicles[0]?.id || "",
      driverId: drivers.some((driver) => driver.id === current.driverId) ? current.driverId : drivers[0]?.id || ""
    }));
  }, [vehicleChoices, driverChoices]);

  const selectedVehicle = data.vehicles.find((vehicle) => vehicle.id === form.vehicleId);
  const blocked = !selectedVehicle || !form.driverId || Number(form.cargoKg) > Number(selectedVehicle.capacityKg || 0);
  const rows = filterRows(data.trips, query, ["code", "source", "destination", "vehicleModel", "driverName", "status"]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    await mutate(() => api.post("/api/trips/dispatch", form), "Trip dispatched. Vehicle and driver moved to On Trip.");
  }

  return (
    <div className="split">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Dispatch Console</h3>
            <p>Only available vehicles and valid available drivers are shown.</p>
          </div>
        </div>
        <form className="form-grid" onSubmit={submit}>
          <label className="span">Source
            <input value={form.source} onChange={(event) => update("source", event.target.value)} />
          </label>
          <label className="span">Destination
            <input value={form.destination} onChange={(event) => update("destination", event.target.value)} />
          </label>
          <label>Vehicle
            <select value={form.vehicleId} onChange={(event) => update("vehicleId", event.target.value)}>
              {vehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.model} - {vehicle.capacityKg} kg</option>)}
            </select>
          </label>
          <label>Driver
            <select value={form.driverId} onChange={(event) => update("driverId", event.target.value)}>
              {drivers.map((driver) => <option value={driver.id} key={driver.id}>{driver.name} - score {driver.safetyScore}</option>)}
            </select>
          </label>
          <label>Cargo Weight (kg)
            <input type="number" value={form.cargoKg} onChange={(event) => update("cargoKg", Number(event.target.value))} />
          </label>
          <label>Planned Distance (km)
            <input type="number" value={form.distanceKm} onChange={(event) => update("distanceKm", Number(event.target.value))} />
          </label>
          <div className={`validation-card span ${blocked ? "blocked" : ""}`}>
            {blocked ? "Dispatch blocked: choose available resources and keep cargo within capacity." : "Dispatch validation passed. Status transitions will happen automatically."}
          </div>
          <button className="secondary-action span" disabled={blocked} type="submit">Dispatch Trip</button>
        </form>
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Trip Control Board</h3>
            <p>Complete or cancel dispatched trips to restore resources.</p>
          </div>
        </div>
        <Table headers={["Trip", "Route", "Asset", "Cargo", "Status", "Actions"]} rows={rows.map((trip) => (
          <tr key={trip.id}>
            <td><strong>{trip.code}</strong></td>
            <td>{trip.source} to {trip.destination}</td>
            <td>{trip.vehicleModel} / {trip.driverName}</td>
            <td>{trip.cargoKg} kg</td>
            <td><Status value={trip.status} /></td>
            <td>
              <div className="inline-actions">
                <button className="mini-action" disabled={trip.status !== "Dispatched"} onClick={() => mutate(() => api.patch(`/api/trips/${trip.id}/complete`), "Trip completed. Resources restored.")} type="button">Complete</button>
                <button className="mini-action" disabled={trip.status !== "Dispatched"} onClick={() => mutate(() => api.patch(`/api/trips/${trip.id}/cancel`), "Trip cancelled. Resources restored.")} type="button">Cancel</button>
              </div>
            </td>
          </tr>
        ))} />
      </section>
    </div>
  );
}

function Maintenance({ data, mutate }) {
  const vehicles = data.vehicles.filter((vehicle) => !["Retired", "On Trip"].includes(vehicle.status));
  const [form, setForm] = useState({ vehicleId: vehicles[0]?.id || "", service: "Oil Change", cost: 3500, date: today(), status: "In Shop" });
  const vehicleChoices = vehicles.map((vehicle) => vehicle.id).join("|");

  useEffect(() => {
    setForm((current) => ({
      ...current,
      vehicleId: vehicles.some((vehicle) => vehicle.id === current.vehicleId) ? current.vehicleId : vehicles[0]?.id || ""
    }));
  }, [vehicleChoices]);

  async function submit(event) {
    event.preventDefault();
    await mutate(() => api.post("/api/maintenance", form), "Maintenance record created. Vehicle status synced.");
  }

  return (
    <div className="split">
      <section className="panel">
        <div className="panel-head"><div><h3>Maintenance Workflow</h3><p>Active service removes vehicles from dispatch.</p></div></div>
        <form className="form-grid" onSubmit={submit}>
          <label>Vehicle
            <select value={form.vehicleId} onChange={(event) => setForm({ ...form, vehicleId: event.target.value })}>
              {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.model}</option>)}
            </select>
          </label>
          <label>Service
            <input value={form.service} onChange={(event) => setForm({ ...form, service: event.target.value })} />
          </label>
          <label>Cost
            <input type="number" value={form.cost} onChange={(event) => setForm({ ...form, cost: Number(event.target.value) })} />
          </label>
          <label>Date
            <input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
          </label>
          {!vehicles.length && <div className="validation-card blocked span">No vehicles are currently eligible for service.</div>}
          <button className="secondary-action span" disabled={!vehicles.length} type="submit">Create Service Record</button>
        </form>
      </section>
      <section className="panel">
        <div className="panel-head"><div><h3>Service Logs</h3><p>Close an active log to restore availability.</p></div></div>
        <Table headers={["Vehicle", "Service", "Cost", "Date", "Status", "Action"]} rows={data.maintenanceLogs.map((log) => (
          <tr key={log.id}>
            <td>{log.vehicleModel}</td>
            <td>{log.service}</td>
            <td>{money(log.cost)}</td>
            <td>{log.date}</td>
            <td><Status value={log.status} /></td>
            <td><button className="mini-action" disabled={log.status !== "In Shop"} onClick={() => mutate(() => api.patch(`/api/maintenance/${log.id}/close`), "Maintenance closed. Vehicle available again.")} type="button">Close</button></td>
          </tr>
        ))} />
      </section>
    </div>
  );
}

function Finance({ data, mutate }) {
  const vehicles = data.vehicles.filter((vehicle) => vehicle.status !== "Retired");
  const [fuel, setFuel] = useState({ vehicleId: vehicles[0]?.id || "", date: today(), litres: 30, cost: 2760, distanceKm: 240 });
  const [expense, setExpense] = useState({ tripCode: "TR001", vehicleModel: vehicles[0]?.model || "VAN-05", type: "Toll", amount: 140, status: "Open" });
  const vehicleChoices = vehicles.map((vehicle) => vehicle.id).join("|");

  useEffect(() => {
    setFuel((current) => ({
      ...current,
      vehicleId: vehicles.some((vehicle) => vehicle.id === current.vehicleId) ? current.vehicleId : vehicles[0]?.id || ""
    }));
    setExpense((current) => ({
      ...current,
      vehicleModel: vehicles.some((vehicle) => vehicle.model === current.vehicleModel) ? current.vehicleModel : vehicles[0]?.model || ""
    }));
  }, [vehicleChoices]);

  return (
    <div className="split">
      <section className="panel">
        <div className="panel-head"><div><h3>Cost Capture</h3><p>Fuel and expense entries feed analytics automatically.</p></div></div>
        <form className="form-grid" onSubmit={(event) => { event.preventDefault(); mutate(() => api.post("/api/fuel", fuel), "Fuel log saved."); }}>
          <label>Vehicle
            <select value={fuel.vehicleId} onChange={(event) => setFuel({ ...fuel, vehicleId: event.target.value })}>
              {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.model}</option>)}
            </select>
          </label>
          <label>Date<input type="date" value={fuel.date} onChange={(event) => setFuel({ ...fuel, date: event.target.value })} /></label>
          <label>Litres<input type="number" value={fuel.litres} onChange={(event) => setFuel({ ...fuel, litres: Number(event.target.value) })} /></label>
          <label>Cost<input type="number" value={fuel.cost} onChange={(event) => setFuel({ ...fuel, cost: Number(event.target.value) })} /></label>
          <label className="span">Distance<input type="number" value={fuel.distanceKm} onChange={(event) => setFuel({ ...fuel, distanceKm: Number(event.target.value) })} /></label>
          {!vehicles.length && <div className="validation-card blocked span">No active vehicles are available for cost capture.</div>}
          <button className="secondary-action span" disabled={!vehicles.length} type="submit">Save Fuel Log</button>
        </form>
        <form className="form-grid" onSubmit={(event) => { event.preventDefault(); mutate(() => api.post("/api/expenses", expense), "Expense saved."); }}>
          <label>Trip Code<input value={expense.tripCode} onChange={(event) => setExpense({ ...expense, tripCode: event.target.value })} /></label>
          <label>Vehicle Model<input value={expense.vehicleModel} onChange={(event) => setExpense({ ...expense, vehicleModel: event.target.value })} /></label>
          <label>Type<input value={expense.type} onChange={(event) => setExpense({ ...expense, type: event.target.value })} /></label>
          <label>Amount<input type="number" value={expense.amount} onChange={(event) => setExpense({ ...expense, amount: Number(event.target.value) })} /></label>
          <button className="primary-action span" type="submit">Save Expense</button>
        </form>
      </section>
      <section className="panel">
        <div className="panel-head"><div><h3>Finance Ledger</h3><p>Latest fuel and expense events.</p></div></div>
        <Table headers={["Type", "Vehicle", "Details", "Amount"]} rows={[
          ...data.fuelLogs.map((log) => <tr key={log.id}><td>Fuel</td><td>{log.vehicleModel}</td><td>{log.litres} L / {log.distanceKm} km</td><td>{money(log.cost)}</td></tr>),
          ...data.expenses.map((item) => <tr key={item.id}><td>{item.type}</td><td>{item.vehicleModel}</td><td>{item.tripCode} / {item.status}</td><td>{money(item.amount)}</td></tr>)
        ]} />
      </section>
    </div>
  );
}

function Analytics({ data }) {
  const { analytics } = data;
  const chartValues = [38, 54, 49, 68, 61, 78, 72];
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");

  async function exportCsv() {
    setExporting(true);
    setExportMessage("");
    try {
      const response = await api.raw("/api/reports.csv", { headers: { accept: "text/csv" } });
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "transitops-report.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      setExportMessage(error.message);
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <div className="toolbar">
        <div>
          <p className="eyebrow">Reports</p>
          <h2>Operational intelligence</h2>
        </div>
        <button className="secondary-action" type="button" onClick={exportCsv}>{exporting ? "Preparing" : "Export CSV"}</button>
      </div>
      {exportMessage && <div className="notice inline-notice">{exportMessage}</div>}
      <div className="kpi-grid">
        <Kpi label="Fuel Efficiency" value={`${analytics.fuelEfficiency} km/l`} hint="distance divided by fuel" />
        <Kpi label="Fleet Utilization" value={`${analytics.fleetUtilization}%`} hint="active over usable fleet" tone="green" />
        <Kpi label="Operational Cost" value={money(analytics.operationalCost)} hint="tracked cost base" tone="amber" />
        <Kpi label="Vehicle ROI" value={`${analytics.roi}%`} hint="revenue minus operating cost" tone="violet" />
      </div>
      <div className="grid-hero">
        <section className="panel">
          <div className="panel-head"><div><h3>Monthly Movement Index</h3><p>Prototype trend for operational growth.</p></div></div>
          <div className="chart">{chartValues.map((value) => <span key={value} style={{ height: `${value}%` }}></span>)}</div>
        </section>
        <section className="panel">
          <div className="panel-head"><div><h3>Cost Pressure</h3><p>Top operating categories.</p></div></div>
          <div className="bars">
            <Bar label="Fuel" value={62} tone="cyan" />
            <Bar label="Service" value={84} tone="amber" />
            <Bar label="Tolls" value={24} tone="violet" />
          </div>
        </section>
      </div>
    </>
  );
}

function Settings({ data }) {
  const matrix = [
    ["Fleet Manager", "Manage", "View", "Manage", "View", "Manage", "View", "Admin"],
    ["Dispatcher", "View", "-", "Manage", "Manage", "-", "View", "-"],
    ["Safety Officer", "-", "Manage", "View", "View", "-", "View", "-"],
    ["Financial Analyst", "View", "-", "-", "-", "Manage", "Manage", "-"]
  ];
  return (
    <div className="grid-hero">
      <section className="panel">
        <div className="panel-head"><div><h3>Platform Settings</h3><p>Current workspace configuration.</p></div></div>
        <div className="summary-strip">
          <div><strong>{data.settings.depot}</strong><span>Depot</span></div>
          <div><strong>{data.settings.currency}</strong><span>Currency</span></div>
          <div><strong>Live Sync</strong><span>System status</span></div>
        </div>
      </section>
      <section className="panel">
        <div className="panel-head"><div><h3>RBAC Matrix</h3><p>Role-based permissions used by the application.</p></div></div>
        <Table headers={["Role", "Fleet", "Drivers", "Support", "Trips", "Finance", "Analytics", "Settings"]} rows={matrix.map((row) => (
          <tr key={row[0]}>{row.map((cell) => <td key={cell}>{cell}</td>)}</tr>
        ))} />
      </section>
    </div>
  );
}

function Bar({ label, value, tone }) {
  return (
    <div className="bar-row">
      <span>{label}</span>
      <div className="bar-track"><div className={`bar-fill ${tone}`} style={{ width: `${Math.min(value, 100)}%` }}></div></div>
      <strong>{value}%</strong>
    </div>
  );
}

function vehicleModal(vehicle, mutate) {
  const values = vehicle || { reg: "", model: "", trackerId: "", type: "Van", capacityKg: 500, odometer: 0, acquisitionCost: 0, region: "West", status: "Available" };
  return {
    title: vehicle ? "Edit Vehicle" : "Add Vehicle",
    values,
    fields: [
      ["reg", "Registration No."],
      ["model", "Vehicle Model"],
      ["trackerId", "Geo Tracker ID"],
      ["type", "Type", "select", ["Van", "Truck", "Auto"]],
      ["capacityKg", "Capacity (kg)", "number"],
      ["odometer", "Odometer", "number"],
      ["acquisitionCost", "Acquisition Cost", "number"],
      ["region", "Region"],
      ["status", "Status", "select", ["Available", "On Trip", "In Shop", "Retired"]]
    ],
    submit: (body) => mutate(() => vehicle ? api.put(`/api/vehicles/${vehicle.id}`, body) : api.post("/api/vehicles", body), vehicle ? "Vehicle updated." : "Vehicle created.")
  };
}

function driverModal(driver, mutate) {
  const values = driver || { name: "", license: "", category: "LMV", expiry: "2027-12-31", contact: "", safetyScore: 90, licenseStatus: "Valid", status: "Available" };
  return {
    title: driver ? "Edit Driver" : "Add Driver",
    values,
    fields: [
      ["name", "Driver Name"],
      ["license", "License No."],
      ["category", "Category", "select", ["LMV", "HMV"]],
      ["expiry", "Expiry", "date"],
      ["contact", "Contact"],
      ["safetyScore", "Safety Score", "number"],
      ["licenseStatus", "License Status", "select", ["Valid", "Expiring Soon", "Expired", "Suspended"]],
      ["status", "Duty Status", "select", ["Available", "On Trip", "Off Duty", "Suspended"]]
    ],
    submit: (body) => mutate(() => driver ? api.put(`/api/drivers/${driver.id}`, body) : api.post("/api/drivers", body), driver ? "Driver updated." : "Driver created.")
  };
}

function FormModal({ modal, close }) {
  const [values, setValues] = useState(modal.values);

  function update(field, value, type) {
    setValues((current) => ({ ...current, [field]: type === "number" ? Number(value) : value }));
  }

  function submit(event) {
    event.preventDefault();
    modal.submit(values);
  }

  return (
    <div className="modal-overlay">
      <section className="modal" role="dialog" aria-modal="true">
        <header>
          <h2>{modal.title}</h2>
          <button className="icon-action" type="button" onClick={close}>x</button>
        </header>
        <form className="form-grid" onSubmit={submit}>
          {modal.fields.map(([field, label, type = "text", options]) => (
            <label key={field}>{label}
              {type === "select" ? (
                <select value={values[field] || ""} onChange={(event) => update(field, event.target.value, type)}>
                  {options.map((option) => <option key={option}>{option}</option>)}
                </select>
              ) : (
                <input type={type} value={values[field] ?? ""} onChange={(event) => update(field, event.target.value, type)} />
              )}
            </label>
          ))}
          <div className="action-row">
            <button className="secondary-action" type="submit">Save</button>
            <button className="ghost-action" type="button" onClick={close}>Cancel</button>
          </div>
        </form>
      </section>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
