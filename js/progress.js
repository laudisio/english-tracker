// Aba "Progresso": meta de horas acumuladas até uma data.
export const GOAL_HOURS = 700;
export const GOAL_END = new Date(2027, 11, 31, 23, 59, 59);

const DAY = 86400000;
const HOUR = 3600000;
const MILESTONES = [50, 100, 200, 300, 400, 500, 600, 700];

const num = (n, d = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: 0 });
const hrs = (ms, d = 1) => `${num(ms / HOUR, d)}h`;
const dayStart = (t) => { const x = new Date(t); x.setHours(0, 0, 0, 0); return x.getTime(); };
const fmtDay = (t, opts = { day: "2-digit", month: "short", year: "numeric" }) =>
  new Date(t).toLocaleDateString("pt-BR", opts).replace(/\./g, "");

function paceText(ms) {
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / 60000))}min`;
  const m = Math.round(ms / 60000);
  return m % 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}min` : `${m / 60}h`;
}

function stats(sessions) {
  const now = Date.now();
  const today = dayStart(now);
  const goalMs = GOAL_HOURS * HOUR;
  const byDay = new Map();
  sessions.forEach((s) => {
    const d = dayStart(s.start);
    byDay.set(d, (byDay.get(d) || 0) + s.durationMs);
  });
  const days = [...byDay.keys()].sort((a, b) => a - b);
  const total = sessions.reduce((a, s) => a + s.durationMs, 0);
  const remaining = Math.max(0, goalMs - total);
  const daysLeft = Math.max(1, Math.ceil((GOAL_END - today) / DAY));
  const first = days[0] ?? today;

  const window = Math.min(30, Math.round((today - first) / DAY) + 1);
  let recent = 0;
  for (const [d, ms] of byDay) if (d > today - window * DAY) recent += ms;
  const pacePerDay = recent / window;
  const neededPerDay = remaining / daysLeft;
  const eta = pacePerDay > 0 ? now + (remaining / pacePerDay) * DAY : null;

  const cumulative = [];
  const reached = {};
  let acc = 0;
  days.forEach((d) => {
    acc += byDay.get(d);
    cumulative.push([d, acc]);
    MILESTONES.forEach((m) => { if (!reached[m] && acc >= m * HOUR) reached[m] = d; });
  });

  let best = 0, run = 0, prev = null;
  days.forEach((d) => {
    run = prev !== null && Math.round((d - prev) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  });
  let streak = 0;
  for (let d = byDay.has(today) ? today : today - DAY; byDay.has(d); d -= DAY) streak++;

  return { now, today, goalMs, total, remaining, daysLeft, first, window, pacePerDay, neededPerDay, eta,
    cumulative, reached, streak, best, byDay };
}

function ring(pct) {
  const r = 84, c = 2 * Math.PI * r;
  const off = c * (1 - Math.min(pct, 1));
  return `<svg class="ring" viewBox="0 0 200 200" aria-hidden="true">
    <defs><linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#22c55e"/></linearGradient></defs>
    <circle cx="100" cy="100" r="${r}" class="ring-bg"/>
    <circle cx="100" cy="100" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${off}"
      style="--c:${c}" transform="rotate(-90 100 100)"/>
  </svg>`;
}

function chart(st, width) {
  const W = Math.max(300, width), H = 260, P = { l: 40, r: 14, t: 16, b: 28 };
  const x0 = st.first, x1 = GOAL_END.getTime();
  const yMax = Math.max(st.goalMs, st.total) / HOUR;
  const X = (t) => P.l + ((t - x0) / (x1 - x0)) * (W - P.l - P.r);
  const Y = (h) => H - P.b - (h / yMax) * (H - P.t - P.b);
  const totalH = st.total / HOUR;

  let grid = "";
  for (let h = 0; h <= yMax; h += 100) {
    grid += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(h)}" y2="${Y(h)}" class="grid-line ${h === GOAL_HOURS ? "goal" : ""}"/>
      <text x="${P.l - 6}" y="${Y(h) + 4}" class="axis" text-anchor="end">${h}</text>`;
  }
  const months = [];
  for (let d = new Date(x0); d <= GOAL_END; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const t = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    if (t >= x0) months.push(t);
  }
  const step = Math.ceil(months.length / Math.max(2, Math.floor((W - 60) / 46)));
  const xl = months.filter((_, i) => i % step === 0).map((t) => {
    const d = new Date(t);
    const label = d.getMonth() === 0 ? `jan/${String(d.getFullYear()).slice(2)}` : fmtDay(t, { month: "short" });
    return `<text x="${X(t)}" y="${H - 8}" class="axis" text-anchor="middle">${label}</text>`;
  }).join("");

  const pts = [[x0, 0], ...st.cumulative.map(([d, ms]) => [d + DAY, ms / HOUR])].filter(([t]) => t <= st.now + DAY);
  pts.push([Math.min(st.now, x1), totalH]);
  const line = pts.map(([t, h], i) => `${i ? "L" : "M"}${X(Math.min(t, st.now)).toFixed(1)},${Y(h).toFixed(1)}`).join("");
  const area = `${line}L${X(Math.min(st.now, x1)).toFixed(1)},${Y(0)}L${X(x0)},${Y(0)}Z`;

  const nowX = X(Math.min(st.now, x1));
  const need = st.remaining > 0
    ? `<line x1="${nowX}" y1="${Y(totalH)}" x2="${X(x1)}" y2="${Y(GOAL_HOURS)}" class="need-line"/>` : "";
  let proj = "";
  if (st.remaining > 0 && st.pacePerDay > 0) {
    const tEnd = Math.min(st.eta, x1);
    const hEnd = totalH + ((tEnd - st.now) / DAY) * (st.pacePerDay / HOUR);
    proj = `<line x1="${nowX}" y1="${Y(totalH)}" x2="${X(tEnd)}" y2="${Y(hEnd)}" class="proj-line"/>`;
  }

  return `<svg class="progress-chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs><linearGradient id="area-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#3b82f6" stop-opacity=".55"/><stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/></linearGradient></defs>
    ${grid}${xl}
    <text x="${W - P.r}" y="${Y(GOAL_HOURS) - 6}" class="axis goal-label" text-anchor="end">meta ${GOAL_HOURS}h</text>
    <path d="${area}" fill="url(#area-grad)"/>
    ${need}${proj}
    <path d="${line}" class="actual-line"/>
    <line x1="${nowX}" x2="${nowX}" y1="${P.t}" y2="${Y(0)}" class="today-line"/>
    <circle cx="${nowX}" cy="${Y(totalH)}" r="5" class="today-dot"/>
  </svg>`;
}

function monthly(st) {
  const start = new Date(st.first);
  const months = [];
  for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d <= GOAL_END; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
    let ms = 0;
    for (const [day, v] of st.byDay) if (day >= d.getTime() && day < next) ms += v;
    months.push({ t: d.getTime(), next, ms });
  }
  const curMonth = new Date(st.today).setDate(1);
  const target = st.neededPerDay * 30.44;
  const max = Math.max(target, ...months.map((m) => m.ms), HOUR);
  return months.map(({ t, ms }) => {
    const d = new Date(t);
    const future = t > curMonth;
    const label = fmtDay(t, { month: "short" });
    const year = d.getMonth() === 0 ? `'${String(d.getFullYear()).slice(2)}` : "";
    const goalH = future || t === curMonth ? (target / max) * 100 : 0;
    return `<div class="bar-col ${t === curMonth ? "today" : ""} ${future ? "future" : ""}"
        title="${fmtDay(t, { month: "long", year: "numeric" })}: ${hrs(ms)}${future || t === curMonth ? ` (meta ${hrs(target)})` : ""}">
      <div class="bar-track">
        ${goalH ? `<div class="bar ghost" style="height:${goalH}%"></div>` : ""}
        ${ms ? `<div class="bar" style="height:${(ms / max) * 100}%"></div>` : ""}
      </div><span>${label}</span><span class="yr">${year}&nbsp;</span></div>`;
  }).join("");
}

