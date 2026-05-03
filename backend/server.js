const express = require('express');
const cors = require('cors');
const http = require('http');
const WebSocket = require('ws');
const sqlite3 = require('sqlite3').verbose();

const app = express();
app.use(cors());
app.use(express.json());

const db = new sqlite3.Database('./backend/windfarm.db', (err) => {
    if (err) console.error('Помилка підключення до БД:', err.message);
    else console.log('Підключено до бази даних SQLite.');
});

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS metrics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp INTEGER,
        wind_speed REAL,
        total_power REAL,
        wind_direction INTEGER,
        capacity_factor REAL,
        turbines TEXT
    )`);
});

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

function generateWindFarmData() {
    const windSpeed = 3 + Math.random() * 17; 
    
    const windDirection = Math.floor(Math.random() * 360); 
    
    let totalPower = 0;
    const turbines = [];
    
    for (let i = 0; i < 10; i++) {
        let power = windSpeed > 4 ? (windSpeed / 20) * 2 + (Math.random() * 0.2 - 0.1) : 0;
        if (power > 2) power = 2; 
        if (power < 0) power = 0;
        
        turbines.push(Number(power.toFixed(2)));
        totalPower += power;
    }

    const capacityFactor = (totalPower / 20) * 100; 

    return {
        timestamp: Date.now(),
        wind_speed: Number(windSpeed.toFixed(1)),
        total_power: Number(totalPower.toFixed(2)),
        wind_direction: windDirection,
        capacity_factor: Number(capacityFactor.toFixed(1)),
        turbines: turbines 
    };
}

app.get('/api/data/history', (req, res) => {
    db.all(`SELECT * FROM metrics ORDER BY timestamp DESC LIMIT 50`, [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        const formattedRows = rows.map(row => ({
            ...row,
            turbines: JSON.parse(row.turbines)
        })).reverse(); 
        
        res.json(formattedRows);
    });
});

wss.on('connection', (ws) => {
    console.log('Новий клієнт підключився до WebSocket');
    
    ws.on('close', () => console.log('Клієнт відключився'));
});

setInterval(() => {
    const data = generateWindFarmData();
    
    const stmt = db.prepare(`INSERT INTO metrics (timestamp, wind_speed, total_power, wind_direction, capacity_factor, turbines) VALUES (?, ?, ?, ?, ?, ?)`);
    stmt.run(data.timestamp, data.wind_speed, data.total_power, data.wind_direction, data.capacity_factor, JSON.stringify(data.turbines));
    stmt.finalize();

    wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
        }
    });
}, 2000); 

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`Сервер працює на порту ${PORT}`);
    console.log(`REST API: http://localhost:${PORT}/api/data/history`);
    console.log(`WebSocket: ws://localhost:${PORT}`);
});