import { ACRE } from "./metres.js";
// North-up local chart in the frozen grid. The pointer rotates with the viewer, not the terrain.
export class PocketMap {
  constructor(canvas) {
    this.canvas = canvas;
    canvas.width = canvas.height = 112;
    this.ctx = canvas.getContext("2d");
    this.last = "";
  }
  draw(L, x, y, yaw, r, vehicle = null) {
    if (!this.ctx || !L || this.canvas.offsetWidth === 0) return;
    const span = r < 50 ? 3.1 : r < 500 ? 10 : 36,
      key = [
        L.id,
        L.activeAcre,
        L.routeLine?.length,
        Math.round(x * 100),
        Math.round(y * 100),
        Math.round(yaw * 14),
        vehicle ? Math.round(vehicle[0] * 10) : "none",
        vehicle ? Math.round(vehicle[1] * 10) : "none",
        span,
      ].join("/");
    if (key === this.last) return;
    this.last = key;
    const c = this.ctx,
      N = 28,
      w = 112,
      k = w / span,
      point = (X, Y) => [56 + (X - x) * k, 56 - (Y - y) * k];
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const X = x + ((i + 0.5 - N / 2) * span) / N,
          Y = y + ((N / 2 - j - 0.5) * span) / N,
          t = L.s.t.at(X, Y);
        let color = "#cbd7b1";
        if (t) {
          if ([3, 4].includes(t.c)) color = "#609f9e";
          else if (t.f > 48) color = "#8b9c65";
          else if (t.s > 12) color = "#b6ac90";
          else color = t.f > 15 ? "#a2b17f" : "#cec2a2";
        }
        c.fillStyle = color;
        c.fillRect(i * 4, j * 4, 4, 4);
      }
    c.lineWidth = 1.6;
    c.strokeStyle = "#8b7744";
    for (const v of L.villages)
      for (const path of v.paths) {
        c.beginPath();
        for (const [i, p] of path.xy.entries()) {
          const q = point(...p);
          if (!i) c.moveTo(...q);
          else c.lineTo(...q);
        }
        c.stroke();
      }
    for (const row of L.all) {
      let [X, Y, , , , h] = row;
      if (!h) continue;
      const a = point(X, Y + 1);
      c.strokeStyle = "#4e7850";
      if (row[2] === L.activeAcre) {
        c.strokeStyle = "#f4dda2";
        c.lineWidth = 2.3;
        c.strokeRect(...a, k, k);
      }
      const p = point(...h.centre);
      c.fillStyle = "#9e6243";
      c.fillRect(p[0] - 2.5, p[1] - 2.5, 5, 5);
    }
    if (L.routeLine?.length) {
      const startIdx = Math.max(0, Math.min(L.routeLine.length - 1, L.routeIndex || 0)),
        ahead = L.routeLine.slice(startIdx);
      if (ahead.length) {
        const pts = [[x, y], ...ahead];
        c.save();
        c.setLineDash([1.6, 6.4]);
        c.lineCap = "round";
        c.lineJoin = "round";
        c.beginPath();
        pts.forEach((p, i) =>
          i ? c.lineTo(...point(...p)) : c.moveTo(...point(...p)),
        );
        c.strokeStyle = "#b28920";
        c.lineWidth = 2.0;
        c.stroke();
        c.restore();
      }
    }
    if (vehicle) {
      const [px, py] = point(...vehicle), dx = px - 56, dy = py - 56;
      const scale = Math.min(1, 46 / Math.max(1, Math.hypot(dx, dy)));
      c.save();
      c.translate(56 + dx * scale, 56 + dy * scale);
      c.fillStyle = "#f8bd32"; c.strokeStyle = "#29190c"; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, 5, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#24180c"; c.font = "bold 7px sans-serif"; c.textAlign = "center"; c.fillText("V", 0, 2.5);
      c.restore();
    }
    c.save();
    c.translate(56, 56);
    c.rotate(-yaw);
    c.lineWidth = 2.5;
    c.fillStyle = "#1d513d";
    c.strokeStyle = "#fdf9f0";
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(5, 6);
    c.lineTo(0, 3);
    c.lineTo(-5, 6);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
    c.font = "bold 10px sans-serif";
    c.fillStyle = "#244d25";
    c.fillText("N", 6, 13);
    c.fillStyle = "#395a3a";
    c.fillRect(7, 103, Math.min(32, (k * 50) / ACRE), 2);
  }
}