export function renderProgress(el, sessions) {
  const st = stats(sessions);
  const pct = st.total / st.goalMs;
  const done = st.remaining <= 0;
  const ratio = st.neededPerDay ? st.pacePerDay / st.neededPerDay : 1;
  const status = done ? ["ok", "Meta batida!"] : !st.total ? ["warn", "Vamos começar"] : ratio >= 1 ? ["ok", "No ritmo"] : ratio >= 0.7 ? ["warn", "Quase no ritmo"] : ["bad", "Abaixo do ritmo"];
  const etaText = done ? "Concluída" : st.eta ? fmtDay(st.eta) : "—";
  const days = (n) => `${n} ${n === 1 ? "dia" : "dias"}`;
  const etaSub = done ? "parabéns!" : !st.eta ? "registre horas para estimar"
    : st.eta <= GOAL_END ? `${days(Math.round((GOAL_END - st.eta) / DAY))} antes do prazo` : `${days(Math.round((st.eta - GOAL_END) / DAY))} depois do prazo`;

  el.innerHTML = `
    <div class="card progress-hero">
      <div class="ring-wrap">${ring(pct)}
        <div class="ring-center"><strong>${num(pct * 100, 1)}%</strong><span>${hrs(st.total)} de ${GOAL_HOURS}h</span></div>
      </div>
      <div class="hero-info">
        <span class="pill ${status[0]}">${status[1]}</span>
        <h2>Meta: ${GOAL_HOURS} horas até ${fmtDay(GOAL_END)}</h2>
        <div class="hero-grid">
          <div><span class="label">Faltam</span><span class="value">${hrs(st.remaining)}</span></div>
          <div><span class="label">Dias restantes</span><span class="value">${st.daysLeft}</span></div>
          <div><span class="label">Sequência atual</span><span class="value">${days(st.streak)}</span></div>
          <div><span class="label">Melhor sequência</span><span class="value">${days(st.best)}</span></div>
        </div>
        <div class="hero-bar"><div style="width:${Math.min(pct, 1) * 100}%"></div></div>
      </div>
    </div>

    <div class="grid stats">
      <div class="card stat"><span class="label">Necessário por dia</span><span class="value">${done ? "—" : paceText(st.neededPerDay)}</span>
        <span class="muted small">${done ? "" : `${paceText(st.neededPerDay * 7)} por semana`}</span></div>
      <div class="card stat"><span class="label">Seu ritmo (${days(st.window)})</span>
        <span class="value">${st.pacePerDay ? paceText(st.pacePerDay) : "0min"}</span><span class="muted small">média por dia</span></div>
      <div class="card stat total"><span class="label">Previsão de conclusão</span><span class="value">${etaText}</span>
        <span class="muted small">${etaSub}</span></div>
    </div>

    <div class="card">
      <div class="row spread"><h2>Evolução acumulada</h2>
        <div class="legend"><span class="lg actual">Realizado</span><span class="lg need">Necessário</span><span class="lg proj">No seu ritmo</span></div></div>
      <div class="chart-wrap" id="progress-chart"></div>
    </div>

    <div class="grid two">
      <div class="card">
        <h2>Horas por mês</h2>
        <div class="bars months">${monthly(st)}</div>
        <p class="muted small">Barras tracejadas: quanto estudar por mês para bater a meta (${hrs(st.neededPerDay * 30.44)}/mês).</p>
      </div>
      <div class="card">
        <h2>Marcos</h2>
        <ul class="milestones">${MILESTONES.map((m) => {
          const at = st.reached[m];
          const left = m * HOUR - st.total;
          return `<li class="${at ? "done" : ""}"><span class="dot"></span><strong>${m}h</strong>
            <span class="muted small">${at ? `alcançado em ${fmtDay(at)}` : `faltam ${hrs(left)}`}</span></li>`;
        }).join("")}</ul>
      </div>
    </div>`;

  const box = el.querySelector("#progress-chart");
  box.innerHTML = chart(st, box.clientWidth || 600);
}
