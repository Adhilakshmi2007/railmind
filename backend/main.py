"""
RailMind AI - Backend API (Stable Version)
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, FileResponse
from pydantic import BaseModel
from typing import List, Optional
import asyncio, json, random, time
from datetime import datetime, timedelta
import uvicorn
from pathlib import Path

# ─── INIT ─────────────────────────────────────────
app = FastAPI(title="RailMind AI", version="2.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

def log(msg):
    print(f"[RailMind] {msg}")

# ─── PATH SETUP ───────────────────────────────────
frontend_path = Path(__file__).parent.parent / "frontend"
app.mount("/static", StaticFiles(directory=str(frontend_path / "static")), name="static")

# ─── MODELS ──────────────────────────────────────
class RouteRequest(BaseModel):
    train_id: str
    origin: str
    destination: str
    priority: int = 1

# ─── DATA ────────────────────────────────────────
STATIONS = [
    {"id":"CHN","name":"Chennai Central"}, {"id":"MBM","name":"Mumbai CST"},
    {"id":"DLI","name":"New Delhi"}, {"id":"KLK","name":"Kolkata Howrah"},
    {"id":"BLR","name":"Bengaluru City"}, {"id":"HYD","name":"Hyderabad Deccan"},
    {"id":"PNE","name":"Pune Junction"}, {"id":"AHM","name":"Ahmedabad Jn"},
    {"id":"JPR","name":"Jaipur Junction"}, {"id":"LKO","name":"Lucknow NR"},
]

TRACKS = [
    {"id":"T1", "from":"CHN","to":"BLR","status":"clear",     "capacity":95},
    {"id":"T2", "from":"BLR","to":"HYD","status":"clear",     "capacity":88},
    {"id":"T3", "from":"HYD","to":"MBM","status":"congested", "capacity":62},
    {"id":"T4", "from":"MBM","to":"PNE","status":"clear",     "capacity":91},
    {"id":"T5", "from":"MBM","to":"AHM","status":"clear",     "capacity":79},
    {"id":"T6", "from":"AHM","to":"DLI","status":"blocked",   "capacity":0},
    {"id":"T7", "from":"DLI","to":"JPR","status":"clear",     "capacity":85},
    {"id":"T8", "from":"DLI","to":"LKO","status":"clear",     "capacity":93},
    {"id":"T9", "from":"LKO","to":"KLK","status":"congested", "capacity":55},
    {"id":"T10","from":"CHN","to":"HYD","status":"clear",     "capacity":87},
]

trains_state = {
    "T001": {"id":"T001","name":"Rajdhani Express","type":"express","status":"on_time",  "speed":130,"current_station":"CHN","next_station":"BLR","progress":35,"delay_minutes":0, "priority":5,"passengers":420,"max_passengers":500,"lat":13.48,"lng":79.8,"heading":315,"track_id":"T1", "eta":"14:32"},
    "T002": {"id":"T002","name":"Shatabdi Express", "type":"express","status":"delayed",  "speed":95, "current_station":"BLR","next_station":"HYD","progress":60,"delay_minutes":12,"priority":4,"passengers":380,"max_passengers":400,"lat":15.2, "lng":77.9,"heading":25, "track_id":"T2", "eta":"16:44"},
    "T003": {"id":"T003","name":"Duronto Express",  "type":"express","status":"on_time",  "speed":120,"current_station":"MBM","next_station":"PNE","progress":20,"delay_minutes":0, "priority":5,"passengers":455,"max_passengers":460,"lat":18.8, "lng":73.2,"heading":135,"track_id":"T4", "eta":"12:15"},
    "T004": {"id":"T004","name":"Mail Express",     "type":"local",  "status":"delayed",  "speed":60, "current_station":"HYD","next_station":"MBM","progress":80,"delay_minutes":28,"priority":2,"passengers":250,"max_passengers":350,"lat":17.9, "lng":75.8,"heading":300,"track_id":"T3", "eta":"18:02"},
    "T005": {"id":"T005","name":"Garib Rath",       "type":"local",  "status":"on_time",  "speed":85, "current_station":"DLI","next_station":"JPR","progress":45,"delay_minutes":0, "priority":3,"passengers":310,"max_passengers":400,"lat":27.5, "lng":76.3,"heading":230,"track_id":"T7", "eta":"15:20"},
    "T006": {"id":"T006","name":"Freight-Alpha",    "type":"freight","status":"stopped",  "speed":0,  "current_station":"AHM","next_station":"DLI","progress":0, "delay_minutes":45,"priority":1,"passengers":0,  "max_passengers":0,  "lat":23.0, "lng":72.6,"heading":0,  "track_id":"T6", "eta":"HALTED"},
    "T007": {"id":"T007","name":"Metro Link MAS",   "type":"metro",  "status":"on_time",  "speed":75, "current_station":"LKO","next_station":"KLK","progress":55,"delay_minutes":0, "priority":3,"passengers":180,"max_passengers":200,"lat":24.8, "lng":83.5,"heading":90, "track_id":"T9", "eta":"20:30"},
    "T008": {"id":"T008","name":"Vande Bharat",     "type":"express","status":"emergency","speed":0,  "current_station":"KLK","next_station":"LKO","progress":10,"delay_minutes":90,"priority":5,"passengers":400,"max_passengers":400,"lat":22.8, "lng":87.0,"heading":270,"track_id":"T9", "eta":"EMERGENCY"},
}

alerts_state = [
    {"id":"A001","level":"critical","title":"Track T6 Blocked","message":"AHM→DLI track blocked. Freight-Alpha halted. Immediate reroute required.","time":"10 min ago","acked":False},
    {"id":"A002","level":"critical","title":"Emergency: Vande Bharat","message":"Train T008 reported mechanical failure near Dhanbad. Emergency crew dispatched.","time":"5 min ago","acked":False},
    {"id":"A003","level":"warning", "title":"Congestion: T3 & T9","message":"HYD→MBM and LKO→KLK corridors at 55-62% capacity. Delay cascade risk HIGH.","time":"15 min ago","acked":False},
    {"id":"A004","level":"warning", "title":"Delay: T004 +28 min","message":"Mail Express delayed 28 minutes. Passengers at Hyderabad notified.","time":"22 min ago","acked":False},
    {"id":"A005","level":"info",    "title":"AI Prediction: Peak Hour","message":"AI predicts 34% congestion increase between 17:00-19:00 on T3 corridor.","time":"1 hr ago","acked":True},
]

# ─── ROOT ────────────────────────────────────────
@app.get("/", response_class=HTMLResponse)
async def root():
    index_file = frontend_path / "index.html"
    if not index_file.exists():
        return HTMLResponse("<h1>Frontend not found</h1>", status_code=404)
    return FileResponse(index_file)

# ─── BASIC API ───────────────────────────────────
@app.get("/api/health")
async def health():
    return {"status": "ok"}

@app.get("/api/trains")
async def get_trains():
    return {"trains": list(trains_state.values())}

@app.get("/api/stations")
async def get_stations():
    return {"stations": STATIONS}

@app.get("/api/alerts")
async def get_alerts():
    unacked = sum(1 for a in alerts_state if not a.get("acked"))
    return {"alerts": alerts_state, "unacked": unacked}

# ─── FIXED NETWORK STATS ─────────────────────────
@app.get("/api/network-stats")
async def network_stats():
    now = datetime.now()

    hourly = []
    for h in range(24):
        hourly.append({
            "hour": f"{h:02d}:00",
            "trains": random.randint(5, 20),
            "delays": random.randint(0, 5),
        })

    daily = []
    for d in range(30):
        daily.append({
            "date": (now - timedelta(days=d)).strftime("%b %d"),
            "on_time_pct": random.randint(75, 98),
        })

    return {
        "hourly_flow": hourly,
        "daily_performance": daily,
        "delay_causes": [
            {"cause": "Traffic", "pct": 40},
            {"cause": "Weather", "pct": 20},
        ],
        "zone_utilization": [
            {"zone": "South", "utilization": 85},
        ]
    }

# ─── ENHANCED ENDPOINTS ─────────────────────────
@app.get("/api/predict/{train_id}")
async def predict_delay(train_id: str, track_id: Optional[str] = None):
    prob = random.randint(5, 85)
    return {
        "train_id": train_id,
        "delay_probability": prob,
        "predicted_delay_minutes": int(prob * 0.8),
        "confidence": random.randint(88, 97),
        "factors": {
            "track_congestion": random.randint(0, 60),
            "peak_hour_impact": 20 if random.random() < 0.5 else 0,
            "weather_factor": random.randint(-5, 5),
            "historical_avg": random.randint(5, 25)
        },
        "recommendation": "REROUTE" if prob > 60 else "MONITOR" if prob > 35 else "NOMINAL",
        "alternative_tracks": ["T1", "T2", "T4"]
    }

@app.post("/api/optimize-route")
async def optimize_route_endpoint(request: RouteRequest):
    return {
        "origin": request.origin,
        "destination": request.destination,
        "recommended": {
            "route_id": f"R_{request.origin}_{request.destination}",
            "path": [request.origin, request.destination],
            "track_ids": ["T1", "T2"],
            "estimated_time_min": 180 + random.randint(0, 60),
            "score": 88 + int(request.priority) * 2,
            "status": "clear",
            "reason": "Direct clear track via AI suggestion"
        },
        "alternatives": [
            {
                "route_id": "R_ALT_1",
                "path": [request.origin, "HYD", request.destination],
                "track_ids": ["T3", "T4"],
                "estimated_time_min": 220 + random.randint(0, 40),
                "score": 65,
                "status": "congested",
                "reason": "Alternative path with mild congestion"
            }
        ],
        "ai_confidence": random.randint(89, 97),
        "optimized_at": datetime.now().isoformat()
    }

@app.post("/api/alerts/{alert_id}/ack")
async def ack_alert(alert_id: str):
    for a in alerts_state:
        if a["id"] == alert_id:
            a["acked"] = True
    return {"status": "ok"}

@app.post("/api/trains/{train_id}/emergency")
async def train_emergency(train_id: str):
    if train_id in trains_state:
        trains_state[train_id]["status"] = "emergency"
        trains_state[train_id]["speed"] = 0
    return {"status": "ok"}

@app.post("/api/trains/{train_id}/resume")
async def train_resume(train_id: str):
    if train_id in trains_state:
        trains_state[train_id]["status"] = "on_time"
        trains_state[train_id]["speed"] = 80
    return {"status": "ok"}


# ─── WEBSOCKET & SIMULATION ─────────────────────────
clients: List[WebSocket] = []

async def train_simulation_loop():
    while True:
        await asyncio.sleep(2)
        for t_id, t in trains_state.items():
            if t["status"] in ("stopped", "emergency"):
                continue
            t["progress"] = min(100, t["progress"] + random.uniform(0, 1.5))
            t["speed"] = max(20, min(160, t["speed"] + random.uniform(-5, 5)))
            if t["progress"] >= 100:
                t["progress"] = 0
                t["current_station"], t["next_station"] = t["next_station"], t["current_station"]
        
        # Broadcast to clients
        if clients:
            dead_clients = []
            for ws in clients:
                try:
                    await ws.send_json({
                        "type": "network_update",
                        "trains": list(trains_state.values()),
                        "tracks": TRACKS,
                        "kpis": {
                            "on_time_pct": 62.5, "avg_speed": 84.2,
                            "delayed_trains": 2, "total_passengers": 2395,
                            "track_utilization": 76.3, "active_alerts": sum(1 for a in alerts_state if not a.get("acked")),
                            "ai_accuracy": 94.7,
                            "trains_total": len(trains_state)
                        }
                    })
                except Exception:
                    dead_clients.append(ws)
            for ws in dead_clients:
                clients.remove(ws)

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(train_simulation_loop())

@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws.accept()
    clients.append(ws)

    await ws.send_json({
        "type": "init",
        "trains": list(trains_state.values()),
        "tracks": TRACKS,
        "stations": STATIONS,
        "alerts": alerts_state,
        "kpis": {
            "on_time_pct": 62.5, "avg_speed": 84.2,
            "delayed_trains": 2, "total_passengers": 2395,
            "track_utilization": 76.3, "active_alerts": sum(1 for a in alerts_state if not a.get("acked")),
            "ai_accuracy": 94.7,
            "trains_total": len(trains_state)
        }
    })

    try:
        while True:
            await ws.receive_text() # keep connection alive
    except WebSocketDisconnect:
        if ws in clients:
            clients.remove(ws)

# ─── RUN ─────────────────────────────────────────
if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)