export class PerformanceAnalytics {
  constructor(canvas) {
    this.chart = null;
    this.samples = [];
    if (!window.Chart) {
      console.warn("Chart.js is unavailable; performance graph is disabled.");
      return;
    }
    this.chart = new Chart(canvas, {
      type: "line",
      data: {
        labels: [],
        datasets: [
          { label: "FPS", data: [], borderColor: "#47e9e3", backgroundColor: "rgba(71,233,227,.08)", borderWidth: 1.5, pointRadius: 0, tension: 0.32, fill: true, yAxisID: "fps" },
          { label: "Confidence", data: [], borderColor: "#a68aff", backgroundColor: "rgba(166,138,255,.04)", borderWidth: 1.5, pointRadius: 0, tension: 0.32, yAxisID: "percent" }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { intersect: false, mode: "index" },
        plugins: { legend: { display: false }, tooltip: { backgroundColor: "#111a26", titleColor: "#e8edf5", bodyColor: "#aeb9c8", borderColor: "#293647", borderWidth: 1 } },
        scales: {
          x: { display: false, grid: { display: false } },
          fps: { min: 0, max: 60, ticks: { color: "#708095", maxTicksLimit: 5, font: { size: 8 } }, grid: { color: "rgba(110,130,150,.1)" }, border: { display: false } },
          percent: { position: "right", min: 0, max: 100, ticks: { color: "#708095", maxTicksLimit: 5, callback: (value) => `${value}%`, font: { size: 8 } }, grid: { display: false }, border: { display: false } }
        }
      }
    });
  }

  add(frame) {
    this.samples.push(frame);
    if (this.samples.length > 3600) this.samples.shift();
  }

  updateChart(frame) {
    if (!this.chart) return;
    const time = new Date().toLocaleTimeString([], { minute: "2-digit", second: "2-digit" });
    this.chart.data.labels.push(time);
    this.chart.data.datasets[0].data.push(frame.fps);
    this.chart.data.datasets[1].data.push(frame.confidence);
    if (this.chart.data.labels.length > 60) {
      this.chart.data.labels.shift();
      this.chart.data.datasets.forEach((dataset) => dataset.data.shift());
    }
    this.chart.update("none");
  }

  sessionSummary() {
    if (!this.samples.length) return { averageFps: 0, maxFps: 0, averageConfidence: 0 };
    return {
      averageFps: this.samples.reduce((sum, item) => sum + item.fps, 0) / this.samples.length,
      maxFps: Math.max(...this.samples.map((item) => item.fps)),
      averageConfidence: this.samples.reduce((sum, item) => sum + item.confidence, 0) / this.samples.length
    };
  }

  reset() {
    this.samples = [];
    if (this.chart) {
      this.chart.data.labels = [];
      this.chart.data.datasets.forEach((dataset) => { dataset.data = []; });
      this.chart.update("none");
    }
  }
}
