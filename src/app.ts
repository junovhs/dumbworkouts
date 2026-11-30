/* Dumbbell Workouts — guided player. Compiled from TypeScript for browser delivery. */
(async () => {
  const account = (window as Window & {
    workoutAccount?: Promise<{ prefix: string; save: (key: string, json: string) => void } | null>;
  }).workoutAccount;
  const accountStore = account ? await account.catch(() => null) : null;
  const $ = (id: string): UIElement => document.getElementById(id) as UIElement;
  const EX = window.EXERCISES, DAYS = window.DEFAULT_DAYS;

  // ---------- persisted settings ----------
  // ?demo keeps its own sample data under "demo:" so it never touches the visitor's real progress.
  const DEMO = new URLSearchParams(location.search).has("demo");
  const NS = DEMO ? "demo:" : accountStore?.prefix ?? "";
  const store = {
    get<T>(k: string, d: T): T { try { const v = localStorage.getItem(NS + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set<T>(k: string, v: T): void {
      const json = JSON.stringify(v);
      try { localStorage.setItem(NS + k, json); } catch {}
      accountStore?.save(k, json);
    },
  };
  if (DEMO) seedDemo();

  // Fresh sample data on every demo visit: a booty-focus plan, ~8 weeks of workouts, favorites and a saved set.
  function seedDemo() {
    try { Object.keys(localStorage).filter((k) => k.startsWith("demo:")).forEach((k) => localStorage.removeItem(k)); } catch {}
    const answers: PlanAnswers = { level: "back", focus: "booty", perWeek: 4, dumbbells: 2, moves: 5, skip: [], variety: "weekly" };
    const p = window.PLANNER.generate({ ...answers, likes: [], dislikes: [] });
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const hist: WorkoutHistory[] = [];
    const today = new Date(new Date().toDateString());
    let n = 0;
    for (let back = 56; back >= 1; back--) {
      const d = new Date(today); d.setDate(d.getDate() - back);
      const dow = d.getDay(), week = Math.floor((56 - back) / 7);
      const planned = [1, 2, 4, 6].includes(dow);
      if (!(planned ? rnd() < (week < 2 ? 0.7 : 0.92) : rnd() < 0.06)) continue;
      d.setHours(7 + Math.floor(rnd() * 12), Math.floor(rnd() * 60));
      const rounds = week < 3 ? 1 : week < 6 ? 2 : 3;
      const feel = rnd() < 0.2 ? "easy" : rnd() < 0.85 ? "right" : "hard";
      if (rnd() < 0.15) {
        hist.push({ day: null, prog: null, custom: "Butt", title: "Butt workout", color: "#e8336b", moves: 5, rounds,
          date: d.toISOString(), minutes: 7 * rounds + Math.floor(rnd() * 4), feel });
      } else {
        const day = p.days[n++ % p.days.length];
        hist.push({ day: day.n, prog: p.id, title: day.title, color: day.color, moves: day.moves.length, rounds,
          date: d.toISOString(), minutes: 7 * rounds + Math.floor(rnd() * 4), feel });
      }
    }
    const moves = p.days.flatMap((d) => d.moves);
    store.set("plan", p);
    store.set("planAnswers", answers);
    store.set("history", hist);
    store.set("rounds", 2);
    store.set("favs", [...new Set(moves)].slice(0, 4));
    store.set("sets", [{ id: "demo-set", name: "Glute burner", area: "butt", color: "#e8336b", moves: [...new Set(moves)].slice(0, 5) }]);
  }
  const settings: WorkoutSettings = {
    rounds: store.get("rounds", 1),
    defaultRounds: store.get<number>("defaultRounds", 2) === 3 ? 3 : 2,
    setOrder: store.get<string>("setOrder", "circuit") === "straight" ? "straight" : "circuit",
    beeps: store.get("beeps", false),
    coach: store.get("coach", "any"),   // videos by: "any" | "f" (women) | "m" (men)
  };
  const save = (k: keyof WorkoutSettings) => store.set(k, settings[k]);

  const PREVIEW_SECS = 7;     // how long each move previews on the start screen

  // ---------- video choice per exercise ----------
  function videoOptions(key) {
    const e = EX[key];
    const custom = store.get<ExerciseVideo | null>("custom:" + key, null);
    const all = [e.video].concat(e.alts || []);
    // Keep videos matching the Videos setting; unknown presenters fit either. If a move has none, show them all.
    const fits = (v) => settings.coach === "any" || !window.PRESENTER[v.id] || window.PRESENTER[v.id] === settings.coach;
    const picked = all.filter(fits);
    return (custom ? [custom] : []).concat(picked.length ? picked : all);
  }
  function currentVideo(key) {
    const opts = videoOptions(key);
    return opts[store.get("vidx:" + key, 0) % opts.length];
  }
  function nextVideo(key) {
    const opts = videoOptions(key);
    store.set("vidx:" + key, (store.get("vidx:" + key, 0) + 1) % opts.length);
  }
  // Best video for a tall preview panel: the chosen one if vertical, else any vertical option.
  function previewVideo(key) {
    const cur = currentVideo(key);
    return cur.clip || cur.shape === "tall" ? cur : videoOptions(key).find((v) => v.shape === "tall") || cur;
  }
  const videoSource = (video: ExerciseVideo): YT.VideoSource => ({ videoId: video.id, ...video.clip });
  function rewindVideo(target: YT.Player, video: ExerciseVideo) {
    target.seekTo(video.clip?.startSeconds ?? 0, true);
    target.playVideo();
  }
  // YouTube drops endSeconds after a seek. Keep the same bound on later repeats.
  function repeatClip(target: YT.Player, video: ExerciseVideo | null) {
    if (video?.clip && target.getCurrentTime() >= video.clip.endSeconds) rewindVideo(target, video);
  }
  function thumb(v) {
    return v.shape === "tall" ? `https://i.ytimg.com/vi/${v.id}/oar2.jpg` : `https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`;
  }
  // YouTube answers a missing tall thumbnail with a tiny grey placeholder (HTTP 404 but a valid image),
  // so fall back on errors *and* on suspiciously small images.
  function setImg(img: HTMLImageElement, v: ExerciseVideo) {
    const fallback = () => { img.onerror = img.onload = null; img.src = `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`; };
    img.onerror = fallback;
    img.onload = () => { if (img.naturalWidth < 200) fallback(); else img.onload = null; };
    img.src = thumb(v);
  }

  // ---------- program ----------
  const PL = window.PLANNER;
  let plan = store.get<WorkoutPlan | null>("plan", null);
  const program = () => (plan ? plan.days : DAYS);
  const progId = () => (plan ? plan.id : "upper-lower");
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dayLabel = (day: WorkoutDay) => day.weekday === undefined ? `Day ${day.n}` : weekdays[day.weekday];
  const roundsFor = (day: WorkoutDay) => day.prescription ? settings.defaultRounds : settings.rounds;
  const savePlan = () => store.set("plan", plan);
  // "swap a couple each week" plans refresh on the first visit of a new week
  function refreshPlan() {
    if (!plan || plan.answers.variety !== "weekly") return;
    const wk = PL.weekKey(new Date());
    if (plan.week === wk) return;
    PL.weeklySwap(plan);
    plan.week = wk;
    savePlan();
  }

  // ---------- history ----------
  const history = (): WorkoutHistory[] => store.get<WorkoutHistory[]>("history", []);
  function suggestedDay() {
    if (!plan) {
      const pending = DAYS.filter((day) => !doneThisWeek(day.n));
      const today = new Date().getDay() || 7;
      return (pending.find((day) => day.weekday >= today) || pending[0] || DAYS[0]).n;
    }
    const h = history(), id = progId(), len = program().length;
    const last = [...h].reverse().find((x) => typeof x.day === "number" && (x.prog || "classic") === id);
    return last ? (last.day % len) + 1 : 1;
  }
  const dayKey = (d) => new Date(d).toDateString();
  function fmtDate(iso) {
    const d = new Date(iso), today = new Date();
    const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
    if (days === 0) return "today";
    if (days === 1) return "yesterday";
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }
  function streak() {
    const done = new Set(history().map((h) => dayKey(h.date)));
    const d = new Date();
    if (!done.has(d.toDateString())) d.setDate(d.getDate() - 1);
    let n = 0;
    while (done.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  // ---------- views ----------
  let view = "home";
  document.body.dataset.view = view;
  function show(v) {
    view = v;
    document.body.dataset.view = v;
    for (const id of ["home", "planview", "menu", "wizard", "calendar", "session", "done"]) $(id).classList.toggle("hidden", id !== v);
    if (v === "home") startPreview(); else stopPreview();
  }

  // ---------- muscles + body map ----------
  const MUS = window.MUSCLES;
  const NEUTRAL = new Set(["head", "neck", "knees"]);
  function bodyMap(primary, secondary) {
    const lit = new Map();
    for (const m of secondary) for (const r of MUS[m].regions) lit.set(r, "sec");
    for (const m of primary) for (const r of MUS[m].regions) lit.set(r, "pri");
    const fig = (side, h) =>
      `<svg class="bm" viewBox="0 0 100 ${h}" aria-hidden="true">` +
      window.BODY_MAP[side].map(([r, pts]) => pts.map((pt) => `<polygon points="${pt}"${lit.has(r) ? ` class="${lit.get(r)}"` : NEUTRAL.has(r) ? ' class="skin"' : ""}/>`).join("")).join("") +
      `</svg>`;
    return `<div class="bm-figs"><div>${fig("front", 200)}<span>Front</span></div><div>${fig("back", 220)}<span>Back</span></div></div>`;
  }
  const cardCache = new Map<Exercise, string>();
  function muscleCard(e) {
    if (!cardCache.has(e)) {
      cardCache.set(e, `${bodyMap(e.primary, e.secondary)}
        <div class="mlist">
          ${e.primary.map((m) => `<div class="mrow"><b>${MUS[m].name}</b><span>${MUS[m].does}</span></div>`).join("")}
          ${e.secondary.length ? `<div class="malso">Also works: ${e.secondary.map((m) => MUS[m].name).join(" · ")}</div>` : ""}
          ${e.stab.length ? `<div class="malso">Steadies: ${e.stab.map((x) => window.STABILIZERS[x].name).join(" · ")}</div>` : ""}
        </div>`);
    }
    return cardCache.get(e);
  }
  window.__bodyMap = bodyMap;

  // ---------- HOME: 3D carousel ----------
  const dumbbellText = (n) => (n === 0 ? "No weight" : n === 1 ? "1 dumbbell" : "2 dumbbells");
  // rough length: ~70 s per move (both sides, setup) plus rests
  const estMinutes = (moves: number, rounds: number) => Math.max(1, Math.round(moves * rounds * 70 / 60));
  const minutesFor = (r, moves = 5) => `~${estMinutes(moves, r)} min`;
  function dumbbellRange(day) {
    const ns = day.moves.map((k) => EX[k].dumbbells).filter((n) => n > 0);
    if (!ns.length) return "No weight";
    const lo = Math.min(...ns), hi = Math.max(...ns);
    return lo === hi ? dumbbellText(lo) : `${lo}–${hi} dumbbells`;
  }

  // Home cards: Build a workout, My Plan, then every workout you pinned from the builder.
  const MENU_CARD: WorkoutDay = { menu: true, title: "Build a workout", color: "#f5b82e",
    moves: ["couchHipThrust", "sumoSquat", "curtsyLunge", "fireHydrant", "singleLegRdl"] };
  const PLAN_CARD: WorkoutDay = { plan: true, title: "My Plan", color: "#22c38e",
    moves: ["gobletSquat", "floorPress", "couchHipThrust", "bentOverRow", "deadBug"] };
  const PLAN_INDEX = 1;
  let CARDS: WorkoutDay[] = [];
  let focus = PLAN_INDEX;
  let panels: HTMLElement[] = [];
  function activate(i) { const c = CARDS[i]; c.menu ? openMenu() : c.plan ? openPlanView() : startSession(c); }
  // Monday 00:00 of this week, local time
  function weekStart(): Date { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
  // when this plan day was last done this week (or null)
  function doneThisWeek(n: number): WorkoutHistory | null {
    const ws = weekStart().getTime(), id = progId();
    return [...history()].reverse().find((x) => x.day === n && (x.prog || "classic") === id && new Date(x.date).getTime() >= ws) || null;
  }
  const FOCUS_LABEL = { balanced: "Balanced", booty: "Booty focus", lower: "Legs & butt", upper: "Upper body" };
  const LEVEL_LABEL = { new: "Brand new", back: "Getting back into it", regular: "Regular" };
  function planLines() {
    if (!plan) return [["Schedule", "Mon A · Tue B · Thu A · Fri B"]];
    const a = plan.answers;
    return [["Level", LEVEL_LABEL[a.level]], ["Focus", FOCUS_LABEL[a.focus]], ["Per week", `${a.perWeek} days`],
      ["Dumbbells", ["None", "One", "A pair"][a.dumbbells]], ["Learned", `${favs().length} ♥ · ${nope().length} skipped`]];
  }

  function buildCarousel() {
    const wrap = $("carousel");
    wrap.innerHTML = "";
    const h = history(), sug = suggestedDay(), id = progId();
    panels = CARDS.map((d, i) => {
      const last = d.custom && [...h].reverse().find((x) => x.custom === d.custom);
      const p = document.createElement("article");
      p.className = "p3d" + (d.menu ? " menu-card" : "") + (d.plan ? " plan-card" : "");
      p.style.setProperty("--c", d.color);
      const art = `<div class="p-art"><img class="p-photo" alt=""><div class="p-vid"></div></div><div class="p-shade"></div><div class="p-gloss"></div>`;
      const days = program(), done = days.filter((x) => doneThisWeek(x.n)).length;
      p.innerHTML = d.plan ? `${art}
        <div class="p-top"><span class="p-day">YOUR WEEK</span>${done ? `<span class="p-last">✓ ${done} of ${days.length} this week</span>` : '<span class="p-next">UP NEXT</span>'}</div>
        <div class="p-body">
          <h2 class="p-title">MY<br>PLAN</h2>
          <div class="p-meta"><span>${days.length} days</span><span>${plan ? FOCUS_LABEL[plan.answers.focus] : "Days 1–4"}</span></div>
          <ol class="p-moves">${days.map((x, j) => `<li data-j="${j}"><span>${dayLabel(x)} · ${x.title}</span><em>${doneThisWeek(x.n) ? "✓ done" : x.n === sug ? "up next" : x.prescription ? roundsFor(x) + " rounds" : x.moves.length + " moves"}</em></li>`).join("")}</ol>
          <button class="p-go">OPEN</button>
        </div>` : d.menu ? `${art}
        <div class="p-top"><span class="p-day">YOUR WAY</span></div>
        <div class="p-body">
          <h2 class="p-title">BUILD A<br>WORKOUT</h2>
          <div class="p-meta"><span>${Object.keys(EX).length} moves</span><span>pick an area or your own</span></div>
          <ol class="p-moves">${AREAS.map((a, j) => `<li data-j="${j}"><span>${a.name}</span><em>${poolFor(a.id).length} moves</em></li>`).join("")}</ol>
          <button class="p-go">OPEN</button>
        </div>` : `${art}
        <div class="p-top">
          <span class="p-day">PINNED</span>
          ${last ? `<span class="p-last">✓ ${fmtDate(last.date)}</span>` : ""}
        </div>
        <div class="p-body">
          <h2 class="p-title">${d.title.replace(/ \+ /g, "<br>+ ")}</h2>
          <div class="p-meta"><span>${d.moves.length} moves</span><span class="p-mins" data-n="${d.moves.length}"></span><span>${dumbbellRange(d)}</span></div>
          <ol class="p-moves">${d.moves.map((k, j) => `<li data-j="${j}"><span>${EX[k].name}</span><em>${EX[k].reps}</em></li>`).join("")}</ol>
          <button class="p-go">START</button>
        </div>`;
      setImg(p.querySelector<UIElement>(".p-photo"), previewVideo(d.moves[0]));
      p.addEventListener("click", (e) => {
        if (i !== focus) { setFocus(i); return; }
        if ((e.target as Element).closest(".p-go") || (e.target as Element).closest(".p-art") || (e.target as Element).closest(".p-shade")) activate(i);
      });
      p.querySelector<UIElement>(".p-go").addEventListener("click", (e) => { e.stopPropagation(); if (i === focus) activate(i); });
      wrap.appendChild(p);
      return p;
    });
    layout(true);
  }

  function layout(instant) {
    const n = panels.length;
    panels.forEach((p, i) => {
      // circular: one panel on the left, the rest on the right (for 4 days: -1, 0, 1, 2)
      const d = (((i - focus) % n) + n + 1) % n - 1, a = Math.abs(d), s = Math.sign(d);
      const prev = p.dataset.d === undefined ? d : +p.dataset.d;
      p.dataset.d = String(d);
      p.classList.toggle("focused", d === 0);
      // a panel wrapping from one end to the other jumps instead of sweeping through the front
      p.classList.toggle("instant", !!instant || Math.abs(prev - d) > 1);
      p.style.setProperty("--d", String(d));
      p.style.setProperty("--a", String(a));
      p.style.setProperty("--s", String(s));
      p.style.zIndex = String(10 - a);
    });
    document.documentElement.style.setProperty("--accent", CARDS[focus].color);
    renderRounds();
  }

  function setFocus(i: number, _direction?: number) {
    i = ((i % CARDS.length) + CARDS.length) % CARDS.length;
    if (i === focus) return;
    focus = i;
    sfx("move");
    layout(false);
    startPreview();
  }

  function renderRounds() {
    const el = $("roundsPick");
    const builtIn = CARDS[focus]?.plan && !plan;
    const label = $("homeRoundsLabel");
    label.textContent = builtIn && settings.setOrder === "circuit" ? "Rounds" : "Sets per move";
    el.innerHTML = "";
    for (const r of builtIn ? [2, 3] as const : [1, 2, 3] as const) {
      const b = document.createElement("button");
      b.textContent = String(r);
      const selected = r === (builtIn ? settings.defaultRounds : settings.rounds);
      b.className = selected ? "on" : "";
      b.setAttribute("aria-pressed", String(selected));
      b.onclick = () => {
        if (builtIn) {
          settings.defaultRounds = r === 3 ? 3 : 2;
          save("defaultRounds");
          renderHome();
        } else setRounds(r);
      };
      el.appendChild(b);
    }
    $("roundsTime").textContent = builtIn ? "" : minutesFor(settings.rounds);
    $("roundsTime").classList.toggle("hidden", !!builtIn);
    panels.forEach((p) => { const m = p.querySelector<UIElement>(".p-mins"); if (m) m.textContent = minutesFor(settings.rounds, +m.dataset.n); });
  }
  function setRounds(r) {
    r = Math.max(1, Math.min(3, r));
    if (r === settings.rounds) { sfx("edge"); return; }
    settings.rounds = r; save("rounds"); sfx("tick"); renderRounds();
  }

  function renderStats() {
    const h = history(), st = streak(), sug = suggestedDay();
    const last = h[h.length - 1];
    $("stats").innerHTML = `
      <div class="stat"><b>${st}</b><span>day streak${st ? " 🔥" : ""}</span></div>
      <div class="stat"><b>${h.length}</b><span>workouts</span></div>
      <div class="stat wide"><b>${last ? (last.custom || "Day " + last.day) : "—"}</b><span>${last ? "last, " + fmtDate(last.date) : "nothing yet"}</span></div>
      <div class="stat wide"><b>${plan ? program()[sug - 1].title : "Day " + sug}</b><span>up next</span></div>`;
  }

  function renderSettings() {
    segmented($("beepSeg"), [[true, "On"], [false, "Off"]], settings.beeps, (v) => { settings.beeps = v; save("beeps"); renderSettings(); });
    segmented($("coachSeg"), [["any", "Anyone"], ["f", "Women"], ["m", "Men"]], settings.coach, (v) => {
      if (v === settings.coach) return;
      settings.coach = v; save("coach"); renderSettings(); renderHome();
    });
    $("rules").innerHTML = window.RULES.map((r) => `<li>${r}</li>`).join("");
  }
  function segmented(el, options, value, onPick) {
    el.innerHTML = "";
    for (const [val, label] of options) {
      const b = document.createElement("button");
      b.textContent = label;
      b.className = val === value ? "on" : "";
      b.setAttribute("aria-pressed", String(val === value));
      b.onclick = () => onPick(val);
      el.appendChild(b);
    }
  }
  const sheetOpen = () => !$("sheet").classList.contains("hidden");
  function toggleSheet(open) {
    $("sheet").classList.toggle("hidden", !open);
    if (open) renderSettings();
  }

  let focusSet = false;
  function renderHome() {
    refreshPlan();
    // the plan card previews the first move of each day
    PLAN_CARD.moves = program().map((d) => d.moves[0]);
    CARDS = [MENU_CARD, PLAN_CARD, ...savedSets().map((x) => ({ n: null, custom: x.name, title: x.name, color: x.color, moves: x.moves.filter((k) => EX[k]) }))];
    if (!focusSet) { focus = PLAN_INDEX; focusSet = true; }
    focus = Math.min(Math.max(focus, 0), CARDS.length - 1);
    renderStats();
    buildCarousel();
    startPreview();
  }

  // Tilt the focused panel toward the mouse for a bit of depth.
  let tiltQueued = null;
  $("carousel").addEventListener("mousemove", (e) => {
    if (!tiltQueued) requestAnimationFrame(() => {
      const ev = tiltQueued; tiltQueued = null;
      const p = panels[focus];
      if (!p) return;
      const r = p.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width - 0.5, y = (ev.clientY - r.top) / r.height - 0.5;
      const inside = Math.abs(x) < 0.7 && Math.abs(y) < 0.7;
      p.style.setProperty("--tx", inside ? (x * 8).toFixed(1) + "deg" : "0deg");
      p.style.setProperty("--ty", inside ? (-y * 6).toFixed(1) + "deg" : "0deg");
    });
    tiltQueued = e;
  });
  $("carousel").addEventListener("mouseleave", () => {
    const p = panels[focus];
    if (p) { p.style.setProperty("--tx", "0deg"); p.style.setProperty("--ty", "0deg"); }
  });
  let wheelLock = 0;
  $("carousel").addEventListener("wheel", (e) => {
    const dv = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(dv) < 12 || Date.now() < wheelLock) return;
    wheelLock = Date.now() + 350;
    setFocus(focus + Math.sign(dv), Math.sign(dv));
  }, { passive: true });

  // ---------- À LA CARTE ----------
  const AREAS = [
    { id: "all", name: "Pick your own", color: "#eab308", blurb: "Browse every move and choose" },
    { id: "butt", name: "Butt", color: "#e8336b", blurb: "Bridges, hinges, squats, lunges and side glutes" },
    { id: "legs", name: "Legs", color: "#f08a24", blurb: "Quads, hamstrings and inner thighs" },
    { id: "core", name: "Core", color: "#14a39a", blurb: "Abs, obliques and lower back" },
    { id: "upper", name: "Upper body", color: "#8a5cf6", blurb: "Chest, shoulders, back and arms" },
    { id: "arms", name: "Arms", color: "#3b82f6", blurb: "Biceps, triceps and grip" },
    { id: "full", name: "Full body", color: "#22c38e", blurb: "Legs, glutes, push, pull and core" },
    { id: "favs", name: "♥ Favorites", color: "#ff5c8a", blurb: "Built from moves you've hearted" },
  ];
  const savedSets = (): SavedSet[] => store.get<SavedSet[]>("sets", []);
  // menu list = body areas, then your saved sets
  const menuItems = (): MenuItem[] => [...AREAS.map((a) => ({ kind: "area" as const, ...a })), ...savedSets().map((x) => ({ kind: "set" as const, ...x }))];
  const curItem = () => menuItems()[menuArea] || menuItems()[0];
  const PATTERN_LABEL = { squat: "Squat", hinge: "Hinge", lunge: "Single-leg", bridge: "Bridge", side: "Side glutes", kickback: "Glute isolation", core: "Core", push: "Push", pull: "Pull", arms: "Arms", legiso: "Leg curl / ext.", calf: "Calves & shins", neck: "Neck" };
  const UPPER = ["chest", "shoulders", "back", "arms"];
  // muscles you painted on the body map (null = build for the selected area)
  let muscleFocus: string[] | null = null, focusRegions: string[] = [];
  function poolFor(area) {
    if (area === "favs") return favs().filter((k) => EX[k]);
    const banned = new Set(nope());
    if (area === "focus") {
      // moves whose main muscles are the ones you painted; if that's too few, moves where they help too
      const fm = new Set(muscleFocus || []), ok = Object.keys(EX).filter((k) => !banned.has(k));
      const main = ok.filter((k) => EX[k].primary.some((m) => fm.has(m)));
      return main.length >= 3 ? main : ok.filter((k) => [...EX[k].primary, ...EX[k].secondary].some((m) => fm.has(m)));
    }
    return Object.keys(EX).filter((k) => !banned.has(k)).filter((k) => {
      const a = EX[k].areas || [];
      if (area === "full" || area === "all") return true;
      if (area === "upper") return a.some((x) => UPPER.includes(x));
      return a.includes(area);
    });
  }
  const shuffle = <T>(xs: T[]): T[] => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // pick one from candidates, preferring ones not in `avoid`
  const pickFrom = (cands: string[], avoid: Set<string>): string | undefined => { const fresh = cands.filter((k) => !avoid.has(k)); const c = shuffle(fresh.length ? fresh : cands); return c[0]; };

  // ---------- coverage ----------
  // A set is a base (shuffled or picked by you) plus extra moves from the Coverage slider. The slider asks "how much
  // of this area do I care to reach?"; MUSCLE_MODEL.fillSteps finds the fewest extra moves that get there.
  // Coverage = share of the area's muscles + stabilizers reached as a main or secondary muscle, out of what the
  // area's moves can reach at all (100% = everything reachable).
  const MM = window.MUSCLE_MODEL, STAB = window.STABILIZERS;
  const BASE_SET = 5;
  // which menu areas' muscles each body area aims at (null = the whole body)
  const AREA_SCOPE: Record<string, string[] | null> = {
    full: null, all: null, favs: null, upper: ["chest", "shoulders", "back", "arms"], arms: ["arms", "shoulders"],
    core: ["core"], legs: ["legs", "butt"], butt: ["butt", "legs"],
  };
  const muscleSets = (set: string[]) => MM.reach(set);
  // everything the area aims at (muscles in its scope + all stabilizers)
  function areaTargets(area: string) {
    if (area === "focus") return [...(muscleFocus || [])];
    const scope = area in AREA_SCOPE ? AREA_SCOPE[area] : null;
    return MM.targets(scope || undefined);
  }
  // the part of it the area's moves can actually reach
  function targetsFor(area: string, pool: string[]) {
    const reach = muscleSets(pool).any;
    return areaTargets(area).filter((m) => reach.has(m));
  }
  function coverScore(set: string[], targets: string[], avoid: Set<string>) {
    const { pri, any } = muscleSets(set);
    return targets.filter((m) => any.has(m)).length * 100 + targets.filter((m) => pri.has(m)).length * 10 +
      new Set(set.map((k) => EX[k].pattern)).size * 4 - set.filter((k) => avoid.has(k)).length * 15 -
      set.filter((k) => EX[k].dumbbells === 0).length * 12;  // dumbbell moves first; a no-weight one must earn its place
  }
  const SHOW_ORDER = ["squat", "lunge", "hinge", "bridge", "legiso", "push", "pull", "arms", "kickback", "side", "calf", "core", "neck"];
  const byPattern = (a: string, b: string) => SHOW_ORDER.indexOf(EX[a].pattern) - SHOW_ORDER.indexOf(EX[b].pattern);

  // Try many random candidate sets and keep the one that covers the area best (ties keep the first, so shuffles vary).
  function buildSet(area: string, avoid = new Set<string>(), size = BASE_SET) {
    const pool = poolFor(area);
    if (pool.length <= size) return [...pool].sort(byPattern);
    const targets = targetsFor(area, pool);
    const cands = Array.from({ length: 150 }, () => candidateSet(area, pool, targets, avoid, size))
      .map((set) => ({ set, s: coverScore(set, targets, avoid) }));
    const top = Math.max(...cands.map((c) => c.s));
    // the most coverage wins (each muscle is worth 100); among those, anything close to the best is fair game
    const good = cands.filter((c) => c.s >= top - 25);
    return good[Math.floor(Math.random() * good.length)].set;
  }

  // slider state: target coverage (0–100, remembered), the base set, extras it added, moves you removed
  // null = the set as built, no moves added or dropped
  const storedCover = (): number | null => { const v = store.get<number | null>("coverage", null); return v == null ? null : Math.min(Math.max(v, 0), 100); };
  let menuCover: number | null = storedCover();
  let menuBase: string[] = [], menuExtra = new Set<string>(), menuExcluded = new Set<string>();
  let menuSteps: CoverStep[] = [], menuTrims: CoverStep[] = [], menuStart = 0, menuGoal: string[] = [];
  const menuAreaId = () => { if (muscleFocus) return "focus"; const it = curItem(); return it.kind === "set" ? it.area || "full" : it.id; };
  // recompute the slider's steps for the current base (call after the base, area or exclusions change)
  function rebuildSteps() {
    const area = menuAreaId(), pool = poolFor(area);
    menuGoal = targetsFor(area, pool);
    menuStart = MM.coverage(menuBase, menuGoal);
    menuSteps = MM.fillSteps([menuBase], pool.filter((k) => !menuExcluded.has(k)), menuGoal, undefined, (k) => (EX[k].dumbbells === 0 ? 0.3 : 0));
    menuTrims = MM.trimSteps([menuBase], menuGoal, 3);
    applyCover();
  }
  // base + the fewest extras that reach the slider's target
  function applyCover() {
    const shaped = menuCover == null ? [...menuBase] : MM.applySteps([menuBase], menuSteps, menuCover / 100, menuStart, menuTrims)[0];
    const extras = shaped.filter((k) => !menuBase.includes(k));
    menuExtra = new Set(extras);
    menuSet = [...menuBase.filter((k) => shaped.includes(k)), ...extras.sort(byPattern)];
  }
  // after you edit the list by hand: whatever is left becomes the base; removed or swapped-out moves stay out
  function settleEdit(dropped?: string) {
    if (dropped) menuExcluded.add(dropped);
    // the base keeps moves the slider had dropped (the slider still decides those), loses the one you removed,
    // and gains anything you added or swapped in
    menuBase = [...menuBase.filter((k) => k !== dropped), ...menuSet.filter((k) => !menuBase.includes(k) && !menuExtra.has(k))];
    rebuildSteps();
  }
  // a fresh base (area change, shuffle, opening a saved set)
  function setBase(moves: string[]) {
    menuBase = [...moves];
    menuExcluded = new Set();
    rebuildSteps();
  }
  // Coverage panel: slider, % reached, extra moves, what's missing and what nothing here trains
  function renderCoverage(area: string) {
    const all = areaTargets(area), goal = new Set(menuGoal);
    const det = MM.detail(menuSet, menuGoal);
    const pct = Math.round(MM.coverage(menuSet, menuGoal) * 100);
    const startPct = Math.round(menuStart * 100);
    const r = $("coverRange") as unknown as HTMLInputElement;
    r.disabled = !menuSet.length && !menuSteps.length;
    r.min = String(Math.floor((menuTrims.length ? menuTrims[menuTrims.length - 1].pct : menuStart) * 100));
    r.max = String(Math.ceil((menuSteps.length ? menuSteps[menuSteps.length - 1].pct : menuStart) * 100));
    r.value = String(menuCover ?? startPct);
    r.style.setProperty("--fill", `${covPos(pct, +r.min, +r.max)}%`);
    // notches where each extra move lands
    $("coverTicks").innerHTML = covTicks(menuTrims, menuSteps, +r.min, +r.max);
    const cant = all.filter((t) => !goal.has(t) && !t.startsWith("s:"));
    // fixed-size slots only, so dragging the slider never pushes the body map or chips around
    $("coverMeter").innerHTML = `
      <div class="cov-num"><b>${pct}%</b> <span>${det.full.length} of ${menuGoal.length} fully worked${menuExtra.size ? ` · <em>+${menuExtra.size} move${menuExtra.size > 1 ? "s" : ""} for coverage</em>` : menuSet.length < menuBase.length ? ` · <em>${menuBase.length - menuSet.length} fewer, big movers first</em>` : ""}</span></div>`;
    $("coverGap").innerHTML = cant.length ? `No move ${area === "favs" ? "in your favorites" : area === "full" || area === "all" || area === "focus" ? "in the library" : "in this area"} trains: ${cant.map(MM.label).join(" · ")}` : "";
    renderSetMap(det.work);
  }
  // notches on a slider track (min…100) where moves get dropped (below) or added (above)
  function covTicks(trims: CoverStep[], steps: CoverStep[], min: number, max: number): string {
    return [...trims, ...steps].map((st) => `<i style="left:${covPos(st.pct * 100, min, max)}%"></i>`).join("");
  }
  // where a coverage % sits on a track that runs from `min` to `max`
  const covPos = (pct: number, min: number, max: number) => Math.min(100, Math.max(0, ((pct - min) / Math.max(1, max - min)) * 100));
  // which targets are only lightly worked, and which aren't reached at all
  function covLists(det: { light: string[]; none: string[]; work: Map<string, number> }, any: boolean): string {
    const light = det.light.map((t) => `${MM.label(t)} <small>${Math.round(Math.min(1, det.work.get(t)) * 100)}%</small>`);
    return (det.light.length ? `<div class="cov-miss"><b>Lightly worked:</b> ${light.join(" · ")}</div>` : "") +
      (det.none.length ? `<div class="cov-miss"><b>Not reached:</b> ${det.none.map(MM.label).join(" · ")}</div>` : "") +
      (!det.light.length && !det.none.length && any ? `<div class="cov-miss">Every muscle here gets a proper workout.</div>` : "");
  }
  $("coverRange").addEventListener("input", () => {
    const r = $("coverRange") as unknown as HTMLInputElement, before = menuSet.length;
    menuCover = +r.value;
    store.set("coverage", menuCover);
    applyCover();
    if (menuSet.length !== before) { if (curItem().kind === "set") menuDirty = true; sfx("tick"); }
    renderMenu();
  });
  function candidateSet(area: string, pool: string[], targets: string[], avoid: Set<string>, size: number): string[] {
    if (area === "butt") return buttCandidate(pool, avoid, size);
    // randomized greedy: a random first move, then each next move adds the most coverage
    const order = shuffle(pool), picks = [order[0]];
    while (picks.length < size) {
      let k = null, ks = -Infinity;
      for (const c of order) {
        if (picks.includes(c)) continue;
        const s = coverScore([...picks, c], targets, avoid);
        if (s > ks) { k = c; ks = s; }
      }
      if (!k) break;
      picks.push(k);
    }
    return picks.sort(byPattern);
  }
  function buttCandidate(pool: string[], avoid: Set<string>, size: number) {
    const used = new Set();
    const take = (filter) => {
      const cands = pool.filter((x) => !used.has(x) && filter(EX[x]));
      // dumbbell versions first; a no-weight move only now and then for variety, or when it's all there is
      const db = cands.filter((x) => EX[x].dumbbells > 0);
      const k = pickFrom(db.length && Math.random() < 0.8 ? db : cands, avoid);
      if (k) used.add(k);
      return k;
    };
    // always a hinge, a bridge and a side-glute move, plus two of squat / single-leg / isolation
    const extra = shuffle(["squat", "lunge", "squat", "lunge", "kickback"]);
    const pats = ["hinge", "bridge", "side"];
    for (const p of extra) if (pats.length < size && !pats.includes(p)) pats.push(p);
    const ORDER = ["squat", "hinge", "lunge", "bridge", "kickback", "side"];
    pats.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    return pats.map((p) => take((e) => e.pattern === p)).filter(Boolean);
  }

  let menuArea = 1, menuSet: string[] = [], menuDirty = false;
  function openMenu() {
    stopPreview();
    show("menu");
    sfx("start");
    selectArea(menuArea, true);
  }
  function selectArea(i: number, force = false) {
    const n = menuItems().length;
    i = ((i % n) + n) % n;
    if (i === menuArea && !force) return;
    menuArea = i;
    muscleFocus = null; focusRegions = [];
    if (!force) sfx("move");
    const it = curItem();
    document.documentElement.style.setProperty("--accent", it.color);
    // a pinned workout opens as saved (no extras until you drag the slider); areas use your usual coverage
    menuCover = it.kind === "set" ? null : storedCover();
    setBase(it.kind === "set" ? it.moves.filter((k) => EX[k]) : it.id === "all" ? [] : buildSet(it.id));
    menuDirty = false;
    renderMenu();
  }
  function reshuffle() {
    setBase(buildSet(menuAreaId(), new Set(menuSet)));
    menuDirty = true;
    sfx("tick");
    renderMenu();
  }
  function saveSet() {
    const it = curItem(), sets = savedSets();
    if (!menuSet.length) return;
    if (it.kind === "set" && !muscleFocus) {
      const x = sets.find((y) => y.id === it.id);
      x.moves = [...menuSet];
      store.set("sets", sets);
      menuDirty = false;
      flash("WORKOUT UPDATED");
      renderMenu();
      return;
    }
    const name = prompt("Name this workout", muscleFocus ? `${focusName()} workout` : `${it.name.replace("♥ ", "")} workout ${sets.filter((x) => x.area === it.id).length + 1}`);
    if (!name) return;
    sets.push({ id: "s" + Date.now().toString(36), name: name.slice(0, 40), area: muscleFocus ? "full" : it.id, color: it.color, moves: [...menuSet] });
    store.set("sets", sets);
    flash("PINNED TO HOME");
    selectArea(AREAS.length + sets.length - 1, true);
  }
  function deleteSet() {
    const it = curItem();
    if (it.kind !== "set" || !confirm(`Unpin and delete "${it.name}"?`)) return;
    store.set("sets", savedSets().filter((x) => x.id !== it.id));
    selectArea(0, true);
  }
  function swapOne(j) {
    const area = menuAreaId(), cur = menuSet[j], pat = EX[cur].pattern;
    const pool = poolFor(area).filter((k) => !menuSet.includes(k));
    if (!pool.length) { sfx("edge"); return; }
    // the replacement that keeps the set's coverage best; same movement pattern breaks ties, then random
    const targets = targetsFor(area, poolFor(area)), rest = menuSet.filter((_, i) => i !== j);
    const score = (c: string) => coverScore([...rest, c], targets, new Set()) + (EX[c].pattern === pat ? 8 : 0);
    const cands = shuffle(pool);
    const k = cands.reduce((a, b) => (score(b) > score(a) ? b : a));
    menuSet[j] = k; menuDirty = true; sfx("tick"); settleEdit(cur); renderMenu();
  }
  // ---------- builder body map ----------
  // Each region is shaded by how much work the set gives it (the same numbers the Coverage % uses), so every
  // move the slider adds or drops shows up right away. The SVG is drawn once and only recolored, so colors fade
  // instead of the map being rebuilt. Click or drag across regions to build a workout just for those muscles.
  const regionGroup = (r: string) => (r === "calves" || r.endsWith("soleus") ? "calves" : r);
  const GROUP_MUS: Record<string, string[]> = {};
  for (const [m, d] of Object.entries(MUS) as [string, { regions: string[] }][])
    for (const r of d.regions) (GROUP_MUS[regionGroup(r)] ||= []).includes(m) || GROUP_MUS[regionGroup(r)].push(m);
  const GROUP_LABEL: Record<string, string> = { chest: "Chest", "front-deltoids": "Shoulders", "back-deltoids": "Rear shoulders",
    "upper-back": "Upper back", trapezius: "Traps", "lower-back": "Lower back", biceps: "Biceps", triceps: "Triceps",
    forearm: "Forearms", abs: "Abs", obliques: "Obliques", gluteal: "Glutes", abductors: "Side glutes", adductor: "Inner thighs",
    quadriceps: "Quads", hamstring: "Hamstrings", calves: "Calves", neck: "Neck" };
  const focusName = () => {
    const names = focusRegions.map((g) => GROUP_LABEL[g] || g);
    return names.length > 3 ? `${names.slice(0, 2).join(" + ")} + ${names.length - 2} more` : names.join(" + ");
  };
  function ensureSetMap() {
    const host = $("setMap");
    if (host.querySelector(".bm")) return host;
    const fig = (side: string, h: number) =>
      `<svg class="bm bm-pick" viewBox="0 0 100 ${h}">` +
      window.BODY_MAP[side].map(([r, pts]) => {
        const g = regionGroup(r), live = !!GROUP_MUS[g];
        return pts.map((pt) => `<polygon points="${pt}"${live ? ` data-g="${g}"` : ' class="skin"'}>${live ? `<title>${GROUP_LABEL[g] || g}</title>` : ""}</polygon>`).join("");
      }).join("") + `</svg>`;
    host.innerHTML = `<div class="bm-figs"><div>${fig("front", 200)}<span>Front</span></div><div>${fig("back", 220)}<span>Back</span></div></div>`;
    wireMapPaint(host);
    return host;
  }
  function renderSetMap(work: Map<string, number>) {
    const host = ensureSetMap(), sel = new Set(focusRegions);
    host.querySelectorAll<SVGPolygonElement>("polygon[data-g]").forEach((p) => {
      const ms = GROUP_MUS[p.dataset.g];
      const v = Math.max(0, ...ms.map((m) => Math.min(1, work.get(m) || 0)));
      p.style.setProperty("--w", `${Math.round(v > 0 ? 30 + v * 70 : 0)}%`);
      p.classList.toggle("sel", sel.has(p.dataset.g));
    });
    // one chip per muscle this set aims at, filled by how much work it gets; the list only changes with the area
    const goal = menuGoal, mus = goal.filter((t) => !t.startsWith("s:")), stab = goal.filter((t) => t.startsWith("s:"));
    const chip = (t: string) => { const v = Math.min(1, work.get(t) || 0);
      return `<span class="mchip lv${v >= 1 - 1e-9 ? " full" : v > 0 ? "" : " none"}${t.startsWith("s:") ? " stab" : ""}" style="--w:${Math.round(v * 100)}%" title="${MM.label(t)}: ${Math.round(v * 100)}% worked">${MM.label(t)}</span>`; };
    $("setMuscles").innerHTML = mus.map(chip).join("") + (stab.length ? `<div class="mchips-h">Stabilizers</div>` + stab.map(chip).join("") : "");
    $("mapHint").innerHTML = muscleFocus
      ? `<span>Just <b>${focusName()}</b></span><button class="hud-btn" id="focusClear">✕ Clear</button>`
      : `<span>Click or drag across the body to build a workout for just those muscles</span>`;
    if ($("focusClear")) $("focusClear").onclick = () => setMuscleFocus([]);
  }
  // paint: press on a region to add it (or remove it, if it was picked), drag to paint more the same way
  function wireMapPaint(host: HTMLElement) {
    let painting: null | { add: boolean; regions: Set<string> } = null;
    const groupAt = (x: number, y: number) => (document.elementFromPoint(x, y) as HTMLElement | null)?.closest?.("polygon[data-g]")?.getAttribute("data-g");
    const mark = (g: string) => {
      if (!painting) return;
      painting.add ? painting.regions.add(g) : painting.regions.delete(g);
      host.querySelectorAll(`polygon[data-g="${g}"]`).forEach((p) => p.classList.toggle("sel", painting.add));
    };
    host.addEventListener("pointerdown", (ev) => {
      const g = groupAt(ev.clientX, ev.clientY);
      if (!g) return;
      ev.preventDefault();
      painting = { add: !focusRegions.includes(g), regions: new Set(focusRegions) };
      mark(g);
    });
    window.addEventListener("pointermove", (ev) => { if (painting) { const g = groupAt(ev.clientX, ev.clientY); if (g) mark(g); } });
    const end = () => { if (!painting) return; const r = [...painting.regions]; painting = null; setMuscleFocus(r); };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  // build a fresh set for the painted regions (none left = back to the selected area)
  function setMuscleFocus(regions: string[]) {
    const order = Object.keys(GROUP_LABEL);
    regions = [...new Set(regions)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    if (regions.join() === focusRegions.join()) { renderMenu(); return; }
    focusRegions = regions;
    muscleFocus = regions.length ? [...new Set(regions.flatMap((g) => GROUP_MUS[g]))] : null;
    const it = curItem();
    // a painted workout starts as built (a few target muscles would let the slider trim it to almost nothing)
    menuCover = !muscleFocus && it.kind !== "set" ? storedCover() : null;
    setBase(muscleFocus ? buildSet("focus") : it.kind === "set" ? it.moves.filter((k) => EX[k]) : it.id === "all" ? [] : buildSet(it.id));
    menuDirty = !!muscleFocus;
    sfx("tick");
    renderMenu();
  }
  function renderMenu() {
    const area = curItem(), items = menuItems(), fv = favs();
    $("areas").innerHTML = items.map((a, i) => `${i === AREAS.length ? '<div class="areas-h">Pinned workouts</div>' : ""}
      <button class="area${a.kind === "set" ? " saved" : ""}${i === menuArea ? " on" : ""}" data-i="${i}" style="--c:${a.color}">
        <b>${a.name}</b><span>${a.kind === "set" ? `${a.moves.length} moves · pinned to home` : a.id === "favs" && !fv.length ? "Tap ♡ on any move to add it" : `${poolFor(a.id).length} moves · ${a.blurb}`}</span>
      </button>`).join("");
    $("areas").querySelectorAll<UIElement>(".area").forEach((b) => (b.onclick = () => selectArea(+b.dataset.i, !!muscleFocus)));
    $("setTitle").textContent = muscleFocus ? `${focusName()} workout` : area.kind === "set" ? area.name : `${area.name.replace("♥ ", "")} workout`;
    $("setSub").textContent = menuSet.length ? `${menuSet.length} move${menuSet.length > 1 ? "s" : ""} · ${menuSet.length * settings.rounds} total sets · ${minutesFor(settings.rounds, menuSet.length)}` : "";
    renderWorkoutOrder("menuOrder", renderMenu);
    $("setList").innerHTML = menuSet.map((k, j) => {
      const e = EX[k], v = previewVideo(k);
      return `<li class="srow${menuExtra.has(k) ? " extra" : ""}">
        <span class="snum">${j + 1}</span>
        <img class="sthumb" alt="" data-k="${k}">
        <div class="sinfo"><b>${e.name}</b><span>${e.reps} · ${dumbbellText(e.dumbbells)} · ${e.primary.map((m) => MUS[m].name).join(", ")}</span></div>
        <span class="spat">${menuExtra.has(k) ? "+ Coverage" : PATTERN_LABEL[e.pattern] || ""}</span>
        <button class="sfav${fv.includes(k) ? " on" : ""}" data-k="${k}" title="Favorite">${fv.includes(k) ? "♥" : "♡"}</button>
        <button class="sswap" data-j="${j}" title="Swap for a similar move">↻</button>
        <button class="sdel" data-j="${j}" title="Remove">✕</button>
      </li>`;
    }).join("");
    $("setList").querySelectorAll<UIElement>(".sswap").forEach((b) => (b.onclick = () => swapOne(+b.dataset.j)));
    $("setList").querySelectorAll<UIElement>(".sdel").forEach((b) => (b.onclick = () => { const [k] = menuSet.splice(+b.dataset.j, 1); menuDirty = true; sfx("tick"); settleEdit(k); renderMenu(); }));
    $("setList").querySelectorAll<UIElement>(".sfav").forEach((b) => (b.onclick = () => { toggleFav(b.dataset.k); sfx("tick"); renderMenu(); }));
    if (!menuSet.length) $("setList").innerHTML = `<li class="sempty">${area.id === "favs" ? "No favorites yet. Pick any body area and tap ♡ on the moves you like, or press H during a workout." : `Nothing picked yet. <button class="hud-btn" id="emptyAdd">＋ Browse all ${poolFor("all").length} moves</button>`}</li>`;
    if ($("emptyAdd")) $("emptyAdd").onclick = openPicker;
    const editing = area.kind === "set" && !muscleFocus;
    $("saveSetBtn").innerHTML = editing ? `✓ Save changes` : `📌 Pin to home`;
    $("saveSetBtn").disabled = editing ? !menuDirty : !menuSet.length;
    $("delSetBtn").classList.toggle("hidden", area.kind !== "set");
    $("setList").querySelectorAll<UIElement>(".sthumb").forEach((img) => setImg(img, previewVideo(img.dataset.k)));
    renderCoverage(menuAreaId());
    segmented($("menuRounds"), [[1, "1"], [2, "2"], [3, "3"]], settings.rounds, (r) => { settings.rounds = r; save("rounds"); renderMenu(); });
  }
  // ---------- browse every move ----------
  let pickFilter = "all";
  let pickDetailKey: string;
  const pickDetails = document.querySelector<HTMLDialogElement>("#pickDetails");
  const PICK_ORDER = ["squat", "lunge", "hinge", "bridge", "legiso", "side", "kickback", "calf", "core", "push", "pull", "arms", "neck"];
  const pickerOpen = () => !$("picker").classList.contains("hidden");
  function openPicker() {
    $("picker").classList.remove("hidden");
    $("pickSearch").value = "";
    sfx("tick");
    renderPicker();
    $("pickSearch").focus();
  }
  function closePicker() { $("picker").classList.add("hidden"); $("pickSearch").blur(); renderMenu(); }
  function togglePick(k) {
    const i = menuSet.indexOf(k);
    if (i >= 0) menuSet.splice(i, 1); else menuSet.push(k);
    menuDirty = true; sfx("tick");
    settleEdit(i >= 0 ? k : undefined);
    renderPicker();
    if (pickDetails.open) renderPickDetails();
  }
  function renderPickDetails() {
    const exercise = EX[pickDetailKey];
    $("pickDetailTitle").textContent = exercise.name;
    $("pickDetailMuscles").innerHTML = muscleCard(exercise);
    $("pickDetailAdd").textContent = menuSet.includes(pickDetailKey) ? "Remove from workout" : "Add to workout";
  }
  function openPickDetails(key: string) {
    pickDetailKey = key;
    renderPickDetails();
    pickDetails.showModal();
  }
  function renderPicker() {
    const filters = [["all", "All"], ...AREAS.filter((a) => !["all", "full"].includes(a.id)).map((a) => [a.id, a.name])];
    $("pickFilters").innerHTML = filters.map(([id, name]) => `<button class="${id === pickFilter ? "on" : ""}" data-f="${id}">${name}</button>`).join("");
    $("pickFilters").querySelectorAll<UIElement>("button").forEach((b) => (b.onclick = () => { pickFilter = b.dataset.f; renderPicker(); }));
    const q = $("pickSearch").value.trim().toLowerCase();
    const keys = poolFor(pickFilter).filter((k) => {
      if (!q) return true;
      const e = EX[k];
      return [e.name, PATTERN_LABEL[e.pattern] || "", ...e.primary.map((m) => MUS[m].name), ...e.secondary.map((m) => MUS[m].name)].join(" ").toLowerCase().includes(q);
    });
    const fv = favs();
    const groups = PICK_ORDER.map((p): [string, string[]] => [p, keys.filter((k) => EX[k].pattern === p)]).filter(([, ks]) => ks.length);
    $("pickCount").textContent = `${menuSet.length} in your workout`;
    $("pickGrid").innerHTML = groups.map(([p, ks]) => `<h3 class="pick-h">${PATTERN_LABEL[p]} <span>${ks.length}</span></h3>
      <div class="pick-row">${ks.map((k) => {
        const e = EX[k], n = menuSet.indexOf(k) + 1;
        return `<div class="pick-item${n ? " on" : ""}">
          <button type="button" class="pcard" data-k="${k}" aria-label="View muscles for ${e.name.replace(/"/g, "&quot;")}">
          <img loading="lazy" alt="" data-k="${k}">
          ${n ? `<span class="pnum">${n}</span>` : ""}${fv.includes(k) ? '<span class="pfav">♥</span>' : ""}
          <b>${e.name}</b>
          <span>${e.reps} · ${dumbbellText(e.dumbbells)}</span>
          <span class="pmus">${e.primary.map((m) => MUS[m].name).join(", ")}</span>
          <em>View muscles</em>
          </button>
          <button type="button" class="pick-add hud-btn" data-add="${k}" aria-pressed="${Boolean(n)}">${n ? "✓ Added · Remove" : "＋ Add"}</button>
        </div>`;
      }).join("")}</div>`).join("") || `<div class="sempty">No moves match "${q.replace(/[<>&]/g, "")}".</div>`;
    $("pickGrid").querySelectorAll<UIElement>(".pcard").forEach((b) => (b.onclick = () => openPickDetails(b.dataset.k)));
    $("pickGrid").querySelectorAll<UIElement>("[data-add]").forEach((b) => (b.onclick = () => {
      const key = b.dataset.add;
      togglePick(key);
      $("pickGrid").querySelector<HTMLElement>(`[data-add="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    }));
    $("pickGrid").querySelectorAll<UIElement>("img").forEach((img) => setImg(img, previewVideo(img.dataset.k)));
  }
  $("pickSearch").addEventListener("input", renderPicker);
  $("pickSearch").addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePicker(); }
    if (e.key === "Enter") {
      e.preventDefault();
      const result = $("pickGrid").querySelector<UIElement>(".pcard");
      if (result) openPickDetails(result.dataset.k);
    }
  });
  $("pickDetailClose").onclick = () => pickDetails.close();
  $("pickDetailAdd").onclick = () => togglePick(pickDetailKey);
  pickDetails.addEventListener("close", () => {
    $("pickGrid").querySelector<HTMLElement>(`.pcard[data-k="${CSS.escape(pickDetailKey)}"]`)?.focus({ preventScroll: true });
  });
  $("pickDone").onclick = closePicker;
  $("picker").addEventListener("click", (e) => { if (e.target === $("picker")) closePicker(); });
  $("addBtn").onclick = openPicker;

  function startMenuSet() {
    if (!menuSet.length) return;
    const a = curItem(), name = a.name.replace("♥ ", "");
    startSession({ n: null, custom: name, title: a.kind === "set" ? name : `${name} workout`, color: a.color, moves: [...menuSet] });
  }


  // ---------- MY PLAN: this week's days, framed together, plus a card to change the plan ----------
  function renderWorkoutOrder(id: string, render: () => void) {
    const control = $(id);
    control.querySelector("p").textContent = settings.setOrder === "circuit"
      ? "Do one set of every exercise to finish a round. Repeat the full list each round."
      : "Finish all sets of one exercise before moving to the next.";
    control.querySelectorAll<UIElement>("[data-order]").forEach((button) => {
      const order = button.dataset.order as SetOrder;
      button.setAttribute("aria-pressed", String(settings.setOrder === order));
      button.onclick = () => {
        if (settings.setOrder === order) return;
        settings.setOrder = order;
        save("setOrder");
        render();
      };
    });
  }

  function planSetList(day: WorkoutDay, steps: WorkoutStep[]): string {
    const reps = (key: string) => day.prescription?.[key] ?? EX[key].reps;
    if (settings.setOrder === "straight") {
      return `<ol class="pv-set-list">${steps.filter((step) => step.set === 1).map(({ key, setCount }) =>
        `<li><span>${EX[key].name}</span><small>${setCount} ${setCount === 1 ? "set" : "sets"} · ${reps(key)}</small></li>`).join("")}</ol>`;
    }
    return Array.from({ length: roundCount(steps) }, (_, i) => {
      const round = i + 1;
      const moves = steps.filter((step) => step.set === round);
      return `<section class="pv-round"><h3>Round ${round}</h3><ol class="pv-set-list">${moves.map(({ key }) =>
        `<li><span>${EX[key].name}</span><small>${reps(key)}</small></li>`).join("")}</ol></section>`;
    }).join("");
  }

  let pvFocus = 0;
  const pvOpenRounds = new Map<number, boolean>();
  function openPlanView() {
    stopPreview();
    refreshPlan();
    const sug = suggestedDay();
    pvFocus = Math.max(0, sug - 1);
    pvOpenRounds.clear();
    show("planview");
    document.documentElement.style.setProperty("--accent", PLAN_CARD.color);
    renderPlanView();
    window.scrollTo(0, 0);
  }
  const planSetSummary = (rounds: number, sets: number) =>
    `${settings.setOrder === "circuit" ? `${rounds} ${rounds === 1 ? "round" : "rounds"} · ` : ""}${sets} ${sets === 1 ? "set" : "sets"}`;
  function renderPlanView() {
    const days = program(), sug = suggestedDay(), done = days.filter((d) => doneThisWeek(d.n)).length;
    const upcoming = days.find((day) => day.n === sug) ?? days[0];
    const upcomingRounds = roundsFor(upcoming);
    $("pvQuick").style.setProperty("--c", upcoming.color);
    $("pvQuickDay").textContent = `${done === days.length ? "Next week" : "Up next"} · ${dayLabel(upcoming)}`;
    $("pvQuickTitle").textContent = upcoming.title;
    $("pvQuickSets").textContent = planSetSummary(upcomingRounds, upcoming.moves.length * upcomingRounds);
    $("pvQuickStart").onclick = () => startSession(upcoming);
    renderWorkoutOrder("planOrder", renderPlanView);
    $("pvSub").textContent = plan ? `${FOCUS_LABEL[plan.answers.focus]} · ${days.length} days a week · do them in order`
      : "Rest 30–60 sec between exercises, longer if needed. Rest days are Wednesday, Saturday and Sunday.";
    $("pvFormGuide").classList.toggle("hidden", !!plan);
    $("pvWeekSub").innerHTML = `<b>${done}</b> of ${days.length} done this week`;
    $("pvWeekBar").style.setProperty("--p", `${(done / days.length) * 100}%`);
    $("pvDays").innerHTML = days.map((d, i) => {
      const dn = doneThisWeek(d.n);
      const rounds = roundsFor(d);
      const steps = buildSteps(d, rounds, settings.setOrder);
      return `<article class="pv-day${dn ? " done" : ""}${i === pvFocus ? " focused" : ""}" data-i="${i}" style="--c:${d.color}">
        <div class="pv-art"><img alt="" data-k="${d.moves[0]}"><div class="pv-shade"></div>
          ${dn ? `<div class="pv-check" title="Done ${fmtDate(dn.date)}">✓</div>` : ""}
          <div class="pv-top"><span class="pv-n">${dayLabel(d)}</span>${dn ? `<span class="pv-when">${fmtDate(dn.date)}</span>` : d.n === sug ? '<span class="pv-next">UP NEXT</span>' : ""}</div>
          <h2>${d.title.replace(/ \+ /g, "<br>+ ")}</h2>
        </div>
        <div class="pv-meta"><strong>${planSetSummary(rounds, steps.length)}</strong><span>${dumbbellRange(d)}</span></div>
        <button class="pv-go" type="button" data-i="${i}">${dn ? "Do it again" : "Start"}</button>
        <details class="pv-preview" data-day="${d.n}"${(pvOpenRounds.get(d.n) ?? !matchMedia("(max-width: 700px)").matches) ? " open" : ""}>
          <summary>${settings.setOrder === "circuit" ? "View rounds" : "View sets"}</summary>
          <div class="pv-moves">${planSetList(d, steps)}</div>
        </details>
      </article>`;
    }).join("");
    $("pvDays").querySelectorAll<HTMLImageElement>("img").forEach((img) => setImg(img, previewVideo(img.dataset.k)));
    $("pvDays").querySelectorAll<UIElement>(".pv-go").forEach((button) => (button.onclick = () => startSession(days[+button.dataset.i])));
    $("pvDays").querySelectorAll<HTMLDetailsElement>(".pv-preview").forEach((preview) => {
      preview.ontoggle = () => pvOpenRounds.set(Number(preview.dataset.day), preview.open);
    });
    $("pvEdit").classList.toggle("focused", pvFocus === days.length);
    $("pvEdit").innerHTML = `
      <span class="pv-edit-ic">${plan ? "✎" : "＋"}</span>
      <b>${plan ? "Edit your plan" : "Build your plan"}</b>
      <span>${plan ? planLines().map(([k, v]) => `${k}: ${v}`).join("<br>") : "Four quick questions and you get workouts built for you."}</span>`;
    $("pvRoundLabel").textContent = settings.setOrder === "circuit" ? "Rounds" : "Sets per move";
    const roundOptions = plan ? [[1, "1"], [2, "2"], [3, "3"]] : [[2, "2"], [3, "3"]];
    segmented($("pvRounds"), roundOptions, roundsFor(days[0]), (r) => {
      if (plan) { settings.rounds = r; save("rounds"); }
      else { settings.defaultRounds = r as 2 | 3; save("defaultRounds"); }
      renderPlanView();
      $("pvRounds").querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }
  function pvMove(dir: number) {
    const n = program().length + 1;
    pvFocus = (pvFocus + dir + n) % n;
    sfx("move");
    renderPlanView();
    const selected = pvFocus === n - 1 ? $("pvEdit") : $("pvDays").querySelector<HTMLElement>(`.pv-day[data-i="${pvFocus}"]`);
    selected?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function pvActivate() { pvFocus === program().length ? openWizard() : startSession(program()[pvFocus]); }
  $("pvBack").onclick = () => { show("home"); renderHome(); };
  $("pvEdit").onclick = openWizard;
  $("mobilePlanBtn").onclick = openPlanView;
  $("mobileBuildBtn").onclick = openMenu;

  // ---------- preferences learned from use ----------
  const favs = (): string[] => store.get<string[]>("favs", []);
  const nope = (): string[] => store.get<string[]>("nope", []);
  function toggleFav(k) {
    const f = favs(), i = f.indexOf(k);
    i >= 0 ? f.splice(i, 1) : f.push(k);
    store.set("favs", f);
    syncPrefs();
    return i < 0;
  }
  // keep the plan's generator inputs in step with what you've told us
  function syncPrefs() {
    if (!plan) return;
    plan.answers.likes = favs();
    plan.answers.dislikes = nope();
    savePlan();
  }
  // "Not for me": never pick this move again, and replace it in the plan right away
  function notForMe(k) {
    const n = nope();
    if (!n.includes(k)) n.push(k);
    store.set("nope", n);
    store.set("favs", favs().filter((x) => x !== k));
    syncPrefs();
    if (plan) for (const d of plan.days) {
      const j = d.moves.indexOf(k);
      if (j < 0) continue;
      const alt = Object.keys(EX).filter((x) => EX[x].pattern === EX[k].pattern && !d.moves.includes(x) && PL.allowed(x, plan.answers));
      if (alt.length) d.moves[j] = shuffle(alt)[0]; else d.moves.splice(j, 1);
    }
    savePlan();
  }

  // ---------- SETUP WIZARD: four one-tap questions ----------
  const QUESTIONS: Array<{ id: string; title: string; options: Array<[string | number, string, string | ((a: PlanAnswers) => string)]> }> = [
    { id: "level", title: "How much have you lifted before?", options: [
      ["new", "Brand new", "Simple moves while you learn the form"],
      ["back", "Getting back into it", "Some experience, a bit rusty"],
      ["regular", "Pretty regular", "Bring on the harder variations"]] },
    { id: "focus", title: "What do you want most?", options: [
      ["balanced", "Balanced", "Everything, evenly"],
      ["booty", "Booty focus", "Extra glute days"],
      ["lower", "Legs & butt", "Lower body first, some upper"],
      ["upper", "Upper body", "Arms, shoulders, back and core"]] },
    { id: "perWeek", title: "How many days a week?", options: [
      [2, "2 days", (a) => (a.focus === "balanced" ? "Lower body one day, upper body the other" : "Two workouts, your focus first")],
      [3, "3 days", (a) => (a.focus === "balanced" ? "Each day its own muscles: legs, chest & shoulders, back & glutes" : "Three different workouts")],
      [4, "4 days", "Lower and upper days take turns"], [5, "5+ days", "A longer rotation, muscles still get rest"]] },
    { id: "dumbbells", title: "What dumbbells do you have?", options: [
      [2, "A pair", "Two dumbbells (any weight)"], [1, "Just one", "We'll stick to one-dumbbell moves"], [0, "None yet", "Body-weight moves only"]] },
  ];
  const SKIPS = [["jump", "Jumping"], ["kneel", "Kneeling / all fours"], ["floor", "Lying on the floor"], ["lunge", "Lunges"], ["overhead", "Weights overhead"], ["balance", "One-leg balance"]];
  let wz: WizardState | null = null;
  function openWizard() {
    stopPreview();
    const prev = plan ? plan.answers : store.get("planAnswers", null);
    wz = { step: 0, cur: 0, answers: { level: "back", focus: "balanced", perWeek: 4, dumbbells: 2, moves: 5, skip: [], variety: "weekly", ...(prev || {}) }, draft: null };
    show("wizard");
    document.documentElement.style.setProperty("--accent", PLAN_CARD.color);
    sfx("start");
    wzSyncCur();
    renderWizard();
  }
  function wzSyncCur() {
    const q = QUESTIONS[wz.step];
    if (q) wz.cur = Math.max(0, q.options.findIndex((o) => o[0] === wz.answers[q.id]));
  }
  function wzPick(i) {
    const q = QUESTIONS[wz.step];
    wz.answers[q.id] = q.options[i][0];
    wz.cur = i;
    sfx("tick");
    wzGo(1);
  }
  function wzGo(dir) {
    const last = QUESTIONS.length; // the summary step
    const nextStep = wz.step + dir;
    if (nextStep < 0) { closeWizard(); return; }
    if (nextStep > last) { savePlanFromWizard(); return; }
    wz.step = nextStep;
    if (wz.step === last) wzBuild(); else wzSyncCur();
    sfx("move");
    renderWizard();
  }
  // The base plan (no coverage extras) and the steps the Coverage slider can add; wzApply makes the draft from them.
  function wzBuild() {
    wz.base = PL.generate({ ...wz.answers, coverage: null, likes: favs(), dislikes: nope() });
    wz.info = PL.coverInfo(wz.base);
    wzApply();
  }
  function wzApply() {
    const d: WorkoutPlan = JSON.parse(JSON.stringify(wz.base));
    d.answers = { ...wz.answers, likes: favs(), dislikes: nope() };
    wz.draft = PL.applyCoverage(d, wz.info);
  }
  function closeWizard() { wz = null; if (plan || history().length) openPlanView(); else { show("home"); renderHome(); } }
  function savePlanFromWizard() {
    plan = wz.draft;
    store.set("planAnswers", wz.answers);
    savePlan();
    focus = PLAN_INDEX; focusSet = true;
    wz = null;
    openPlanView();
    flash("PLAN SAVED");
  }
  function useClassic() {
    plan = null;
    store.set("plan", null);
    focus = PLAN_INDEX; focusSet = true;
    wz = null;
    openPlanView();
    flash("DEFAULT WORKOUT PLAN");
  }
  // Live parts of the plan summary, redrawn while the Coverage slider is dragged (the slider itself stays put).
  function wzUpdate() {
    const d = wz.draft, base = wz.base, info = wz.info;
    const week = d.days.flatMap((x) => x.moves), { pri, any } = MM.reach(week);
    const sec = [...any].filter((t) => !pri.has(t) && !t.startsWith("s:"));
    const det = MM.detail(week, info.goal), pct = Math.round(MM.coverage(week, info.goal) * 100);
    const added = week.length - base.days.flatMap((x) => x.moves).length;
    const delta = added > 0 ? `+${added} move${added > 1 ? "s" : ""} across the week` : added < 0 ? `${-added} fewer move${added < -1 ? "s" : ""} than usual` : "";
    $("wzDays").innerHTML = d.days.map((x, i) => `
      <div class="wz-day" style="--c:${x.color}">
        <div class="wz-dh"><span>${x.n}</span><b>${x.title}</b><em>~${estMinutes(x.moves.length, settings.rounds)} min</em></div>
        <ol>${x.moves.map((k, j) => `<li class="${j >= base.days[i].moves.length ? "extra" : ""}">${EX[k].name}</li>`).join("")}</ol>
      </div>`).join("");
    $("wzMap").innerHTML = bodyMap([...pri].filter((t) => !t.startsWith("s:")), sec);
    const r = $("wzRange") as unknown as HTMLInputElement, startPct = Math.round(info.start * 100);
    r.min = String(Math.floor((info.trims.length ? info.trims[info.trims.length - 1].pct : info.start) * 100));
    r.max = String(Math.ceil((info.steps.length ? info.steps[info.steps.length - 1].pct : info.start) * 100));
    r.value = String(wz.answers.coverage ?? startPct);
    $("wzTicks").innerHTML = covTicks(info.trims, info.steps, +r.min, +r.max);
    r.style.setProperty("--fill", `${covPos(pct, +r.min, +r.max)}%`);
    $("wzCovText").innerHTML = `<b>${pct}%</b> <span>${det.full.length} of ${info.goal.length} muscles + stabilizers fully worked each week${delta ? ` · <em>${delta}</em>` : ""}</span>
      ${covLists(det, true)}
      ${info.unreachable.length ? `<div class="cov-gap">No move you can do trains: ${info.unreachable.map(MM.label).join(" · ")}</div>` : ""}`;
    $("wzTitle").textContent = `${d.days.length} workouts, ${Math.min(...d.days.map((x) => x.moves.length)) === Math.max(...d.days.map((x) => x.moves.length)) ? d.days[0].moves.length + " moves each" : Math.min(...d.days.map((x) => x.moves.length)) + "–" + Math.max(...d.days.map((x) => x.moves.length)) + " moves each"}`;
  }
  function renderWizard() {
    const total = QUESTIONS.length;
    $("wzPips").innerHTML = Array.from({ length: total + 1 }, (_, i) => `<span class="${i < wz.step ? "done" : i === wz.step ? "now" : ""}"></span>`).join("");
    const q = QUESTIONS[wz.step];
    if (q) {
      $("wzBody").innerHTML = `
        <div class="wz-q">
          <div class="wz-count">Question ${wz.step + 1} of ${total}</div>
          <h1>${q.title}</h1>
          <div class="wz-opts n${q.options.length}">${q.options.map(([v, label, desc], i) => `
            <button class="wz-opt${i === wz.cur ? " cur" : ""}${wz.answers[q.id] === v ? " on" : ""}" data-i="${i}">
              <b>${label}</b><span>${typeof desc === "function" ? desc(wz.answers) : desc}</span>
            </button>`).join("")}
          </div>
        </div>`;
      $("wzBody").querySelectorAll<UIElement>(".wz-opt").forEach((b) => (b.onclick = () => wzPick(+b.dataset.i)));
      return;
    }
    // summary
    const d = wz.draft, a = wz.answers;
    const split = a.perWeek >= 4;
    $("wzBody").innerHTML = `
      <div class="wz-sum">
        <div class="wz-count">Your plan</div>
        <h1 id="wzTitle"></h1>
        <p class="wz-note">${a.focus === "balanced" && a.perWeek === 3 ? `Each day works its own muscles: ${d.days.map((x) => x.title.toLowerCase().replace(" + ", " and ")).join(", then ")}. Together the three cover ${a.dumbbells >= 2 ? "the whole body" : "everything your dumbbells allow"}, and each muscle rests while the others work.`
          : a.focus === "balanced" && a.perWeek <= 2 ? "One lower-body day and one upper-body day. Together they cover the whole body."
          : split ? "Lower-body and upper-body days take turns, so muscles get a day off in between." : "Each workout covers the whole body with different moves."}
          Do them in order, as often as you like. Every week a couple of moves get swapped so it stays fresh.</p>
        <div class="wz-main">
          <div class="wz-days" id="wzDays"></div>
          <aside class="wz-map"><div id="wzMap"></div></aside>
        </div>
        <div class="wz-cover">
          <div class="wz-cover-h">Coverage</div>
          <div class="cov-slider">
            <input type="range" id="wzRange" min="0" max="100" step="1" aria-label="How much of the body the week should cover">
            <div class="cov-ticks" id="wzTicks"></div>
            <div class="cov-ends"><span>Big movers only</span><span>Most coverage</span></div>
          </div>
          <div class="cov-num" id="wzCovText"></div>
        </div>
        <div class="wz-skip"><span>Optional: leave out</span>${SKIPS.map(([f, label]) => `<button class="chip${a.skip.includes(f) ? " on" : ""}" data-f="${f}">${label}</button>`).join("")}</div>
        <div class="wz-actions">
          <button class="hud-btn" id="wzShuffle">↻ Reshuffle</button>
          ${plan || history().length ? `<button class="hud-btn" id="wzClassic">Use default workout plan</button>` : ""}
          <button class="big-btn" id="wzSave">Save plan</button>
        </div>
        <p class="wz-learn">After each workout you'll rate how it felt, and ♥ or skip moves. The plan adjusts as you go.</p>
      </div>`;
    wzUpdate();
    $("wzRange").addEventListener("input", () => {
      const before = wz.draft.days.flatMap((x) => x.moves).length;
      wz.answers.coverage = +($("wzRange") as unknown as HTMLInputElement).value;
      wzApply();
      if (wz.draft.days.flatMap((x) => x.moves).length !== before) sfx("tick");
      wzUpdate();
    });
    $("wzBody").querySelectorAll<UIElement>(".chip").forEach((b) => (b.onclick = () => {
      const f = b.dataset.f, i = a.skip.indexOf(f);
      i >= 0 ? a.skip.splice(i, 1) : a.skip.push(f);
      sfx("tick"); wzBuild(); renderWizard();
    }));
    $("wzShuffle").onclick = () => { sfx("tick"); wzBuild(); renderWizard(); };
    $("wzSave").onclick = savePlanFromWizard;
    if ($("wzClassic")) $("wzClassic").onclick = useClassic;
  }
  function wizardKey(e) {
    const k = e.key, q = QUESTIONS[wz.step];
    const act = q ? {
      ArrowLeft: () => { wz.cur = (wz.cur - 1 + q.options.length) % q.options.length; sfx("move"); renderWizard(); },
      ArrowRight: () => { wz.cur = (wz.cur + 1) % q.options.length; sfx("move"); renderWizard(); },
      ArrowUp: () => { wz.cur = (wz.cur - 1 + q.options.length) % q.options.length; sfx("move"); renderWizard(); },
      ArrowDown: () => { wz.cur = (wz.cur + 1) % q.options.length; sfx("move"); renderWizard(); },
      Enter: () => wzPick(wz.cur), " ": () => wzPick(wz.cur),
      Backspace: () => wzGo(-1), Escape: closeWizard,
    }[k] : {
      Enter: savePlanFromWizard, Backspace: () => wzGo(-1), Escape: closeWizard,
    }[k];
    if (act) { e.preventDefault(); act(); return; }
  }

  // ---------- after a workout: how did it feel? ----------
  const FEEL = [["easy", "Too easy"], ["right", "Just right"], ["hard", "Too hard"]];
  let feelOffer = null;
  function renderFeel(picked) {
    $("feelBtns").innerHTML = FEEL.map(([v, label], i) => `<button class="feel-btn${picked === v ? " on" : ""}" data-v="${v}">${label}</button>`).join("");
    $("feelBtns").querySelectorAll<UIElement>(".feel-btn").forEach((b) => (b.onclick = () => rateFeel(b.dataset.v)));
    feelOffer = picked && !S.day.prescription ? offerFor(picked) : null;
    $("feelTip").innerHTML = feelOffer ? `${feelOffer.text} <button class="hud-btn" id="feelYes">${feelOffer.label}</button>` : picked === "right" ? "Nice. We'll keep it right here." : "";
    if (feelOffer) $("feelYes").onclick = acceptOffer;
  }
  function rateFeel(v) {
    const h = history();
    if (!h.length) return;
    h[h.length - 1].feel = v;
    store.set("history", h);
    sfx("tick");
    renderFeel(v);
  }
  function offerFor(v) {
    const lvl = plan ? plan.answers.level : null, LV = ["new", "back", "regular"];
    if (v === "easy") {
      if (settings.rounds < 3) return { text: `Ready for more?`, label: "Add a set to each move", act: () => { settings.rounds++; save("rounds"); } };
      if (plan && lvl !== "regular") return { text: "Ready for harder moves?", label: "Use harder variations", act: () => { plan.answers.level = LV[LV.indexOf(lvl) + 1]; rebuildPlan(); } };
    }
    if (v === "hard") {
      if (settings.rounds > 1) return { text: "Let's ease off.", label: "Do one fewer set per move", act: () => { settings.rounds--; save("rounds"); } };
      if (plan && lvl !== "new") return { text: "Let's ease off.", label: "Use simpler moves", act: () => { plan.answers.level = LV[LV.indexOf(lvl) - 1]; rebuildPlan(); } };
    }
    return null;
  }
  function rebuildPlan() {
    const keepId = plan.id;
    plan = PL.generate({ ...plan.answers, likes: favs(), dislikes: nope() });
    plan.id = keepId; // same rotation, so "up next" carries on
    savePlan();
  }
  function acceptOffer() {
    if (!feelOffer) return;
    feelOffer.act();
    sfx("start");
    $("feelTip").textContent = "Done! It'll be ready next time.";
    feelOffer = null;
  }


  // ---------- CALENDAR: what you did, month by month ----------
  const weekGoal = () => (plan ? plan.answers.perWeek : 4);
  // older history entries lack title/color: fill them from the classic days
  function entryInfo(x) {
    const d = typeof x.day === "number" && (!x.prog || x.prog === "classic") ? window.DAYS[x.day - 1] : null;
    return { title: x.title || (x.custom ? x.custom : d ? `Day ${d.n} · ${d.title}` : "Workout"), color: x.color || (d ? d.color : "#f5b82e") };
  }
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  function byDay() {
    const m = new Map();
    for (const x of history()) { const k = ymd(new Date(x.date)); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return m;
  }
  const monday = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  function weeksOnTarget(days) {
    // consecutive weeks hitting the goal; this week counts once it's hit, and doesn't break the run before then
    let n = 0, wk = monday(new Date());
    const count = (start) => { let c = 0; for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(d.getDate() + i); if (days.has(ymd(d))) c++; } return c; };
    if (count(wk) >= weekGoal()) n++;
    for (;;) { wk.setDate(wk.getDate() - 7); if (count(wk) >= weekGoal()) n++; else break; }
    return n;
  }
  let calMonth = null, calSel = null;
  function openCalendar() {
    stopPreview();
    const now = new Date();
    calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    calSel = ymd(now);
    show("calendar");
    document.documentElement.style.setProperty("--accent", "#2be38f");
    sfx("start");
    renderCalendar();
  }
  function calShift(n) { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + n, 1); sfx("move"); renderCalendar(); }
  function renderCalendar() {
    const days = byDay(), today = ymd(new Date()), h = history();
    $("calTitle").textContent = calMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const start = monday(calMonth);
    let cells = "";
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(d.getDate() + i);
      if (i === 35 && d.getMonth() !== calMonth.getMonth()) break;
      const k = ymd(d), list = days.get(k) || [];
      cells += `<button class="cday${d.getMonth() !== calMonth.getMonth() ? " out" : ""}${k === today ? " today" : ""}${k === calSel ? " sel" : ""}${list.length ? " did" : ""}" data-k="${k}">
        <span class="cnum">${d.getDate()}</span>
        ${list.map((x) => { const e = entryInfo(x); return `<span class="cchip" style="--c:${e.color}">${e.title.replace(/^Day \d+ · /, "")}</span>`; }).join("")}
      </button>`;
    }
    $("calGrid").innerHTML = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => `<div class="cwd">${w}</div>`).join("") + cells;
    $("calGrid").querySelectorAll<UIElement>(".cday").forEach((b) => (b.onclick = () => { calSel = b.dataset.k; sfx("tick"); renderCalendar(); }));

    // stats
    const wk = monday(new Date());
    let thisWeek = 0;
    for (let i = 0; i < 7; i++) { const d = new Date(wk); d.setDate(d.getDate() + i); if (days.has(ymd(d))) thisWeek++; }
    const inMonth = h.filter((x) => { const d = new Date(x.date); return d.getMonth() === calMonth.getMonth() && d.getFullYear() === calMonth.getFullYear(); });
    const mins = inMonth.reduce((t, x) => t + (x.minutes || 0), 0);
    const goal = weekGoal();
    const feels = h.filter((x) => x.feel).slice(-10);
    const fc = (v) => feels.filter((x) => x.feel === v).length;
    $("calStats").innerHTML = `
      <div class="cgoal">
        <div class="cgoal-h"><b>This week</b><span>${thisWeek} of ${goal} days</span></div>
        <div class="cgoal-bar">${Array.from({ length: goal }, (_, i) => `<i class="${i < thisWeek ? "on" : ""}"></i>`).join("")}</div>
      </div>
      <div class="cstats">
        <div class="stat"><b>${streak()}</b><span>day streak</span></div>
        <div class="stat"><b>${weeksOnTarget(days)}</b><span>weeks on goal</span></div>
        <div class="stat"><b>${inMonth.length}</b><span>this month</span></div>
        <div class="stat"><b>${mins}</b><span>minutes this month</span></div>
        <div class="stat"><b>${h.length}</b><span>all-time</span></div>
        <div class="stat"><b>${settings.rounds}</b><span>sets per custom move</span></div>
      </div>
      ${feels.length ? `<div class="cfeel"><b>How the last ${feels.length} felt</b>
        <div class="cfeel-bar">${feels.map((x) => `<i class="f-${x.feel}" title="${x.feel}"></i>`).join("")}</div>
        <span>${fc("easy")} too easy · ${fc("right")} just right · ${fc("hard")} too hard</span></div>` : ""}
      <div class="csel">
        <b>${new Date(calSel + "T12:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</b>
        ${(days.get(calSel) || []).map((x) => {
          const e = entryInfo(x);
          const sets = x.sets ?? (x.prog === "upper-lower" ? 5 : undefined);
          const amount = sets === undefined ? `${x.rounds} round${x.rounds > 1 ? "s" : ""}` : `${sets} ${sets === 1 ? "set" : "sets"}`;
          return `<div class="crow" style="--c:${e.color}"><span>${e.title}</span><em>${amount} · ${Math.max(1, x.minutes || 0)} min${x.feel ? " · " + { easy: "too easy", right: "just right", hard: "too hard" }[x.feel] : ""}</em></div>`;
        }).join("") || `<div class="cnone">${calSel === today ? "Nothing yet today. Let's go!" : "Rest day"}</div>`}
      </div>`;
  }

  // ---------- start-screen preview player (focused panel only) ----------
  let preview: YT.Player | null = null, previewTimer: number | null = null, previewIdx = 0, previewGen = 0;
  let previewSelection: ExerciseVideo | null = null, previewPlaying = false;
  function stopPreview() {
    clearTimeout(previewTimer);
    previewTimer = null;
    previewPlaying = false;
    previewSelection = null;
    previewGen++;
    if (preview) { try { preview.destroy(); } catch {} preview = null; }
    document.querySelectorAll<UIElement>(".p-vid").forEach((v) => { v.innerHTML = ""; v.classList.remove("live"); });
    document.querySelectorAll<UIElement>(".p-moves li").forEach((li) => li.classList.remove("on"));
  }
  function startPreview() {
    stopPreview();
    if (view !== "home" || !panels[focus]) return;
    // On touch screens YouTube draws its dark tap-to-control overlay on top, so stick to the still photo there.
    if (matchMedia("(pointer: coarse)").matches) return;
    const gen = previewGen, p = panels[focus], day = CARDS[focus];
    previewIdx = 0;
    markPreviewMove(p, 0);
    ytReady.then(() => {
      if (gen !== previewGen) return;
      const holder = document.createElement("div");
      p.querySelector<UIElement>(".p-vid").appendChild(holder);
      previewSelection = previewVideo(day.moves[0]);
      preview = new YT.Player(holder, {
        host: "https://www.youtube-nocookie.com",
        playerVars: { autoplay: 1, mute: 1, controls: 0, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, disablekb: 1, fs: 0 },
        events: {
          onReady: (ev) => {
            if (gen !== previewGen) return;
            ev.target.mute();
            ev.target.loadVideoById(videoSource(previewSelection));
          },
          onStateChange: (ev) => {
            if (gen !== previewGen) return;
            const vid = p.querySelector(".p-vid");
            previewPlaying = ev.data === YT.PlayerState.PLAYING;
            if (previewPlaying) {
              ev.target.mute();
              if (previewTimer === null) {
                const index = previewIdx;
                setTimeout(() => { if (gen === previewGen && index === previewIdx) vid.classList.add("live"); }, 900);
                if (day.moves.length > 1) previewTimer = setTimeout(() => cyclePreview(gen, p, day), PREVIEW_SECS * 1000);
              }
            }
            if (ev.data === YT.PlayerState.ENDED) {
              rewindVideo(ev.target, previewSelection);
            }
          },
          onError: () => {
            if (gen !== previewGen || day.moves.length < 2 || previewTimer !== null) return;
            previewTimer = setTimeout(() => cyclePreview(gen, p, day), PREVIEW_SECS * 1000);
          },
        },
      });
    });
  }
  function cyclePreview(gen: number, p: HTMLElement, day: WorkoutDay) {
    if (gen !== previewGen || !preview) return;
    previewIdx = (previewIdx + 1) % day.moves.length;
    const v = previewVideo(day.moves[previewIdx]);
    const vid = p.querySelector<UIElement>(".p-vid");
    vid.classList.remove("live");
    setImg(p.querySelector(".p-photo") as HTMLImageElement, v);
    markPreviewMove(p, previewIdx);
    previewTimer = null;
    previewPlaying = false;
    previewSelection = v;
    preview.loadVideoById(videoSource(v));
  }
  function markPreviewMove(p: HTMLElement, j: number) {
    p.querySelectorAll<HTMLElement>(".p-moves li").forEach((li) => li.classList.toggle("on", +li.dataset.j === j));
  }

  // ---------- SESSION ----------
  let S: WorkoutSession | null = null;
  type WorkoutBeat = "start" | "complete" | "switch" | "back" | "skip";
  const encouragement = ["You’ve got this!", "Make every rep count.", "One clean rep at a time.", "Keep it steady.", "Strong and controlled."];
  const sidesFor = (step: WorkoutStep) => EX[step.key].sides ?? EX[step.key].timed?.sides ?? [];
  const roundCount = (steps: WorkoutStep[]) => Math.max(0, ...steps.map((step) => step.setCount));
  function buildSteps(day: WorkoutDay, rounds: number, order: SetOrder): WorkoutStep[] {
    const steps = day.moves.flatMap((key, idx) =>
      Array.from({ length: rounds }, (_, i) => ({ key, idx, set: i + 1, setCount: rounds })));
    if (order === "circuit") steps.sort((a, b) => a.set - b.set || a.idx - b.idx);
    return steps;
  }

  function startSession(n) {
    const d0 = typeof n === "object" ? n : program().find((d) => d.n === n);
    const day = { ...d0, moves: [...d0.moves] }; // plan edits mid-workout don't reshuffle the running session
    unlockAudio();
    sfx("start");
    const rounds = roundsFor(day);
    const setOrder = settings.setOrder;
    S = { day, rounds, setOrder, steps: buildSteps(day, rounds, setOrder), completed: new Set(), i: 0, side: 0, started: Date.now() };
    document.documentElement.style.setProperty("--accent", day.color);
    show("session");
    requestWakeLock();
    renderProgress();
    enterStep(0);
  }

  function enterStep(i: number, side = 0, beat: WorkoutBeat = "start") {
    const previous = S.steps[S.i], previousSide = S.side;
    S.i = i;
    S.side = side;
    showSessionTools(false);
    renderWorkoutCue(beat, previous, previousSide);
    renderStep();
    loadVideoFor(curMove(), true);
    $("session").querySelector<HTMLElement>(".stage").scrollTop = 0;
    $("panel").scrollTop = 0;
  }

  function renderWorkoutCue(beat: WorkoutBeat, previous: WorkoutStep, previousSide: number) {
    const current = S.steps[S.i];
    const newRound = S.setOrder === "circuit" && current.set > previous.set;
    const sides = sidesFor(current);
    let headline = "Let’s go!";
    let detail = "";
    let label = "First up";
    let tone = "ready";
    if (beat === "complete" || beat === "skip") {
      label = newRound ? `Round ${current.set} · First up` : "Up next";
      const previousName = EX[previous.key].name;
      if (beat === "skip") {
        headline = "Exercise skipped";
        detail = previousName;
      } else {
        tone = "success";
        detail = `✓ ${previousName} · Set ${previous.set}`;
        if (newRound) {
          const finishedRound = S.steps.every((step, i) => step.set !== previous.set || S.completed.has(i));
          headline = finishedRound ? `Round ${previous.set} complete!` : `Round ${current.set} starts now!`;
          tone = "round";
        } else {
          headline = previous.idx === current.idx ? `Set ${previous.set} complete!` : "Exercise complete!";
          if (previous.idx === current.idx) label = `Up next · Set ${current.set}`;
        }
      }
    } else if (beat === "switch") {
      const isMarch = current.key === "suitcaseMarch";
      headline = isMarch ? "Now switch hands and do it again!" : "Switch sides!";
      detail = isMarch ? `✓ 30 lifts complete · ${sides[previousSide]}` : `✓ Side ${previousSide + 1} complete`;
      label = isMarch ? "Next hand" : `Next · Side ${S.side + 1}`;
      tone = "switch";
    } else if (beat === "back") {
      headline = "Back one step";
      label = "Current exercise";
    }
    const template = document.querySelector<HTMLTemplateElement>("#workoutCueTemplate");
    const content = template.content.cloneNode(true) as DocumentFragment;
    content.querySelector(".cue-headline").textContent = headline;
    content.querySelector(".cue-detail").textContent = detail;
    content.querySelector(".cue-label").textContent = label;
    content.querySelector("#exName").textContent = EX[current.key].name;
    content.querySelector("#exReps").textContent = S.day.prescription?.[current.key] ?? EX[current.key].reps;
    content.querySelector("#sideLabel").textContent = sides[S.side] ?? "";
    const cue = $("workoutCue");
    cue.dataset.tone = tone;
    cue.replaceChildren(content);
  }

  function renderProgress() {
    const p = $("progress");
    p.innerHTML = "";
    S.steps.forEach((st, j) => {
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.dataset.j = String(j);
      dot.title = `${EX[st.key].name} · Set ${st.set}`;
      p.appendChild(dot);
    });
  }

  function renderStep() {
    const st = S.steps[S.i];
    const key = st.key;
    const e = EX[key];
    const sides = sidesFor(st), moreSides = S.side + 1 < sides.length;
    const finalSet = S.i === S.steps.length - 1;
    $("tDay").textContent = S.day.custom ? S.day.custom : `${dayLabel(S.day)} · ${S.day.title}`;
    $("tRound").textContent = S.setOrder === "circuit" ? `Circuit · Round ${st.set} of ${roundCount(S.steps)}` : "Straight sets";
    $("tMove").textContent = `${S.completed.size} of ${S.steps.length} sets complete`;
    $("exerciseSet").textContent = `Set ${st.set} of ${st.setCount} for this move`;
    $("exerciseSetBadges").innerHTML = S.steps.map((step, i) => {
      if (step.idx !== st.idx) return "";
      const complete = S.completed.has(i);
      const state = complete ? "complete" : i === S.i ? "active" : "pending";
      const label = complete ? "complete" : i === S.i ? "in progress" : i > S.i ? "upcoming" : "skipped";
      return `<span class="exercise-set-badge ${state}">${complete ? "✓ " : ""}Set ${step.set} ${label}</span>`;
    }).join("");
    const cheer = document.createElement("span");
    cheer.textContent = finalSet && !moreSides ? "Finish strong!" : encouragement[S.i % encouragement.length];
    $("phase").replaceChildren(cheer);
    $("badges").innerHTML = `<span class="badge db">${dumbbellText(e.dumbbells)}</span>` + e.primary.map((m) => `<span class="badge">${MUS[m].name}</span>`).join("");
    $("muscleCard").innerHTML = muscleCard(e);
    $("cues").innerHTML = e.cues.map((c) => `<li>${c}</li>`).join("");
    $("tip").classList.toggle("hidden", !e.tip);
    $("tip").textContent = e.tip ? "★ " + e.tip : "";
    $("restGuide").classList.toggle("hidden", !S.day.prescription);
    document.querySelectorAll<UIElement>("#progress .dot").forEach((d) => {
      const j = +d.dataset.j;
      d.className = "dot" + (j === S.i ? " now" : S.completed.has(j) ? " done" : "");
    });
    renderFavBtn();
  }

  function tick() {
    if (view === "home" && previewPlaying) repeatClip(preview, previewSelection);
    if (view === "session" && sessionPlaying) repeatClip(player, sessionSelection);
  }

  function showSessionTools(open: boolean) {
    $("sessionToolsToggle").setAttribute("aria-expanded", String(open));
    $("sessionTools").classList.toggle("open", open);
  }
  $("sessionToolsToggle").onclick = () => showSessionTools($("sessionToolsToggle").getAttribute("aria-expanded") !== "true");

  function next() {
    if (S.side + 1 < sidesFor(S.steps[S.i]).length) return enterStep(S.i, S.side + 1, "switch");
    advanceSet();
  }
  function advanceSet(complete = true) {
    if (complete) S.completed.add(S.i);
    if (S.i >= S.steps.length - 1) return finish();
    enterStep(S.i + 1, 0, complete ? "complete" : "skip");
  }
  function back() {
    if (S.side > 0) return enterStep(S.i, S.side - 1, "back");
    if (S.i === 0) return;
    const previous = S.i - 1;
    enterStep(previous, Math.max(0, sidesFor(S.steps[previous]).length - 1), "back");
  }
  function quit(sure = false) {
    if (!sure && !confirm("Quit this workout?")) return;
    endSession();
    show("home");
    renderHome();
  }
  function endSession() {
    sessionSelection = null;
    sessionPlaying = false;
    if (player && playerReady) player.stopVideo();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    releaseWakeLock();
  }
  function finish() {
    const h = history();
    h.push({ day: S.day.custom ? null : S.day.n, prog: S.day.custom ? null : progId(), custom: S.day.custom, title: S.day.title, color: S.day.color,
      moves: S.day.moves.length, rounds: S.rounds, sets: S.completed.size,
      date: new Date().toISOString(), minutes: Math.round((Date.now() - S.started) / 60000) });
    store.set("history", h.slice(-500));
    // "new moves every time" plans re-roll a workout once it's done
    if (plan && !S.day.custom && plan.answers.variety === "fresh") {
      const i = plan.days.findIndex((d) => d.n === S.day.n);
      if (i >= 0) { PL.regenerateDay(plan, i); savePlan(); }
    }
    beep(523, 0.15); setTimeout(() => beep(659, 0.15), 160); setTimeout(() => beep(784, 0.3), 320);
    endSession();
    $("doneWorkout").textContent = S.day.title;
    const total = S.steps.length;
    $("doneSub").textContent = `${S.completed.size} of ${total} ${total === 1 ? "set" : "sets"} complete. Nice work!`;
    const st = streak();
    const nx = program()[suggestedDay() - 1];
    $("doneNext").textContent = `${st > 1 ? `🔥 ${st}-day streak · ` : ""}Next time: ${dayLabel(nx)} · ${nx.title}`;
    if (!S.day.custom) focus = PLAN_INDEX;
    renderFeel(null);
    show("done");
    $("doneTitle").focus({ preventScroll: true });
  }

  const curMove = () => S.steps[S.i].key;
  function favCurrent() { const on = toggleFav(curMove()); flash(on ? "♥ SAVED" : "♥ REMOVED"); renderFavBtn(); }
  function renderFavBtn() { if (!S) return; const on = favs().includes(curMove()); $("favIc").textContent = on ? "♥" : "♡"; $("favBtn").classList.toggle("on", on); }
  function nopeCurrent() {
    const k = curMove();
    if (!confirm(`Never show "${EX[k].name}" again?`)) return;
    notForMe(k);
    advanceSet(false);
  }
  function flash(text) {
    const f = document.createElement("div");
    f.className = "flash";
    f.textContent = text;
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 1600);
  }

  // ---------- YouTube ----------
  let ytResolve!: () => void;
  const ytReady = new Promise<void>((r) => (ytResolve = r));
  let player: YT.Player | null = null, playerReady = false, sessionPlaying = false;
  let sessionSelection: ExerciseVideo | null = null;
  window.onYouTubeIframeAPIReady = () => {
    if (player) return;
    ytResolve();
    player = new YT.Player("player", {
      host: "https://www.youtube-nocookie.com",
      playerVars: { autoplay: 1, mute: 1, controls: 0, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, disablekb: 1, fs: 0 },
      events: {
        onReady: (ev) => {
          playerReady = true;
          ev.target.mute();
          if (sessionSelection && view === "session") playVideo(sessionSelection);
        },
        onStateChange: (ev) => {
          sessionPlaying = ev.data === YT.PlayerState.PLAYING;
          if (ev.data === YT.PlayerState.ENDED && view === "session" && sessionSelection) {
            rewindVideo(ev.target, sessionSelection);
          }
          if (sessionPlaying) {
            ev.target.mute();
            $("videoError").classList.add("hidden");
          }
        },
        onError: () => $("videoError").classList.remove("hidden"),
      },
    });
  };
  if (typeof YT !== "undefined" && typeof YT.Player === "function") window.onYouTubeIframeAPIReady();

  let currentKey = null;
  function loadVideoFor(key: string, keepLoop = false) {
    const v = currentVideo(key);
    if (keepLoop && key === currentKey && v.id === sessionSelection?.id) {
      if (playerReady && !sessionPlaying) player.playVideo();
      return;
    }
    currentKey = key;
    $("videoBox").className = "video-box " + (v.shape === "tall" ? "tall" : "wide");
    $("videoError").classList.add("hidden");
    const hasAlternates = videoOptions(key).length > 1;
    $("altBtn").classList.toggle("hidden", !hasAlternates);
    $("videoError").textContent = hasAlternates ? "Video didn’t load. Tap “Other video” for another demo." : "Video didn’t load. Follow the form cues beside it.";
    sessionSelection = v;
    sessionPlaying = false;
    if (playerReady) playVideo(v);
  }
  function playVideo(v) {
    player.mute();
    player.loadVideoById(videoSource(v));
  }
  function otherVideo() {
    if (!currentKey || videoOptions(currentKey).length < 2) return;
    nextVideo(currentKey);
    loadVideoFor(currentKey);
    const opts = videoOptions(currentKey);
    flash(`Video ${(store.get("vidx:" + currentKey, 0) % opts.length) + 1} of ${opts.length}`);
  }

  // ---------- fullscreen / wake lock / audio ----------
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => {});
  }
  let wakeLock: WakeLockSentinel | null = null;
  async function requestWakeLock() { try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {} }
  function releaseWakeLock() { try { wakeLock?.release(); } catch {} wakeLock = null; }
  document.addEventListener("visibilitychange", () => { if (view === "session" && document.visibilityState === "visible") requestWakeLock(); });

  let actx: AudioContext | null = null;
  function unlockAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch {} }
  function beep(freq: number, dur: number, vol = 0.35, type: OscillatorType = "sine", toFreq?: number) {
    if (!settings.beeps || !actx) return;
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.frequency.setValueAtTime(freq, t); o.type = type;
    if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(); o.stop(t + dur + 0.02);
  }
  function sfx(kind) {
    unlockAudio();
    if (kind === "move") beep(520, 0.09, 0.12, "triangle", 880);
    else if (kind === "tick") beep(1100, 0.05, 0.1, "square");
    else if (kind === "edge") beep(160, 0.12, 0.15, "triangle", 110);
    else if (kind === "start") { beep(440, 0.12, 0.2, "triangle", 660); setTimeout(() => beep(660, 0.25, 0.22, "triangle", 1320), 110); }
  }

  // ---------- input ----------
  document.addEventListener("keydown", (e) => {
    if (document.querySelector<HTMLDialogElement>("#accountDialog").open || pickDetails.open) return;
    const tgt = e.target as HTMLInputElement;
    // text fields keep their keys; a focused slider keeps its arrows but still lets Esc go back
    if ((tgt.tagName === "INPUT" && (tgt.type !== "range" || e.key !== "Escape")) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === "Enter" || k === " ") {
      const localControl = tgt.closest?.(".workout-order button, .setting-help, #roundsPick button, #sessionToolsToggle, #sessionTools button, .mobile-home-actions button");
      if (localControl || (view === "planview" && tgt.closest?.("button, summary, a"))) return;
    }
    if (view === "home") {
      if (welcomeOpen()) {
        if (k === "Escape") { e.preventDefault(); closeWelcome(); }
        return;
      }
      if (sheetOpen()) {
        if (k === "Escape") { e.preventDefault(); toggleSheet(false); }
        return;
      }
      const act = {
        ArrowLeft: () => setFocus(focus - 1, -1), ArrowRight: () => setFocus(focus + 1, 1),
        Enter: () => activate(focus), " ": () => activate(focus),
      }[k];
      if (act) { e.preventDefault(); act(); }
      return;
    }
    if (view === "planview") {
      const act = {
        ArrowLeft: () => pvMove(-1), ArrowRight: () => pvMove(1), Enter: pvActivate, " ": pvActivate,
        Escape: () => { show("home"); renderHome(); }, Backspace: () => { show("home"); renderHome(); },
      }[k];
      if (act) { e.preventDefault(); act(); }
      return;
    }
    if (view === "menu") {
      if (pickerOpen()) {
        if (k === "Escape") { e.preventDefault(); closePicker(); }
        else if (k === "/") { e.preventDefault(); $("pickSearch").focus(); }
        return;
      }
      const act = {
        ArrowUp: () => selectArea(menuArea - 1), ArrowDown: () => selectArea(menuArea + 1),
        Enter: startMenuSet, Escape: () => { show("home"); renderHome(); },
      }[k];
      if (act) { e.preventDefault(); act(); }
      return;
    }
    if (view === "wizard") { wizardKey(e); return; }
    if (view === "calendar") {
      const act = { ArrowLeft: () => calShift(-1), ArrowRight: () => calShift(1),
        Escape: () => { show("home"); renderHome(); }, Backspace: () => { show("home"); renderHome(); } }[k];
      if (act) { e.preventDefault(); act(); }
      return;
    }
    if (view === "done") {
      if (k === "Enter" || k === "Escape") { e.preventDefault(); show("home"); renderHome(); }
      return;
    }
    const map = {
      " ": next, Enter: next, ArrowRight: next, ArrowLeft: back, Backspace: back,
      f: toggleFullscreen, F: toggleFullscreen, v: otherVideo, V: otherVideo, Escape: quit,
      h: favCurrent, H: favCurrent, x: nopeCurrent, X: nopeCurrent,
    };
    if (map[k]) { e.preventDefault(); if (!e.repeat) map[k](); }
  });
  // ---------- game controllers (Xbox layout: 8BitDo in X-input mode, Xbox, most PC pads) ----------
  // Polled every animation frame, so a press acts on the very next frame. Buttons feed the same handler as the
  // keyboard (they dispatch the matching key), so every screen already knows what to do with them.
  //   D-pad / left stick: move · A or Start: choose / start / advance · B: back
  //   LB / RB: coverage slider down / up (builder and plan); previous / next move in a workout
  //   Y: favorite the move · X: other video · View twice: quit workout
  const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, VIEW: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
  const padHeld = new Map<string, number>();   // control → time it went down (for hold-to-repeat)
  let padQuitArmed = 0;
  const pressKey = (key: string) => document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  // what each control does on the current screen
  function padAction(c: string): (() => void) | null {
    const inSession = view === "session";
    const arrows: Record<string, string> = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
    if (arrows[c]) return () => pressKey(arrows[c]);
    if (c === "A") return () => pressKey(inSession ? " " : "Enter");
    if (c === "START") return () => pressKey(inSession ? " " : "Enter");
    if (c === "B") return () => pressKey(inSession ? "ArrowLeft" : view === "wizard" ? "Backspace" : "Escape");
    if (c === "LB" || c === "RB") {
      if (inSession) return () => pressKey(c === "RB" ? "Enter" : "ArrowLeft");
      if (view === "menu" || (view === "wizard" && $("wzRange"))) return () => nudgeCover(c === "RB" ? 1 : -1);
      if (view === "home") return () => pressKey(c === "RB" ? "ArrowRight" : "ArrowLeft");
      return null;
    }
    if (inSession && c === "Y") return () => pressKey("h");
    if (inSession && c === "X") return () => pressKey("v");
    if (inSession && c === "VIEW") return () => {
      if (Date.now() < padQuitArmed) { padQuitArmed = 0; quit(true); }
      else { padQuitArmed = Date.now() + 1500; flash("PRESS VIEW AGAIN TO QUIT"); }
    };
    return null;
  }
  // move the visible Coverage slider to its next notch (where a move gets added or dropped)
  function nudgeCover(dir: number) {
    const r = (view === "menu" ? $("coverRange") : $("wzRange")) as unknown as HTMLInputElement;
    if (!r || r.disabled) return;
    const steps = view === "menu" ? [...menuTrims, ...menuSteps] : [...wz.info.trims, ...wz.info.steps];
    const cur = +r.value, notches = [...new Set([+r.min, +r.max, ...steps.map((st) => Math.round(st.pct * 100))])].sort((a, b) => a - b);
    const next = dir > 0 ? notches.find((n) => n > cur) : [...notches].reverse().find((n) => n < cur);
    if (next === undefined) { sfx("edge"); return; }
    r.value = String(next);
    r.dispatchEvent(new Event("input"));
  }
  function padControls(gp: Gamepad): Set<string> {
    const on = new Set<string>(), b = (i: number) => !!gp.buttons[i]?.pressed;
    for (const [name, i] of Object.entries(PAD)) if (b(i)) on.add(name);
    const x = gp.axes[0] || 0, y = gp.axes[1] || 0;
    if (b(PAD.UP) || y < -0.6) on.add("up");
    if (b(PAD.DOWN) || y > 0.6) on.add("down");
    if (b(PAD.LEFT) || x < -0.6) on.add("left");
    if (b(PAD.RIGHT) || x > 0.6) on.add("right");
    ["UP", "DOWN", "LEFT", "RIGHT"].forEach((d) => on.delete(d));
    return on;
  }
  const REPEAT = new Set(["up", "down", "left", "right", "LB", "RB"]);
  function padTick() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const now = performance.now(), on = new Set<string>();
    pads.forEach((gp) => padControls(gp).forEach((c) => on.add(c)));
    for (const c of on) {
      const t = padHeld.get(c);
      if (t === undefined) { padHeld.set(c, now); padAction(c)?.(); }
      // held directions and shoulders repeat after a short pause
      else if (REPEAT.has(c) && now - t > 380) { padHeld.set(c, now - 380 + 110); padAction(c)?.(); }
    }
    for (const c of [...padHeld.keys()]) if (!on.has(c)) padHeld.delete(c);
  }
  function padLoop() { padTick(); requestAnimationFrame(padLoop); }
  window.addEventListener("gamepadconnected", (e) => { flash("🎮 CONTROLLER READY"); try { (e as GamepadEvent).gamepad.vibrationActuator?.playEffect("dual-rumble", { duration: 120, strongMagnitude: 0.3, weakMagnitude: 0.5 }); } catch {} });
  requestAnimationFrame(padLoop);

  // Keep keyboard focus out of buttons so Space/Enter always go to our handler.
  document.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (b && b.id !== "accountBtn" && !b.closest("#accountDialog, .workout-order, #picker, #planview, .mobile-home-actions")) b.blur();
  });

  $("nextBtn").onclick = next;
  $("backBtn").onclick = back;
  $("altBtn").onclick = otherVideo;
  $("fsBtn").onclick = toggleFullscreen;
  $("favBtn").onclick = favCurrent;
  $("nopeBtn").onclick = nopeCurrent;
  $("wzBack").onclick = () => wzGo(-1);
  $("quitBtn").onclick = () => quit();
  $("homeBtn").onclick = () => { show("home"); renderHome(); };
  $("settingsBtn").onclick = () => toggleSheet(true);
  $("calBtn").onclick = openCalendar;
  $("stats").onclick = openCalendar;
  $("calBack").onclick = () => { show("home"); renderHome(); };
  $("calPrev").onclick = () => calShift(-1);
  $("calNext").onclick = () => calShift(1);
  $("menuBack").onclick = () => { show("home"); renderHome(); };
  $("shuffleBtn").onclick = reshuffle;
  $("saveSetBtn").onclick = saveSet;
  $("delSetBtn").onclick = deleteSet;
  $("setStart").onclick = startMenuSet;
  $("sheetClose").onclick = () => toggleSheet(false);
  $("sheet").addEventListener("click", (e) => { if ((e.target as HTMLElement).id === "sheet") toggleSheet(false); });

  // ---------- WELCOME: show a first-time visitor what's here instead of dropping them into the wizard ----------
  const welcomeOpen = () => !$("welcome").classList.contains("hidden");
  const TILES = [
    { title: "Try a workout", text: "Looping demos and form cues. Press Space or Enter to advance.",
      move: "gobletSquat", color: "#e8336b", go: () => startSession(program()[0]) },
    { title: "Build my plan", text: "Four quick taps make a weekly rotation. Rate how it felt, ♥ moves you love, skip ones you don't. It adapts.",
      move: "couchHipThrust", color: PLAN_CARD.color, go: openWizard },
    { title: "Build a workout", text: `Pick Butt, Legs, Core, Arms… and get a balanced set, or browse all ${Object.keys(EX).length} moves. Pin the ones you like to the home screen.`,
      move: "fireHydrant", color: MENU_CARD.color, go: openMenu },
    { title: "Progress", text: "A calendar of every workout, day streaks, your weekly goal and how each workout felt.",
      move: "deadBug", color: "#3b82f6", go: openCalendar },
  ];
  function openWelcome() {
    stopPreview();
    $("welcomeKicker").textContent = DEMO ? "DEMO · SAMPLE DATA" : "WELCOME";
    $("welcomeTiles").innerHTML = TILES.map((t, i) => `
      <button class="wtile" data-i="${i}" style="--c:${t.color}">
        <img alt=""><span class="wtile-shade"></span>
        <span class="wtile-body"><b>${t.title}</b><span>${t.text}</span></span>
      </button>`).join("");
    $("welcomeTiles").querySelectorAll<UIElement>(".wtile").forEach((b) => {
      const t = TILES[+b.dataset.i];
      setImg(b.querySelector("img"), previewVideo(t.move));
      b.onclick = () => pickTile(+b.dataset.i);
    });
    $("welcomeDemo").innerHTML = DEMO
      ? `This is a demo with 8 weeks of made-up workouts so you can see everything filled in. <a href="./">Start for real →</a>`
      : `Want to see it after a couple of months of use? <a href="?demo">Open the demo with sample progress →</a>`;
    $("welcome").classList.remove("hidden");
  }
  function closeWelcome() { $("welcome").classList.add("hidden"); startPreview(); }
  function pickTile(i) { $("welcome").classList.add("hidden"); sfx("start"); TILES[i].go(); }
  $("welcomeClose").onclick = closeWelcome;
  $("welcome").addEventListener("click", (e) => { if ((e.target as HTMLElement).id === "welcome") closeWelcome(); });
  $("tourBtn").onclick = openWelcome;

  const settingHelp = {
    order: `<p><strong>Circuit · default.</strong> Do one set of each exercise in a round. Short sessions can move along while the muscles from the last exercise recover. A fast pace can leave you winded.</p>
      <p><strong>Straight sets.</strong> Finish one exercise before starting the next. This makes it easy to rest between demanding sets or focus on a heavier lift. Longer breaks can extend the workout.</p>
      <p>Both styles use the same prescribed sets and reps. Take a break whenever you need one to keep your form steady.</p>
      <p><a href="https://pubmed.ncbi.nlm.nih.gov/18438256/" target="_blank" rel="noopener noreferrer">Study comparing the two styles</a></p>`,
    sets: "<p>A set is one group of reps for one exercise. Custom workouts start at one set per move. The built-in plan starts at two full rounds, with one set of each exercise per round.</p>",
    rounds: "<p>The built-in workouts start at two full rounds. Choose three when you’re ready to repeat every exercise one more time. In straight sets, the same number applies to each exercise.</p>",
    sounds: "<p>App sounds are off by default. Turn them on if you want cues such as the completion chime. Demo videos always play muted.</p>",
    videos: "<p>Anyone gives you the widest choice of demos. Choose Women or Men to prioritize a presenter preference. The app can use another clip if there’s no match.</p>",
    coverage: "<p>Move left for a shorter workout focused on the big muscles. Move right to add exercises that cover more muscles in the selected area.</p>",
  };
  document.querySelectorAll<HTMLDetailsElement>(".setting-help").forEach((help) => {
    const summary = help.querySelector("summary");
    const panel = document.createElement("div");
    panel.className = "help-panel";
    panel.innerHTML = settingHelp[help.dataset.help];
    help.append(panel);
    let pinned = false;
    help.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") help.open = true; });
    help.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse" && !pinned && !panel.contains(document.activeElement)) help.open = false;
    });
    summary.onclick = (e) => {
      e.preventDefault();
      pinned = !pinned;
      help.open = pinned;
    };
    help.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !help.open) return;
      e.preventDefault();
      e.stopPropagation();
      pinned = help.open = false;
      summary.focus();
    });
    document.addEventListener("click", (e) => {
      if (help.contains(e.target as Node)) return;
      pinned = help.open = false;
    });
  });

  renderHome();
  if (DEMO) {
    const tag = document.createElement("a");
    tag.className = "demo-tag"; tag.href = "./"; tag.textContent = "DEMO · sample data · start for real →";
    document.body.appendChild(tag);
  }
  if (DEMO || (!plan && !history().length && !store.get("welcomeSeen", false))) { store.set("welcomeSeen", true); openWelcome(); }
  setInterval(tick, 100);

  // exposed for quick testing in the console
  window.__workout = {
    get state() { return S; }, get player() { return player; }, get preview() { return preview; }, get focus() { return focus; },
    startSession, next, back, setFocus, buildSet, poolFor, openMenu, get menuSet() { return menuSet; },
    openWizard, openCalendar, padTick, get wz() { return wz; }, get plan() { return plan; }, get cards() { return CARDS; },
  };
})();
