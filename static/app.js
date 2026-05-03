class WindFarmMonitor {
    constructor() {
        this.charts = {};
        this.maxDataPoints = 30; 
        this.apiUrl = 'http://localhost:3000/api/data/history';
        this.wsUrl = 'ws://localhost:3000';

        this.initCharts();
        this.loadHistoryAndConnect();
    }

    initCharts() {
        const lineCtx = document.getElementById('windLineChart').getContext('2d');
        this.charts.windLine = new Chart(lineCtx, {
            type: 'line',
            data: { labels: [], datasets: [{ label: 'Швидкість вітру (м/с)', data: [], borderColor: '#0dcaf0', tension: 0.3, fill: true, backgroundColor: 'rgba(13, 202, 240, 0.1)' }] },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 25 } } }
        });

        const barCtx = document.getElementById('turbinesBarChart').getContext('2d');
        this.charts.turbinesBar = new Chart(barCtx, {
            type: 'bar',
            data: { 
                labels: ['Т1', 'Т2', 'Т3', 'Т4', 'Т5', 'Т6', 'Т7', 'Т8', 'Т9', 'Т10'], 
                datasets: [{ label: 'Потужність (МВт)', data: Array(10).fill(0), backgroundColor: '#198754' }] 
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 2.5 } } }
        });

        const polarCtx = document.getElementById('windRoseChart').getContext('2d');
        this.charts.windRose = new Chart(polarCtx, {
            type: 'polarArea',
            data: { 
                labels: ['Пн (0-90)', 'Сх (90-180)', 'Пд (180-270)', 'Зх (270-360)'], 
                datasets: [{ data: [0, 0, 0, 0], backgroundColor: ['#ff6384', '#36a2eb', '#cc65fe', '#ffce56'] }] 
            },
            options: { responsive: true, maintainAspectRatio: false }
        });

        const gaugeCtx = document.getElementById('gaugeChart').getContext('2d');
        this.charts.gauge = new Chart(gaugeCtx, {
            type: 'doughnut',
            data: { labels: ['Задіяно', 'Резерв'], datasets: [{ data: [0, 100], backgroundColor: ['#ffc107', '#e9ecef'], borderWidth: 0 }] },
            options: { responsive: true, maintainAspectRatio: false, circumference: 180, rotation: 270, cutout: '80%', plugins: { legend: { display: false } } }
        });
    }

    async loadHistoryAndConnect() {
        try {
            const response = await fetch(this.apiUrl);
            if (response.ok) {
                const history = await response.json();
                history.forEach(data => this.processData(data, false)); 
                Object.values(this.charts).forEach(chart => chart.update());
                console.log('Історію завантажено');
            }
        } catch (error) {
            console.error('Помилка Fetch API:', error);
        } finally {
            this.connectWebSocket(); 
        }
    }

    connectWebSocket() {
        const ws = new WebSocket(this.wsUrl);
        const statusEl = document.getElementById('ws-status');

        ws.onopen = () => {
            statusEl.textContent = 'Онлайн';
            statusEl.className = 'status-online fw-bold';
        };

        ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            this.processData(data, true); 
        };

        ws.onclose = () => {
            statusEl.textContent = 'Офлайн';
            statusEl.className = 'status-offline fw-bold';
            setTimeout(() => this.connectWebSocket(), 3000); 
        };
    }

    processData(data, updateView = true) {
        const time = new Date(data.timestamp).toLocaleTimeString('uk-UA');

        if (updateView) {
            document.getElementById('windSpeed').textContent = `${data.wind_speed} м/с`;
            document.getElementById('windDirection').textContent = `${data.wind_direction} °`;
            document.getElementById('totalPower').textContent = `${data.total_power} МВт`;
            document.getElementById('capacityFactor').textContent = `${data.capacity_factor} %`;
        }

        const lineData = this.charts.windLine.data;
        lineData.labels.push(time);
        lineData.datasets[0].data.push(data.wind_speed);
        if (lineData.labels.length > this.maxDataPoints) {
            lineData.labels.shift();
            lineData.datasets[0].data.shift();
        }

        this.charts.turbinesBar.data.datasets[0].data = data.turbines;

        let polarData = this.charts.windRose.data.datasets[0].data;
        if (data.wind_direction >= 0 && data.wind_direction < 90) polarData[0]++;
        else if (data.wind_direction >= 90 && data.wind_direction < 180) polarData[1]++;
        else if (data.wind_direction >= 180 && data.wind_direction < 270) polarData[2]++;
        else polarData[3]++;

        this.charts.gauge.data.datasets[0].data = [data.capacity_factor, 100 - data.capacity_factor];

        if (updateView) {
            Object.values(this.charts).forEach(chart => chart.update());
            this.updateTable(time, data);
        }
    }

    updateTable(time, data) {
        const tbody = document.getElementById('historyTableBody');
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${time}</td>
            <td>${data.wind_speed}</td>
            <td>${data.wind_direction}</td>
            <td><strong class="text-success">${data.total_power}</strong></td>
            <td>${data.capacity_factor}</td>
        `;
        tbody.insertBefore(tr, tbody.firstChild);
        if (tbody.children.length > 50) tbody.removeChild(tbody.lastChild); 
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new WindFarmMonitor();
});