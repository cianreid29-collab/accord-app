"use strict";
const $ = (id) => document.getElementById(id),
  all = (sel) => [...document.querySelectorAll(sel)],
  clamp = (n, a, b) => Math.max(a, Math.min(n, b)),
  now = () => performance.now() / 1000;
all("[data-i]").forEach((i) => (i.innerHTML = icons[i.dataset.i]));
const icon = (id, i) => ($(id).querySelector("i").innerHTML = icons[i]),
  press = (id, on) => $(id).setAttribute("aria-pressed", on),
  on = (id, fn) => ($(id).onclick = fn);
for (let x of [2, 8, 12, 17, 26, 34, 72, 81, 85, 91, 97]) {
  let y = 56 + Math.sin(x) * 14;
  $("trees").innerHTML +=
    '<path d="M' + x + " " + y + 'l-6 18h3l-6 13h7v16h4V87h7l-6-13h3Z"/>';
}
let toast;
function say(s) {
  clearTimeout(toast);
  $("notice").textContent = s;
  $("notice").hidden = false;
  toast = setTimeout(() => ($("notice").hidden = true), 3500);
}
function show(id) {
  all("dialog>div").forEach((e) => (e.hidden = e.id !== id));
  $("dialog").showModal();
}
function closePanel() {
  $("dialog").close();
}
for (let [id, p] of Object.entries({
  pick: "choose",
  info: "help",
  credits: "help",
  settings: "prefs",
  repeat: "range",
}))
  on(id, () => show(p));
$("dialog").onclick = (e) => {
  if (e.target === $("dialog")) closePanel();
};
function download(data, name) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// Piano acoustique échantillonné. Les sources sont partagées par le lecteur et le jeu direct.
let ctx,
  master,
  compressor,
  out,
  muted = false;
const bank = {},
  active = new Map(),
  pedaled = new Set(),
  pedals = new Set(),
  history = [];
function audio() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: "interactive" });
    master = ctx.createGain();
    compressor = ctx.createDynamicsCompressor();
    out = ctx.createMediaStreamDestination();
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 5;
    compressor.connect(master);
    master.connect(ctx.destination);
    master.connect(out);
    volume();
  }
  if (ctx.state === "suspended") ctx.resume();
}
function buffer(n) {
  return (bank[n] ??= ctx.decodeAudioData(
    Uint8Array.from(atob(samples[n]), (c) => c.charCodeAt(0)).buffer,
  ));
}
function warm() {
  audio();
  for (let n of Object.keys(samples))
    buffer(n).catch(() => say("Décodage audio indisponible"));
}
function tone(n, v = 0.75, delay = 0, duration = Infinity, channel = pianoStrip) {
  audio();
  let base = clamp(Math.round(n / 3) * 3, 21, 108),
    source = ctx.createBufferSource(),
    gain = ctx.createGain(),
    start = ctx.currentTime + delay,
    ended = false,
    started = false;
  source.playbackRate.value = 2 ** ((n - base) / 12);
  source.connect(gain);
  gain.connect(stripNode(channel));
  gain.gain.value = 0.9 * Math.pow(v, 1.35);
  if (v < 0.54) {
    let f = ctx.createBiquadFilter();
    f.frequency.value = 2400 + v * 6200;
    source.disconnect();
    source.connect(f);
    f.connect(gain);
  }
  function release(at, tail) {
    gain.gain.setTargetAtTime(0, at, tail);
    source.stop(at + tail * 7);
  }
  buffer(base)
    .then((b) => {
      if (ended) return;
      source.buffer = b;
      started = true;
      source.start(start);
      if (isFinite(duration)) release(start + Math.max(0.05, duration), 0.085);
    })
    .catch(() => say("Piano indisponible dans ce navigateur"));
  return (fast = false) => {
    if (ended) return;
    ended = true;
    if (started) release(ctx.currentTime, fast ? 0.012 : 0.1);
  };
}
const fill = (e) =>
  e.style.setProperty("--p", (100 * (e.value - e.min)) / (e.max - e.min) + "%");
function volume() {
  fill($("vol"));
  icon("mute", muted || !+$("vol").value ? "volume-x" : "volume-2");
  if (master)
    master.gain.setTargetAtTime(
      muted ? 0 : $("vol").value / 76,
      ctx.currentTime,
      0.01,
    );
}
$("vol").oninput = () => {
  muted = false;
  volume();
};
on("mute", () => {
  muted = !muted;
  volume();
});
volume();
const black = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0],
  shift = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6]; // MIDIVisualizer, MIDIUtils.cpp
const white = (n) => 7 * Math.floor(n / 12) + shift[n % 12],
  nameOf = (n) =>
    "Do Do♯ Ré Ré♯ Mi Fa Fa♯ Sol Sol♯ La La♯ Si".split(" ")[n % 12],
  noteName = (n) => nameOf(n) + (Math.floor(n / 12) - 1);
let music = [],
  notes = [],
  beats = 4,
  total = 0,
  pos = 0,
  start = 0,
  end = 0,
  loop = false,
  bpm = 88,
  practice = false,
  playing = false,
  direct = false,
  lastTime,
  idx,
  voices = [],
  expected = new Set(),
  page = -1,
  keyboard = {},
  labels = true,
  octave = 4;
function stopSound() {
  cancelMidi();
  voices.forEach((x) => x.stop(true));
  voices = [];
}
function pause() {
  playing = false;
  stopSound();
  icon("play", "play");
  $("play").title = "Lecture (espace)";
}
function speed(v) {
  bpm = clamp(Math.round(+v) || 88, 25, 240);
  $("tempo").value = bpm;
  reset();
}
$("tempo").onchange = (e) => speed(e.target.value);
on("minus", () => speed(bpm - 5));
on("plus", () => speed(bpm + 5));
function reset() {
  stopSound();
  lastTime = now();
  idx = notes.findIndex((x) => x.t >= pos - 0.0001);
  if (idx < 0) idx = notes.length;
  if (playing && !practice)
    for (let x of notes.slice(0, idx)) if (x.t + x.d > pos) schedule(x);
  targets();
}
function targets() {
  expected.clear();
  if (practice && !direct) {
    for (let j = idx; j < notes.length && notes[j].t - notes[idx].t < 0.04; j++)
      expected.add(notes[j].n);
  }
  hint();
}
function hint() {
  $("tip").hidden = !practice || direct;
  $("tip").textContent = expected.size
    ? "Joue " + [...expected].map(noteName).join(" + ")
    : "Fin du passage";
}
function schedule(x) {
  const channel = strips[partIndex(x)]; if (!audible(channel)) return;
  if (accompanying() && x.track === trackChoice) return;
  let dt = ((x.t - pos) * 60) / bpm,
    len = ((Math.min(end, x.t + x.d) - Math.max(x.t, pos)) * 60) / bpm;
  if (len > 0) sendPart(x, Math.max(0, dt), len);
  if (len > 0 && localPiano())
    voices.push({
      until: x.t + x.d + 2,
      stop: tone(x.n, x.v ?? 0.75, Math.max(0, dt), len * 0.96, channel),
    });
}
function jump(t) {
  pos = clamp(t, start, end);
  reset();
  if (practice && idx < notes.length) pos = notes[idx].t;
}
function play() {
  if (direct) return;
  if (playing) {
    pause();
    waitPaused = true;
    return;
  }
  if (!notes.length) {
    say("Aucune note pour cette sélection");
    return;
  }
  warm();
  if (pos >= end || (practice && idx >= notes.length)) pos = start;
  waitPaused = false;
  playing = true;
  icon("play", "pause");
  $("play").title = "Pause (espace)";
  jump(pos);
}
let waitPaused = false;
function advance(n) {
  if (!practice || direct || !expected.size) return;
  if (!playing) {
    if (waitPaused) return;
    play();
  }
  if (!expected.has(n)) {
    $("tip").textContent =
      noteName(n) + " · Essaie " + [...expected].map(noteName).join(" + ");
    return;
  }
  expected.delete(n);
  if (expected.size) {
    hint();
    return;
  }
  let t = notes[idx].t;
  while (idx < notes.length && notes[idx].t - t < 0.04) idx++;
  if (idx === notes.length) {
    if (loop) {
      jump(start);
      return;
    }
    pause();
    pos = end;
    say("Passage terminé !");
  } else pos = notes[idx].t;
  targets();
}
function update() {
  let t = now();
  if (playing && !practice) {
    pos += ((t - lastTime) * bpm) / 60;
    lastTime = t;
    if (pos >= end) {
      if (loop) jump(start);
      else {
        pos = end;
        pause();
        return;
      }
    }
    while (idx < notes.length && notes[idx].t <= pos + (0.09 * bpm) / 60)
      schedule(notes[idx++]);
    voices = voices.filter((x) => x.until >= pos);
  }
}
function accompanying() {
  return !practice && trackChoice >= 0 && $("minusOne").checked;
}
function selectNotes() {
  $("playAlong").hidden = practice || trackChoice < 0 || trackNames.length < 2;
  $("scoreTip").textContent =
    trackChoice < 0 &&
    $("titleText").textContent === "Reflets" &&
    trackNames.length === 4
      ? "Portée · Thème et basse"
      : "";
  $("hand").disabled = accompanying();

  notes = music
    .filter(
      (x) =>
        (trackChoice < 0 || accompanying() || x.track === trackChoice) &&
        ($("hand").value === "both" || $("hand").value === x.h) &&
        x.t < end &&
        x.t + x.d > start,
    )
    .map((x) => ({
      ...x,
      t: Math.max(x.t, start),
      d: Math.min(end, x.t + x.d) - Math.max(x.t, start),
    }));
  page = -1;
  layout();
  jump(pos);
}
function setMode(p) {
  pause();
  waitPaused = false;
  practice = p;
  $("minusOne").checked = false;
  selectNotes();
  press("listen", !p);
  press("learn", p);
  jump(pos >= end ? start : pos);
}
on("learn", () => setMode(true));
on("listen", () => setMode(false));
$("hand").onchange = () => {
  pause();
  selectNotes();
};
on("play", play);
on("prev", () => jump((Math.ceil(pos / beats - 0.01) - 1) * beats));
on("next", () => jump((Math.floor(pos / beats) + 1) * beats));
on("back", () => jump((Math.floor(pos / beats) - 4) * beats));
on("forward", () =>
  jump(Math.min(end - beats, (Math.floor(pos / beats) + 4) * beats)),
);
$("seek").oninput = (e) => jump(+e.target.value);
function range(enabled) {
  loop = enabled;
  let a = clamp(Math.floor(+$("from").value), 1, total),
    b = clamp(Math.floor(+$("to").value), a, total);
  $("from").value = a;
  $("to").value = b;
  start = loop ? (a - 1) * beats : 0;
  end = loop ? b * beats : total * beats;
  $("repeat").classList.toggle("active", loop);
  $("loopText").textContent = loop ? a + " – " + b : "Boucle";
  if (loop) pos = start;
  selectNotes();
  closePanel();
}
on("set", () => range(true));
on("clear", () => range(false));
function load(title, author, list, meter, tempo, names = []) {
  if (!list.length) throw Error("Ce morceau ne contient pas de notes.");
  pause();
  switchView(false);
  parts(names);
  initMix(names);
  music = list.sort((a, b) => a.t - b.t);
  beats = meter;
  pos = 0;
  total = Math.ceil(music.reduce((a, x) => Math.max(a, x.t + x.d), 0) / beats);
  $("hand").value = "both";
  $("seek").max = total * beats;
  $("titleText").textContent = title;
  $("subtitle").textContent =
    author +
    "   ·   " +
    total +
    " mesure" +
    (total > 1 ? "s" : "") +
    "   ·   " +
    beats +
    "/4";
  $("from").max = $("to").max = total;
  $("from").value = 1;
  $("to").value = Math.min(total, 4);
  range(false);
  speed(tempo);
  setMode(false);
}
function demo(ode) {
  let list = [],
    t = 0;
  function phrase(arr) {
    for (let a of arr) {
      let [n, d = 1] = Array.isArray(a) ? a : [a];
      list.push({ t, n, d, h: "r", v: t % 4 === 0 ? 0.81 : 0.7 });
      t += d;
    }
  }
  let A = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64],
    B = [
      62,
      62,
      64,
      60,
      62,
      [64, 0.5],
      [65, 0.5],
      64,
      60,
      62,
      [64, 0.5],
      [65, 0.5],
      64,
      62,
      60,
      62,
      [55, 2],
    ];
  if (ode) {
    phrase([
      ...A,
      [64, 1.5],
      [62, 0.5],
      [62, 2],
      ...A,
      [62, 1.5],
      [60, 0.5],
      [60, 2],
      ...B,
      ...A,
      [62, 1.5],
      [60, 0.5],
      [60, 2],
    ]);
  } else {
    for (let a of [
      [60, 62, 64, 60],
      [64, 65, [67, 2]],
      [[67, 0.5], [69, 0.5], [67, 0.5], [65, 0.5], 64, 60],
      [60, 55, [60, 2]],
    ]) {
      phrase(a);
      phrase(a);
    }
  }
  let bass = ode
    ? [
        48, 55, 47, 55, 45, 52, 43, 50, 48, 55, 47, 55, 45, 52, 43, 48, 43, 48,
        43, 48, 43, 48, 50, 43, 48, 55, 47, 55, 45, 52, 43, 48,
      ]
    : [48, 55, 48, 55, 48, 55, 48, 55, 48, 53, 48, 53, 48, 55, 48, 55];
  bass.forEach((n, j) => list.push({ n, t: j * 2, d: 2, h: "l", v: 0.54 }));
  load(
    ode ? "Ode à la joie" : "Frère Jacques",
    ode ? "Ludwig van Beethoven" : "Traditionnel",
    list,
    4,
    ode ? 92 : 84,
  );
}
on("ode", () => demo(true));
on("frere", () => demo(false));
on("import", () => {
  closePanel();
  $("file").click();
});
on("open", () => {
  pendingImport = false;
  $("file").click();
});
$("file").onchange = async (e) => {
  let f = e.target.files[0];
  if (!f) return;
  e.target.value = "";
  try {
    let p;
    if (/\.json$/i.test(f.name)) p = JSON.parse(await f.text());
    else {
      let m = new Midi(await f.arrayBuffer()),
        sig = m.header.timeSignatures[0]?.timeSignature || [4, 4];
      if (
        sig[1] !== 4 ||
        m.header.timeSignatures.some(
          (x) => x.timeSignature.join() != sig.join(),
        )
      )
        throw Error("Mesure fixe en /4 requise.");
      p = {
        title: f.name.replace(/\.midi?$/i, ""),
        beats: sig[0],
        tempo: m.header.tempos[0]?.bpm || 100,
        tracks: m.tracks
          .filter((r) => r.notes.length && r.channel !== 9)
          .map((r) => ({
            name: r.name,
            notes: r.notes.map((x) => ({
              n: x.midi,
              t: x.ticks / m.header.ppq,
              d: x.durationTicks / m.header.ppq,
              v: x.velocity,
            })),
          })),
      };
    }
    if (!Number.isInteger(p.beats) || p.beats < 1 || p.beats > 16)
      throw Error("Mesure non prise en charge.");
    let avg = p.tracks.map(
      (r) => r.notes.reduce((s, x) => s + x.n, 0) / r.notes.length,
    );
    let list = p.tracks.flatMap((r, i) =>
      r.notes.map((x) => ({
        ...x,
        track: i,
        h:
          avg.length === 2 && avg[0] !== avg[1]
            ? avg[i] > avg[1 - i]
              ? "r"
              : "l"
            : x.n >= 60
              ? "r"
              : "l",
      })),
    );
    if (
      !list.every(
        (x) =>
          Number.isInteger(x.n) &&
          x.n >= 0 &&
          x.n <= 127 &&
          Number.isFinite(x.t) &&
          x.t >= 0 &&
          Number.isFinite(x.d) &&
          x.d > 0 &&
          x.t + x.d < 1e6 &&
          (!("v" in x) || (x.v > 0 && x.v <= 1)),
      )
    )
      throw Error("Notes invalides.");
    if (inMenu() && list.length) chooseMode(false);
    pendingImport = false;
    load(
      String(p.title),
      "Import MIDI",
      list,
      p.beats,
      p.tempo,
      p.tracks.map((r, i) => String(r.name || "Piste " + (i + 1))),
    );
    say("Tempo fixe · Partition simplifiée, sans percussion");
  } catch (err) {
    pendingImport = false;
    say("Import impossible. " + err.message);
  }
};
function saveMidi(list, rate, meter, title, offset = 0, cc = []) {
  if (!list.length) {
    say("Aucune note à exporter");
    return;
  }
  let m = new Midi();
  m.header.setTempo(rate);
  m.header.timeSignatures.push({ ticks: 0, timeSignature: [meter, 4] });
  const grouped = list[0].track !== undefined;
  for (let h of grouped ? [...trackNames.keys()] : ["r", "l"]) {
    let ns = list.filter((x) => (grouped ? x.track === h : x.h === h));
    if (!ns.length) continue;
    let r = m.addTrack();
    r.name = grouped
      ? trackNames[h]
      : h === "r"
        ? "Main droite"
        : "Main gauche";
    r.channel = grouped ? h % 16 : +(h === "l");
    for (let x of ns)
      r.addNote({
        midi: x.n,
        ticks: Math.round((x.t - offset) * m.header.ppq),
        durationTicks: Math.max(1, Math.round(x.d * m.header.ppq)),
        velocity: x.v ?? 0.75,
      });
    for (let x of cc)
      r.addCC({
        number: 64,
        value: x.v,
        ticks: Math.round(x.t * m.header.ppq),
      });
  }
  download(new Blob([m.toArray()]), title + ".mid");
}
on("export", () => {
  saveMidi(notes, bpm, beats, $("titleText").textContent, start);
  closePanel();
});
// Portée. Les positions horizontales viennent de la gravure, y compris les silences.
let anchors = [],
  glyphs = [];
function voice(h,from=firstBar,to=limit,filter=filter) {
  let line = "";
  for (let m = from; m < to; m++) {
    let a = m * beats,
      slots = new Map(),
      cursor = 0;
    for (let x of music) {
      if (x.t >= a + beats) break;
      if (
        (filter < 0 &&
          $("titleText").textContent === "Reflets" &&
          trackNames.length === 4 &&
          x.track > 1) ||
        (filter >= 0 && filter !== partIndex(x)) ||
        x.h !== h ||
        x.t + x.d <= a
      )
        continue;
      let t = clamp(Math.round((x.t - a) * 4), 0, beats * 4 - 1),
        d = Math.max(1, Math.round((x.t + x.d - a) * 4) - t);
      if (!slots.has(t)) slots.set(t, { ns: new Set(), d });
      let g = slots.get(t);
      g.ns.add(x.n);
      g.d = Math.min(g.d, d);
    }
    let times = [...slots.keys()];
    for (let [i, t] of times.entries()) {
      if (t > cursor) line += "z" + (t - cursor) + " ";
      let g = slots.get(t),
        d = Math.min(g.d, (times[i + 1] ?? beats * 4) - t);
      let chord = [...g.ns]
        .sort((a, b) => a - b)
        .map((n) => {
          let o = Math.floor(n / 12) - 5;
          return (
            [
              "=C",
              "^C",
              "=D",
              "^D",
              "=E",
              "=F",
              "^F",
              "=G",
              "^G",
              "=A",
              "^A",
              "=B",
            ][n % 12] + (o < 0 ? "," : "'").repeat(Math.abs(o))
          );
        })
        .join("");
      if (
        ![...slots.values()].some((s) => [...s.ns].some((n) => black[n % 12]))
      )
        chord = chord.replaceAll("=", "");
      line +=
        (g.ns.size > 1 ? "[" + chord + "]" : chord) +
        d +
        ((t + d) % 4 === 0 ? " " : "");
      cursor = t + d;
    }
    if (cursor < beats * 4) line += "z" + (beats * 4 - cursor);
    line += " | ";
  }
  return line;
}
let slices = [],
  sliding = 0,
  slideAt = 0,
  origin = 0,
  goal = 0,
  firstBar = 0,
  limit = 0;
function engrave(m) {
  firstBar = Math.max(0, m - 3);
  limit = Math.min(Math.max(5, total), firstBar + 18);
  let abc =
    "X:1\nM:" +
    beats +
    "/4\nL:1/16\n%%stretchlast 1\n%%score {1 | 2}\nV:1 clef=treble\nV:2 clef=bass\nK:C\n[V:1] " +
    voice("r") +
    "\n[V:2] " +
    voice("l");
  let a = ABCJS.renderAbc("masterScore", abc, {
    add_classes: true,
    staffwidth: 70 + (limit - firstBar) * 205,
    paddingtop: 25,
    paddingbottom: 9,
    responsive: "resize",
  })[0];
  let svg = $("masterScore").querySelector("svg"),
    height = svg.viewBox.baseVal.height;
  svg.querySelector("g").id = "staffMusic";
  const bounds = [70],
    positions = new Map();
  glyphs = [];
  for (let [i, s] of a.lines[0].staff.entries()) {
    let t = firstBar * beats;
    for (let e of s.voices[0]) {
      if (e.el_type === "bar" && !i) bounds.push(e.abselem.x + 1);
      if (e.el_type !== "note") continue;
      if (!positions.has(t) || !e.rest) positions.set(t, e.abselem.x + 5);
      if (!e.rest)
        glyphs.push({
          t,
          end: t + e.duration * 4,
          h: i ? "l" : "r",
          els: e.abselem.elemset,
        });
      t += e.duration * 4;
    }
  }
  function crop(x, w) {
    let node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    node.setAttribute("viewBox", [x, 0, w, height].join(" "));
    node.setAttribute("preserveAspectRatio", "none");
    node.innerHTML = '<use href="#staffMusic"/>';
    return node;
  }
  $("clefs").replaceChildren(crop(9, 61));
  $("sheet").style.aspectRatio = "1086 / " + height;
  let track = $("score");
  track.replaceChildren();
  slices = [];
  anchors = [];
  for (let i = 0; i < limit - firstBar; i++) {
    let left = bounds[i],
      width = bounds[i + 1] - left,
      number = i + firstBar,
      el = document.createElement("div");
    el.className = "measure";
    el.style.left = i * 20 + "%";
    let label = document.createElement("span");
    label.textContent = number < total ? number + 1 : "–";
    el.append(crop(left, width), label);
    track.append(el);
    slices.push(label);
    for (let [t, x] of positions)
      if (t >= number * beats && t < (number + 1) * beats)
        anchors.push([t, i + clamp((x - left) / width, 0.02, 0.99)]);
  }
  anchors.push([limit * beats, limit - firstBar]);
}
function score() {
  if (direct || $("hide").checked || $("project").checked) return;
  let m = Math.floor(Math.min(pos, end - 0.0001) / beats),
    max = Math.max(0, total - 5),
    p = clamp(m - 3, 0, max);
  let rebuild = page < 0 || p < firstBar || p + 5 > limit;
  if (rebuild) engrave(p);
  let reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let lead = clamp(beats * 0.23, 0.25, 0.85);
  let nextPage = clamp(
    Math.floor(
      (Math.min(pos, end - 0.001) + (practice || reduced ? 0 : lead)) / beats,
    ) - 3,
    0,
    max,
  );
  if (nextPage + 5 > limit) engrave(nextPage);
  if (rebuild || Math.abs(nextPage - goal) > 1 || reduced) {
    sliding = origin = goal = nextPage;
    slideAt = 0;
  }
  if (goal !== nextPage) {
    origin = sliding;
    goal = nextPage;
    slideAt = now();
  }
  let f = clamp((now() - slideAt) / Math.min(0.48, (lead * 60) / bpm), 0, 1);
  sliding = origin + (goal - origin) * f * f * (3 - 2 * f);
  page = p;
  $("score").style.transform =
    "translate3d(" + (firstBar - sliding) * 20 + "%,0,0)";
  let j = anchors.findIndex((a) => a[0] > pos);
  if (j < 0) j = anchors.length - 1;
  let [t, l] = anchors[Math.max(0, j - 1)],
    [u, r] = anchors[j];
  $("cursor").style.left =
    (l + ((r - l) * (pos - t)) / (u - t || 1) + firstBar - sliding) * 20 + "%";
  for (let i = 0; i < slices.length; i++)
    slices[i].classList.toggle("current", m === firstBar + i);
  $("back").disabled = pos <= start;
  $("forward").disabled = (m + 1) * beats >= end;
  for (let g of glyphs) {
    let enabled = $("hand").value === "both" || $("hand").value === g.h;
    let color = !enabled
      ? "#bcbec9"
      : pos >= g.t && pos < g.end
        ? g.h === "r"
          ? "#009773"
          : "#7456ce"
        : "";
    if (color === g.color) continue;
    g.color = color;
    for (let el of g.els) {
      el.style.color = color;
      el.style.fill = color;
    }
  }
}
$("windowScore").onclick = (e) => {
  let box = $("windowScore").getBoundingClientRect(),
    x = ((e.clientX - box.left) * 5) / box.width + sliding - firstBar;
  if (anchors.length)
    jump(
      anchors
        .slice(0, -1)
        .reduce((a, b) => (Math.abs(a[1] - x) < Math.abs(b[1] - x) ? a : b))[0],
    );
};
// Entrées clavier, MIDI, souris et tactile
let midi,
  port,
  recording = false,
  recordStart,
  take = [],
  cc = [],
  saved = [],
  savedRate = 88,
  sustained = false;
function noteOn(id, n, v = 0.8) {
  if (n < 0 || n > 127) return;
  noteOff(id);
  let a = {
    n,
    birth: now(),
    h: n >= 60 ? "r" : "l",
    v,
    stop: localPiano() ? tone(n, v) : () => {},
  };

  active.set(id, a);
  captureLoop(a);
  history.push(a);
  if (recording) {
    a.entry = { n, h: a.h, t: ((a.birth - recordStart) * bpm) / 60, v, d: 0 };
    take.push(a.entry);
  }
  advance(n);
  if (bus) a.off = midiAttack(a);
  status();
}
function noteOff(id) {
  let a = active.get(id);
  if (!a) return;
  active.delete(id);
  a.off?.();
  a.death = now();
  releaseLoop(a);
  if (a.entry && !a.entry.d)
    a.entry.d = Math.max(0.04, ((a.death - a.birth) * bpm) / 60);
  if (pedals.size) pedaled.add(a);
  else a.stop();
  status();
}
function sustain(id, down) {
  if (down) pedals.add(id);
  else pedals.delete(id);
  if (!pedals.size) {
    for (let a of pedaled) a.stop();
    pedaled.clear();
  }
  if (sustained !== !!pedals.size) {
    sustained = !!pedals.size;
    if (bus)
      for (let channel of route === "split"
        ? [0, 1]
        : [routeChannel({ h: "r" })])
        sendMidi(176, channel, 64, sustained ? 127 : 0);
    if (recording)
      cc.push({ t: ((now() - recordStart) * bpm) / 60, v: +sustained });
  }
  status();
}
function panic() {
  pedals.clear();
  sustain("", false);
  for (let id of [...active.keys()]) noteOff(id);
}
function status() {
  $("liveNote").textContent =
    chordLabel() + ([...active.values()].map((x) => noteName(x.n)).join("  ·  ") ||
      "Joue sur le piano ou connecte ton clavier MIDI") +
    (pedals.size ? "   —   Pédale" : "");
}
function receive({ data: [cmd, n, v] }) {
  signalMidi(cmd, n, v);
  if (inMenu()) return;
  let type = cmd & 240,
    ch = cmd & 15,
    id = "m" + ch + ":" + n;
  if (type === 144 && v) noteOn(id, n, v / 127);
  if (type === 128 || (type === 144 && !v)) noteOff(id);
  if (type === 176 && n === 64) sustain(ch, v >= 64);
  if (type === 176 && (n === 123 || n === 120)) panic();
}
function trace(id, x) {
  const el = $(id);
  el.textContent = x;
  el.classList.add("traffic");
  clearTimeout(el.timer);
  el.timer = setTimeout(() => el.classList.remove("traffic"), 280);
}
let preferredInput = null,
  openingInput = null,
  accessBusy = false,
  wantsKeyboard = false,
  attempt = 0,
  probeTimer;
const isMac = /Mac/.test(navigator.platform || navigator.userAgent);
const isAppleMobile =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (isMac && navigator.maxTouchPoints > 1);
const platformName = isAppleMobile
  ? "iOS / iPadOS"
  : isMac
    ? "macOS"
    : /Win/.test(navigator.platform)
      ? "Windows"
      : "Ordinateur";
function browserName() {
  const ua = navigator.userAgent;
  return /Edg\//.test(ua)
    ? "Edge"
    : /Firefox|FxiOS/.test(ua)
      ? "Firefox"
      : /Chrom(e|ium)|CriOS/.test(ua)
        ? "Chrome / Chromium"
        : /Safari/.test(ua)
          ? "Safari"
          : "Navigateur";
}
const hasMidi = () =>
  !!window.accordMac || typeof navigator.requestMIDIAccess === "function";
function preflight() {
  if (window.accordMac) return "";
  if (!window.isSecureContext)
    return "Page non sécurisée. Ouvre Accord directement depuis le fichier téléchargé, en HTTPS ou sur localhost dans Chrome ou Edge.";
  if (!hasMidi()) {
    if (isMac && !isAppleMobile)
      return "Ce navigateur ne propose pas Web MIDI ici. Pour utiliser tes claviers, lance Ouvrir-Accord.command depuis l’archive Mac, ou ouvre index.html dans Chrome ou Edge.";
    if (isAppleMobile)
      return "Ce navigateur mobile ne propose pas Web MIDI. Pour ton clavier USB, ouvre Accord sur ordinateur dans Chrome ou Edge.";
    return (
      browserName() +
      " ne propose pas Web MIDI ici. Pour utiliser ton clavier, ouvre index.html dans Chrome ou Edge sur ordinateur. Le piano à l’écran et les fichiers MIDI restent utilisables ici."
    );
  }
  let policy = document.permissionsPolicy || document.featurePolicy;
  try {
    if (policy?.features?.().includes("midi") && !policy.allowsFeature("midi"))
      return "Cette page bloque le MIDI. Ouvre Accord dans son propre onglet, hors de l’aperçu. Sur un poste géré, vérifie les restrictions du site avec l’administrateur.";
  } catch {}
  return "";
}
function midiReason(err) {
  const local =
    location.protocol === "file:"
      ? " Si le fichier local est bloqué, utilise la version sur localhost."
      : "";
  const pop =
    window.top !== window
      ? " Ouvre le fichier téléchargé hors de cet aperçu."
      : "";
  switch (err?.name) {
    case "NotAllowedError":
    case "SecurityError":
      return (
        "Accès MIDI refusé ou bloqué. Dans les paramètres du site, autorise les appareils MIDI puis recharge la page." +
        pop +
        local +
        (browserName() === "Firefox"
          ? " Firefox peut demander une extension d’autorisation pour ce site."
          : "")
      );
    case "NotSupportedError":
      return "Service MIDI non pris en charge. Essaie une version récente de Chrome ou Edge sur ordinateur.";
    case "InvalidStateError":
    case "NetworkError":
    case "NotReadableError":
      return "Le système n’a pas pu ouvrir le port. Ferme les autres applications MIDI pour le test, rebranche ton clavier puis réessaie.";
    case "AbortError":
      return "Connexion interrompue. Réessaie lorsque l’onglet est actif.";
    default:
      return (
        "Échec de la connexion MIDI" +
        (err?.name ? " (" + err.name + ")" : "") +
        ". Vérifie la connexion du clavier et relance la recherche." +
        local
      );
  }
}
function midiBadge() {
  let available = !!window.accordMac || (hasMidi() && isSecureContext);
  $("homeWarning").hidden = available;
  $("homeWarning").textContent = available
    ? ""
    : !isSecureContext
      ? "Pour le clavier MIDI, ouvre Accord en HTTPS ou sur localhost."
      : browserName() +
        " ne propose pas Web MIDI ici. " +
        (isMac && !isAppleMobile
          ? "Utilise le lanceur Mac ou ouvre Accord dans Chrome ou Edge."
          : "Utilise Chrome ou Edge sur ordinateur.");
  $("playIntro").hidden = reduced.matches;
  $("detected").textContent =
    platformName +
    " · " +
    browserName() +
    " · " +
    (window.accordMac ? "CoreMIDI · " : "") +
    (location.protocol === "file:"
      ? "Fichier local"
      : isSecureContext
        ? "Contexte sécurisé"
        : "Page non sécurisée");
  for (let [b, s] of [
    ["midi", "state"],
    ["homeMidi", "homeState"],
  ]) {
    $(s).textContent = port?.name || "Clavier MIDI";
    $(b).classList.toggle("ready", !!port);
    $(b).classList.toggle("waiting", !available);
    $(b).title = port
      ? "Entrée MIDI · " + port.name
      : "Connexion et diagnostic MIDI";
  }
  $("probe").hidden = !port;
}
function signalMidi(cmd, n, v) {
  if ((cmd & 240) !== 144 || !v) return;
  trace("traceIn", noteName(n) + " · canal " + ((cmd & 15) + 1));
  $("eventRead").textContent =
    noteName(n) + " · Canal " + ((cmd & 15) + 1) + " · Vélocité " + v;
  $("probe").classList.add("receiving");
  clearTimeout(probeTimer);
  probeTimer = setTimeout(() => $("probe").classList.remove("receiving"), 310);
}
function connect(p) {
  if (port !== p) {
    panic();
    if (port) {
      port.onmidimessage = null;
      port.close?.().catch?.(() => {});
    }
    port = p;
    $("eventRead").textContent = "Joue une note pour tester le clavier.";
  }
  if (port) port.onmidimessage = receive;
  $("traceIn").textContent = port ? "Joue une note" : "Aucune entrée";
  midiBadge();
}
function inputs() {
  return [...(midi?.inputs?.values() || [])].filter(
    (p) => p.state !== "disconnected" && !feedback(p, bus),
  );
}
function drawPorts(message) {
  const list = inputs();
  $("midiText").textContent =
    message ||
    (port
      ? "Entrée active · " + port.name
      : openingInput
        ? "Connexion à " + openingInput.name + "…"
        : list.length
          ? "Choisis un clavier dans la liste."
          : "Accès MIDI autorisé. Aucune entrée disponible. Vérifie le câble, le pilote ou le port choisi en sortie.");
  $("ports").replaceChildren();
  for (let p of list) {
    let b = document.createElement("button");
    b.className = "choice";
    b.textContent = (port === p ? "✓  " : "") + (p.name || "Clavier MIDI");
    b.setAttribute("aria-pressed", String(port === p));
    b.onclick = () => openInput(p);
    $("ports").append(b);
  }
}
async function openInput(p) {
  if (!p || port === p) return;
  let n = ++attempt;
  openingInput = p;
  drawPorts();
  try {
    await p.open?.();
    if (n !== attempt) return;
    if (!inputs().includes(p))
      throw new DOMException("Débranché", "InvalidStateError");
    preferredInput = p.id || p.name;
    connect(p);
    openingInput = null;
    drawPorts();
  } catch (err) {
    if (n !== attempt) return;
    openingInput = null;
    drawPorts("Impossible d’ouvrir " + p.name + ". " + midiReason(err));
  }
}
function devices() {
  if (!wantsKeyboard) return;
  const ps = inputs();
  if (port && !ps.includes(port)) {
    connect(null);
    say("Clavier MIDI déconnecté.");
  }
  if (openingInput && !ps.includes(openingInput)) {
    attempt++;
    openingInput = null;
  }
  drawPorts();
  if (port || openingInput) return;
  let p = ps.find((p) => (p.id || p.name) === preferredInput);
  if (!preferredInput) {
    let real = ps.filter(
      (p) => !/\bIAC\b|loopmidi|virtual|through|thru/i.test(p.name),
    );
    if (real.length === 1) p = real[0];
  }
  if (p) openInput(p);
}
async function getAccess() {
  const problem = preflight();
  if (problem) throw { diagnosis: problem };
  midi ??= await (window.accordMac
    ? window.accordMac()
    : navigator.requestMIDIAccess({ sysex: false }));
  midi.onstatechange = midiChange;
}
async function request() {
  if (accessBusy) return;
  if (!$("dialog").open) show("connect");
  midiBadge();
  wantsKeyboard = true;
  $("midiText").textContent =
    "Autorise l’accès aux appareils MIDI si le navigateur te le demande.";
  $("retry").disabled = accessBusy = true;
  try {
    await getAccess();
    if (!port) preferredInput = null;
    devices();
  } catch (err) {
    $("midiText").textContent = err.diagnosis || midiReason(err);
    $("ports").replaceChildren();
  } finally {
    $("retry").disabled = accessBusy = false;
  }
}
on("midi", request);
on("retry", request);
on("doneMidi", closePanel);

function finish() {
  if (!recording) return;
  panic();
  recording = false;
  if (paired) stopWav();
  paintAudio();
  $("record").classList.remove("recording");
  $("record").querySelector("span").textContent = "Enregistrer en MIDI";
  if (!take.length) {
    say("Aucune note enregistrée");
    return;
  }
  saved = take;
  savedRate = bpm;
  latestCC = cc.slice();
  $("resave").hidden = false;
  saveMidi(take, bpm, 4, "Accord - Jeu libre", 0, cc);
  $("replay").disabled = false;
}
on("record", () => {
  if (recording) return finish();
  panic();
  warm();
  take = [];
  cc = [];
  if ($("pair").checked && !wav) {
    if (!startWav()) return;
    paired = true;
  }
  recordStart = now();
  recording = true;
  $("record").classList.add("recording");
});
on("replay", () => {
  finish();
  load("Ma prise", "Jeu libre", saved, 4, savedRate);
});
function switchView(live) {
  if (!live) hideLooper();
  if (direct === live) return;
  finish();
  panic();
  pause();
  direct = live;
  history.length = 0;
  document.body.classList.toggle("direct", live);
  $("liveBar").hidden = !live;
  press("live", live);
  press("song", !live);
  layout();
  targets();
  page = -1;
}
on("live", () => {
  warm();
  switchView(true);
});
on("song", () => switchView(false));
const letters = "qzsedftgyhujk";
window.addEventListener("keydown", (e) => {
  if (
    inMenu() ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.repeat ||
    $("dialog").open ||
    (["INPUT", "SELECT"].includes(e.target.tagName) &&
      e.target.type !== "range")
  )
    return;
  let i = letters.indexOf(e.key.toLowerCase());
  if (i >= 0) noteOn("k" + e.code, (octave + 1) * 12 + i);
  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    e.preventDefault();
    octave = clamp(octave + (e.key === "ArrowUp" ? 1 : -1), 0, 7);
    say("Octave " + octave);
  }
  if (e.code === "KeyI") project(!$("project").checked);
  if (e.code === "Space") {
    e.preventDefault();
    if (direct) sustain("space", true);
    else play();
  }
  if (e.key === "Escape") quiet();
});
window.addEventListener("keyup", (e) => {
  noteOff("k" + e.code);
  if (e.code === "Space") sustain("space", false);
});
window.onblur = () => {
  for (let k of active.keys()) if (!k.startsWith("m")) noteOff(k);
  sustain("space", false);
};
for (let ev of ["pointerup", "pointercancel"])
  window.addEventListener(ev, (e) => noteOff("p" + e.pointerId));
function layout() {
  let lo = 36,
    hi = 83;
  if (direct || $("wide").checked) {
    lo = 21;
    hi = 108;
  }
  if (!direct)
    for (let a of notes) {
      lo = Math.min(lo, a.n);
      hi = Math.max(hi, a.n);
    }
  if (black[lo % 12]) lo--;
  if (black[hi % 12]) hi++;
  let count = white(hi) - white(lo) + 1;
  keyboard = {};
  $("keys").replaceChildren();
  for (let n = lo; n <= hi; n++) {
    let b = black[n % 12],
      w = (b ? 0.62 : 1) / count,
      l = (white(n) - white(lo) + (b ? 0.69 : 0)) / count,
      k = document.createElement("button");
    k.style.left = l * 100 + "%";
    k.style.width = w * 100 + "%";
    k.className = b ? "black" : "";
    k.title = noteName(n);
    if (
      labels &&
      !b &&
      innerWidth / count >= 16 &&
      (n % 12 === 0 || (count <= 30 && innerWidth > 730))
    )
      k.textContent = n % 12 === 0 ? noteName(n) : nameOf(n);
    k.onpointerdown = (e) => {
      e.preventDefault();
      noteOn("p" + e.pointerId, n);
    };
    k.onpointerenter = (e) => {
      if (
        e.buttons === 1 &&
        active.has("p" + e.pointerId) &&
        active.get("p" + e.pointerId).n !== n
      )
        noteOn("p" + e.pointerId, n);
    };
    $("keys").append(k);
    keyboard[n] = { n, l, w, k, b };
  }
}
on("names", () => {
  labels = !labels;
  press("names", labels);
  layout();
});
on("expand", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    say("Plein écran indisponible");
  }
});
document.onfullscreenchange = () => {
  icon("expand", document.fullscreenElement ? "minimize" : "maximize");
  project(!!document.fullscreenElement);
};
let hudTimer;
function reveal() {
  document.body.classList.remove("idle");
  clearTimeout(hudTimer);
  if ($("project").checked)
    hudTimer = setTimeout(() => document.body.classList.add("idle"), 1800);
}
function project(v) {
  $("project").checked = v;
  document.body.classList.toggle("project", v);
  page = -1;
  reveal();
}
$("project").onchange = (e) => {
  project(e.target.checked);
  closePanel();
};
on("unproject", () => project(false));
window.addEventListener("pointermove", reveal);
window.addEventListener("pointerdown", reveal);
on("ini", () => {
  let rgb = (id) =>
    $(id)
      .value.slice(1)
      .match(/../g)
      .map((c) => (parseInt(c, 16) / 255).toFixed(6))
      .join(" ");
  let data = [
    "# MIDIVisualizer configuration file.",
    "7 3",
    "sets-mode: 0",
    "colors-per-set: 1",
    "color-bg: " + rgb("bg"),
    "show-keyboard: " + +$("showKeys").checked,
    "show-particles: " + +$("spark").checked,
    "show-score: " + +$("grid").checked,
  ];
  for (let i = 0; i < 2; i++)
    for (let type of ["major", "minor", "particles", "flashes"])
      data.push("color-" + type + "-" + i + ": " + rgb(i ? "lc" : "rc"));
  download(new Blob([data.join("\n") + "\n"]), "Accord.ini");
});
window.onresize = () => {
  page = -1;
  layout();
};
for (let id of ["hide", "showKeys", "wide", "lc", "rc"])
  $(id).oninput = () => {
    $("keys").hidden = !$("showKeys").checked;
    document.body.classList.toggle("noScore", $("hide").checked);
    document.documentElement.style.setProperty("--purple", $("lc").value);
    document.documentElement.style.setProperty("--mint", $("rc").value);
    layout();
    page = -1;
  };
const roll = $("roll"),
  g = roll.getContext("2d"),
  capture = document.createElement("canvas"),
  cg = capture.getContext("2d");
let recorder,
  lit = new Map(),
  lastDraw = 0;
function render() {
  let W = roll.clientWidth,
    H = roll.clientHeight,
    D = Math.min(2, devicePixelRatio || 1),
    clock = now();
  if (!W || !H) return;
  if (roll.width !== Math.round(W * D) || roll.height !== Math.round(H * D)) {
    roll.width = Math.round(W * D);
    roll.height = Math.round(H * D);
  }
  g.setTransform(D, 0, 0, D, 0, 0);
  g.fillStyle = $("bg").value;
  g.fillRect(0, 0, W, H);
  let scale = ((H / 5.5) * $("zoom").value) / 100;
  if ($("grid").checked) {
    for (let key of Object.values(keyboard))
      if (!key.b) {
        g.fillStyle = key.n % 12 === 0 ? "#ffffff1c" : "#ffffff09";
        g.fillRect(key.l * W, 0, 1, H);
      }
    let p = direct ? -clock * 2 : pos;
    for (let z = Math.ceil(p); z < p + H / scale; z++) {
      g.fillStyle = z % beats ? "#ffffff09" : "#ffffff1a";
      g.fillRect(0, H - (z - p) * scale, W, 1);
    }
  }
  lit.clear();
  let palette = { l: $("lc").value, r: $("rc").value, hit: "#ffbc72" };
  function block(a, y, h, down) {
    let k = keyboard[a.n];
    if (!k) return;
    let color = palette[a.h],
      w = Math.max(2, k.w * W - 5),
      x = (k.l + k.w / 2) * W,
      v = Math.min(h, Math.max(4, h - 4));
    if (down) lit.set(a.n, a.h);
    let grad = g.createLinearGradient(x, y, x, y + v);
    grad.addColorStop(0, color + "bd");
    grad.addColorStop(1, color);
    g.fillStyle = grad;
    g.shadowColor = color + "66";
    g.shadowBlur = down ? 16 : 6;
    g.beginPath();
    g.roundRect(x - w / 2, y, w, v, Math.min(w / 4, 7));
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = "#ffffff65";
    g.stroke();
    if (labels && w > 18 && v >= 16 && y < H - 10) {
      g.fillStyle = "#16162b";
      g.textAlign = "center";
      g.font = "800 " + Math.min(13, w * 0.47) + "px Manrope";
      g.fillText(nameOf(a.n), x, Math.min(H - 6, y + v / 2 + 4));
    }
  }
  while (history.length && history[0].death < clock - 10) history.shift();
  if (direct) {
    for (let a of history) {
      if(a.birth>clock)continue;
      let y = H - (clock - a.birth) * 2 * scale,
        h = (Math.min(a.death || clock,clock) - a.birth) * 2 * scale;
      if (y + h > 0) block(a, y, Math.max(5, h), !a.death || a.death > clock);
    }
  } else {
    for (let a of notes) {
      if (a.t > pos + H / scale) break;
      if (accompanying() && a.track !== trackChoice) continue;
      if (a.t + a.d <= pos) continue;
      block(
        a,
        H - (a.t + a.d - pos) * scale,
        a.d * scale,
        a.t <= pos && (!practice || expected.has(a.n)),
      );
    }
  }
  for (let a of active.values())
    if (keyboard[a.n]) lit.set(a.n, direct ? a.h : "hit");
  for (let k of Object.values(keyboard)) {
    let h = lit.get(k.n),
      cls = (k.b ? "black " : "") + (h || "");
    if (k.k.className !== cls) k.k.className = cls;
    if (!h) continue;
    let x = (k.l + k.w / 2) * W,
      c = palette[h],
      r = Math.min(108, H * 0.45),
      grad = g.createRadialGradient(x, H, 1, x, H, r);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.1, c + "8c");
    grad.addColorStop(1, c + "00");
    g.save();
    g.translate(x, H);
    g.scale(1, 0.54);
    g.translate(-x, -H);
    g.fillStyle = grad;
    g.fillRect(x - r, H - r, 2 * r, r);
    g.restore();
    if ($("spark").checked) {
      g.fillStyle = c;
      for (let j = 1; j <= 58; j++) {
        let f =
          (j * 0.618 +
            (direct || playing || active.size
              ? clock * (0.48 + (j % 7) * 0.05)
              : 0)) %
          1;
        g.globalAlpha = (1 - f) * 0.94;
        g.beginPath();
        g.arc(
          x + Math.sin(j * 717 + k.n) * (4 + f * 69),
          H - f * r * (1.1 + (j % 4) * 0.4),
          0.6 + (j % 4) * 0.44,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
      g.globalAlpha = 1;
    }
  }
}
function compose() {
  let W = recorder ? capture.width : roll.width,
    H = recorder
      ? capture.height
      : Math.round(
          roll.height * (1 + $("keys").offsetHeight / roll.clientHeight),
        );
  if (!recorder) {
    capture.width = W;
    capture.height = H;
  }
  let h = $("keys").hidden
    ? H
    : Math.round(
        (H * roll.clientHeight) / (roll.clientHeight + $("keys").offsetHeight),
      );
  cg.fillStyle = "#11131e";
  cg.fillRect(0, 0, W, H);
  cg.drawImage(roll, 0, 0, W, h);
  for (let b of [0, 1])
    for (let k of Object.values(keyboard))
      if (k.b === b) {
        let c = lit.get(k.n);
        cg.fillStyle =
          c === "hit"
            ? "#ffbc72"
            : c
              ? $(c + "c").value
              : b
                ? "#131423"
                : "#faf9ff";
        cg.fillRect(k.l * W + 1, h, k.w * W - 2, (H - h) * (b ? 0.62 : 1));
      }
}
on("png", () => {
  compose();
  capture.toBlob((b) => download(b, "Accord.png"));
  closePanel();
});
on("video", () => {
  closePanel();
  try {
    warm();
    compose();
    let stream = capture.captureStream(30);
    stream.addTrack(out.stream.getAudioTracks()[0]);
    let chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      let type = chunks[0]?.type || "video/webm";
      download(
        new Blob(chunks, { type }),
        "Accord." + (type.includes("mp4") ? "mp4" : "webm"),
      );
      stream.getVideoTracks()[0].stop();
    };
    recorder.start(1000);
    $("stopVideo").hidden = false;
    $("video").disabled = true;
  } catch {
    recorder = null;
    say("Capture vidéo indisponible sur ce navigateur");
  }
});
on("stopVideo", () => {
  recorder.stop();
  recorder = null;
  $("stopVideo").hidden = true;
  $("video").disabled = false;
});
function time(s) {
  return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
}
function frame() {
  requestAnimationFrame(frame);
  if (inMenu()) return;
  if (
    !playing &&
    !direct &&
    !recorder &&
    !active.size &&
    now() - lastDraw < 0.066
  )
    return;
  lastDraw = now();
  update();
  if (!direct) {
    score();
    $("seek").value = pos;
    fill($("seek"));
    $("elapsed").textContent = time((pos * 60) / bpm);
    $("duration").textContent = time((total * beats * 60) / bpm);
    let m =
      "Mesure <b>" +
      Math.min(total, Math.floor(pos / beats) + 1) +
      "</b> / " +
      total;
    if ($("measure").innerHTML !== m) $("measure").innerHTML = m;
  } else if (recording)
    $("record").querySelector("span").textContent =
      "Arrêter · " + time(now() - recordStart);
  render();
  if (recorder) compose();
}
// Sortie MIDI. Une note ne quitte l’application qu’après sélection explicite d’une destination.
let bus = null,
  route = "split",
  trackNames = [],
  trackChoice = -1;
const queued = new Set(),
  held = new Map(),
  used = new Set();
function sendMidi(status, channel, n, value) {
  if (!bus) return;
  try {
    bus.send([status | channel, n, value]);
    if (status === 144 && value)
      trace("traceOut", noteName(n) + " · canal " + (channel + 1));
    used.add(channel);
  } catch {
    bus = null;
    cancelMidi();
    studioState("Port déconnecté. Piano interne rétabli.");
  }
}
function cancelMidi() {
  for (let token of queued) clearTimeout(token);
  queued.clear();
  let target = bus;
  if (target)
    for (let ch of used) {
      try {
        target.send([176 | ch, 64, 0]);
        target.send([176 | ch, 123, 0]);
      } catch {}
    }
  used.clear();
  held.clear();
}
function delayMidi(fn, ms) {
  if (ms <= 0) {
    fn();
    return;
  }
  let token = setTimeout(() => {
    queued.delete(token);
    fn();
  }, ms);
  queued.add(token);
}
function routeChannel(x) {
  if (route === "split") return x.h === "l" ? 1 : 0;
  if (route === "tracks")
    return (x.track ?? (!direct && trackChoice >= 0 ? trackChoice : 0)) % 16;
  return +route;
}
function midiAttack(x) {
  let ch = routeChannel(x),
    id = ch * 128 + x.n;
  let token = {};
  held.set(id, token);
  sendMidi(144, ch, x.n, clamp(Math.round((x.v ?? 0.75) * 127), 1, 127));
  return () => {
    if (held.get(id) !== token) return;
    held.delete(id);
    sendMidi(128, ch, x.n, 0);
  };
}
function sendPart(x, delay, len) {
  if (!bus) return;
  delayMidi(() => {
    let off = midiAttack(x);
    delayMidi(off, len * 960);
  }, delay * 1000);
}
function localPiano() {
  return !bus || $("monitorPiano").checked;
}
function quiet() {
  pause();
  panic();
  cancelMidi();
}
function studioState(message = "") {
  $("studio").classList.toggle("ready", !!bus);
  $("studioStatus").textContent =
    message ||
    (bus
      ? "Sortie active · " + bus.name
      : "Piano interne · Aucune sortie MIDI active");
  $("testBus").disabled = !bus;
  if (!bus) $("traceOut").textContent = "Aucune sortie";
  else if ($("traceOut").textContent === "Aucune sortie")
    $("traceOut").textContent = "Test prêt";
  $("busSelect").value = bus?.id || "";
  $("route").value = route;
  $("monitorPiano").disabled = !bus;
  $("studio").title = bus
    ? "Sortie MIDI · " + bus.name
    : "Studio · MIDI et audio";
  $("mute").title = bus ? "Son du piano interne uniquement" : "Son";
}
function refreshOutputs() {
  let entries = [...(midi?.outputs?.values() || [])].filter(
    (p) => p.state !== "disconnected",
  );
  if (bus && !entries.includes(bus)) {
    quiet();
    bus = null;
    say("Sortie MIDI perdue · retour au piano interne");
  }
  $("busSelect").replaceChildren(
    new Option("Piano interne uniquement", ""),
    ...entries.map((p) => new Option(p.name || p.id, p.id)),
  );
  $("busHelp").textContent = entries.length
    ? window.accordMac
      ? "Choisis Accord ici et dans MIDI From sur Live. Le lanceur crée cette entrée virtuelle sans bus IAC."
      : "Sélectionne le bus virtuel qui mène à Live."
    : "Aucune sortie trouvée. Active un bus MIDI virtuel puis relance la recherche.";
  studioState();
}
const feedback = (a, b) =>
  a &&
  b &&
  (a === b || a.name?.trim().toLowerCase() === b.name?.trim().toLowerCase());
async function searchBus() {
  try {
    await getAccess();
    refreshOutputs();
  } catch (err) {
    $("busHelp").textContent = err.diagnosis || midiReason(err);
  }
}
function midiChange(e) {
  refreshOutputs();
  if (!e || e.port?.type !== "output") devices();
}

on("studio", () => {
  show("studioPanel");
  audioPanel(false);
  paintAudio();
  studioState();
  if (midi) refreshOutputs();
  else if (window.accordMac) searchBus();
  else if (preflight()) $("busHelp").textContent = preflight();
});
on("scan", searchBus);
$("busSelect").onchange = async (e) => {
  const p = midi?.outputs.get(e.target.value);
  quiet();
  bus = null;
  if (p) {
    if (feedback(port, p)) connect(null);
    if (openingInput && feedback(openingInput, p)) {
      attempt++;
      openingInput = null;
    }
    try {
      await p.open();
      bus = p;
    } catch {
      studioState("Impossible d’ouvrir cette sortie.");
      return;
    }
  }
  studioState();
};
$("route").onchange = (e) => {
  quiet();
  route = e.target.value;
};
$("monitorPiano").onchange = quiet;
on("testBus", () => {
  quiet();
  sendPart({ n: 60, v: 0.65, h: "r", track: 0 }, 0, 0.55);
});
on("silence", quiet);
on("doneStudio", closePanel);
window.addEventListener("pagehide", quiet);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && bus) quiet();
});
function parts(names) {
  trackNames = names;
  trackChoice = -1;
  $("minusOne").checked = false;
  $("parts").replaceChildren(
    new Option("Ensemble complet", -1),
    ...names.map((s, i) => new Option(i + 1 + " · " + s, i)),
  );
  $("solo").hidden = !names.length;
  $("parts").value = -1;
  $("splitMap").textContent = names.length
    ? names.map((s, i) => s + " → " + ((i % 16) + 1)).join("  ·  ")
    : "Pour ces morceaux et le jeu direct, utilise la répartition par main ou un canal unique.";
}
$("minusOne").onchange = () => {
  quiet();
  $("hand").value = "both";
  selectNotes();
};
$("parts").onchange = (e) => {
  quiet();
  $("minusOne").checked = false;
  trackChoice = +e.target.value;
  $("hand").value = "both";
  selectNotes();
};
const reflets = [
  {
    name: "Thème",
    notes: [
      { t: 0, n: 69, d: 1, v: 0.85 },
      { t: 1, n: 72, d: 1, v: 0.72 },
      { t: 2, n: 74, d: 1, v: 0.72 },
      { t: 3, n: 76, d: 1, v: 0.72 },
      { t: 4, n: 77, d: 1, v: 0.85 },
      { t: 5, n: 74, d: 1, v: 0.72 },
      { t: 6, n: 72, d: 2, v: 0.72 },
      { t: 8, n: 69, d: 1, v: 0.85 },
      { t: 9, n: 67, d: 1, v: 0.72 },
      { t: 10, n: 65, d: 1, v: 0.72 },
      { t: 11, n: 69, d: 1, v: 0.72 },
      { t: 12, n: 67, d: 1, v: 0.85 },
      { t: 13, n: 64, d: 3, v: 0.72 },
      { t: 16, n: 69, d: 1, v: 0.85 },
      { t: 17, n: 72, d: 1, v: 0.72 },
      { t: 18, n: 74, d: 1, v: 0.72 },
      { t: 19, n: 76, d: 1, v: 0.72 },
      { t: 20, n: 77, d: 1, v: 0.85 },
      { t: 21, n: 79, d: 1, v: 0.72 },
      { t: 22, n: 77, d: 1, v: 0.72 },
      { t: 23, n: 74, d: 1, v: 0.72 },
      { t: 24, n: 76, d: 1, v: 0.85 },
      { t: 25, n: 73, d: 1, v: 0.72 },
      { t: 26, n: 69, d: 2, v: 0.72 },
      { t: 28, n: 74, d: 4, v: 0.85 },
    ],
  },
  {
    name: "Basse",
    notes: [
      { t: 0, n: 38, d: 4, v: 0.7 },
      { t: 4, n: 34, d: 4, v: 0.7 },
      { t: 8, n: 29, d: 4, v: 0.7 },
      { t: 12, n: 36, d: 4, v: 0.7 },
      { t: 16, n: 38, d: 4, v: 0.7 },
      { t: 20, n: 34, d: 4, v: 0.7 },
      { t: 24, n: 33, d: 4, v: 0.7 },
      { t: 28, n: 38, d: 4, v: 0.7 },
    ],
  },
  {
    name: "Pulsation",
    notes: [
      { t: 0, n: 50, d: 0.5, v: 0.62 },
      { t: 0.5, n: 57, d: 0.5, v: 0.42 },
      { t: 1, n: 50, d: 0.5, v: 0.62 },
      { t: 1.5, n: 57, d: 0.5, v: 0.42 },
      { t: 2, n: 50, d: 0.5, v: 0.62 },
      { t: 2.5, n: 57, d: 0.5, v: 0.42 },
      { t: 3, n: 50, d: 0.5, v: 0.62 },
      { t: 3.5, n: 57, d: 0.5, v: 0.42 },
      { t: 4, n: 46, d: 0.5, v: 0.62 },
      { t: 4.5, n: 53, d: 0.5, v: 0.42 },
      { t: 5, n: 46, d: 0.5, v: 0.62 },
      { t: 5.5, n: 53, d: 0.5, v: 0.42 },
      { t: 6, n: 46, d: 0.5, v: 0.62 },
      { t: 6.5, n: 53, d: 0.5, v: 0.42 },
      { t: 7, n: 46, d: 0.5, v: 0.62 },
      { t: 7.5, n: 53, d: 0.5, v: 0.42 },
      { t: 8, n: 41, d: 0.5, v: 0.62 },
      { t: 8.5, n: 48, d: 0.5, v: 0.42 },
      { t: 9, n: 41, d: 0.5, v: 0.62 },
      { t: 9.5, n: 48, d: 0.5, v: 0.42 },
      { t: 10, n: 41, d: 0.5, v: 0.62 },
      { t: 10.5, n: 48, d: 0.5, v: 0.42 },
      { t: 11, n: 41, d: 0.5, v: 0.62 },
      { t: 11.5, n: 48, d: 0.5, v: 0.42 },
      { t: 12, n: 48, d: 0.5, v: 0.62 },
      { t: 12.5, n: 55, d: 0.5, v: 0.42 },
      { t: 13, n: 48, d: 0.5, v: 0.62 },
      { t: 13.5, n: 55, d: 0.5, v: 0.42 },
      { t: 14, n: 48, d: 0.5, v: 0.62 },
      { t: 14.5, n: 55, d: 0.5, v: 0.42 },
      { t: 15, n: 48, d: 0.5, v: 0.62 },
      { t: 15.5, n: 55, d: 0.5, v: 0.42 },
      { t: 16, n: 50, d: 0.5, v: 0.62 },
      { t: 16.5, n: 57, d: 0.5, v: 0.42 },
      { t: 17, n: 50, d: 0.5, v: 0.62 },
      { t: 17.5, n: 57, d: 0.5, v: 0.42 },
      { t: 18, n: 50, d: 0.5, v: 0.62 },
      { t: 18.5, n: 57, d: 0.5, v: 0.42 },
      { t: 19, n: 50, d: 0.5, v: 0.62 },
      { t: 19.5, n: 57, d: 0.5, v: 0.42 },
      { t: 20, n: 46, d: 0.5, v: 0.62 },
      { t: 20.5, n: 53, d: 0.5, v: 0.42 },
      { t: 21, n: 46, d: 0.5, v: 0.62 },
      { t: 21.5, n: 53, d: 0.5, v: 0.42 },
      { t: 22, n: 46, d: 0.5, v: 0.62 },
      { t: 22.5, n: 53, d: 0.5, v: 0.42 },
      { t: 23, n: 46, d: 0.5, v: 0.62 },
      { t: 23.5, n: 53, d: 0.5, v: 0.42 },
      { t: 24, n: 45, d: 0.5, v: 0.62 },
      { t: 24.5, n: 52, d: 0.5, v: 0.42 },
      { t: 25, n: 45, d: 0.5, v: 0.62 },
      { t: 25.5, n: 52, d: 0.5, v: 0.42 },
      { t: 26, n: 45, d: 0.5, v: 0.62 },
      { t: 26.5, n: 52, d: 0.5, v: 0.42 },
      { t: 27, n: 45, d: 0.5, v: 0.62 },
      { t: 27.5, n: 52, d: 0.5, v: 0.42 },
      { t: 28, n: 50, d: 0.5, v: 0.62 },
      { t: 28.5, n: 57, d: 0.5, v: 0.42 },
      { t: 29, n: 50, d: 0.5, v: 0.62 },
      { t: 29.5, n: 57, d: 0.5, v: 0.42 },
      { t: 30, n: 50, d: 0.5, v: 0.62 },
      { t: 30.5, n: 57, d: 0.5, v: 0.42 },
      { t: 31, n: 50, d: 0.5, v: 0.62 },
      { t: 31.5, n: 57, d: 0.5, v: 0.42 },
    ],
  },
  {
    name: "Nappe",
    notes: [
      { t: 0, n: 57, d: 4, v: 0.47 },
      { t: 0, n: 62, d: 4, v: 0.47 },
      { t: 0, n: 65, d: 4, v: 0.47 },
      { t: 4, n: 53, d: 4, v: 0.47 },
      { t: 4, n: 58, d: 4, v: 0.47 },
      { t: 4, n: 62, d: 4, v: 0.47 },
      { t: 8, n: 48, d: 4, v: 0.47 },
      { t: 8, n: 57, d: 4, v: 0.47 },
      { t: 8, n: 60, d: 4, v: 0.47 },
      { t: 12, n: 55, d: 4, v: 0.47 },
      { t: 12, n: 60, d: 4, v: 0.47 },
      { t: 12, n: 64, d: 4, v: 0.47 },
      { t: 16, n: 57, d: 4, v: 0.47 },
      { t: 16, n: 62, d: 4, v: 0.47 },
      { t: 16, n: 65, d: 4, v: 0.47 },
      { t: 20, n: 53, d: 4, v: 0.47 },
      { t: 20, n: 58, d: 4, v: 0.47 },
      { t: 20, n: 62, d: 4, v: 0.47 },
      { t: 24, n: 52, d: 4, v: 0.47 },
      { t: 24, n: 57, d: 4, v: 0.47 },
      { t: 24, n: 61, d: 4, v: 0.47 },
      { t: 28, n: 57, d: 4, v: 0.47 },
      { t: 28, n: 62, d: 4, v: 0.47 },
      { t: 28, n: 65, d: 4, v: 0.47 },
    ],
  },
];
on("reflets", () => {
  let list = reflets.flatMap((part, i) =>
    part.notes.map((n) => ({
      ...n,
      h: i === 1 || i === 2 ? "l" : "r",
      track: i,
    })),
  );
  load(
    "Reflets",
    "Atelier orchestration",
    list,
    4,
    90,
    reflets.map((v) => v.name),
  );
  route = "tracks";
  studioState();
});

// Bus audio indépendant. Le retour d’écoute est distinct de la prise.
let latestCC = [],
  inputStream,
  sourceNode,
  soundGraph,
  wav,
  paired = false,
  recordTimer,
  meterFrame,
  selectedTake;
const takes = [];
function audioPanel(active) {
  $("midiPanel").hidden = active;
  $("soundPanel").hidden = !active;
  press("midiTab", !active);
  press("soundTab", active);
  if (active) {
    listAudio();
    meter();
  } else $("reviewSound").pause();
}
on("resave", () =>
  saveMidi(saved, savedRate, 4, "Accord - Jeu libre", 0, latestCC),
);
on("midiTab", () => audioPanel(false));
on("soundTab", () => audioPanel(true));
on("doneSound", closePanel);
$("dialog").addEventListener("close", () => {
  $("reviewSound").pause();
  cancelAnimationFrame(meterFrame);
});
function setupSound() {
  audio();
  if (soundGraph) return;
  let gain = ctx.createGain(),
    low = ctx.createBiquadFilter(),
    high = ctx.createBiquadFilter(),
    fx = ctx.createGain(),
    room = ctx.createConvolver(),
    wet = ctx.createGain(),
    listen = ctx.createGain(),
    sum = ctx.createGain(),
    pianoTap = ctx.createGain(),
    split = ctx.createChannelSplitter(2);
  low.type = "lowshelf";
  low.frequency.value = 180;
  high.type = "highshelf";
  high.frequency.value = 3800;
  fx.channelCountMode = "explicit";
  fx.channelCount = 2;
  sum.channelCountMode = "explicit";
  sum.channelCount = 2;
  listen.gain.value = 0;
  let impulse = ctx.createBuffer(
    2,
    Math.floor(ctx.sampleRate * 1.8),
    ctx.sampleRate,
  );
  for (let i = 0; i < 2; i++) {
    let data = impulse.getChannelData(i);
    for (let j = 0; j < data.length; j++)
      data[j] = (Math.random() * 2 - 1) * (1 - j / data.length) ** 3;
  }
  room.buffer = impulse;
  gain.connect(low);
  low.connect(high);
  high.connect(fx);
  high.connect(room);
  room.connect(wet);
  wet.connect(fx);
  fx.connect(listen);
  listen.connect(ctx.destination);
  fx.connect(sum);
  master.connect(pianoTap);
  pianoTap.connect(sum);
  fx.connect(out);
  sum.connect(split);
  const meters = [0, 1].map((i) => {
    let m = ctx.createAnalyser();
    m.fftSize = 2048;
    split.connect(m, i);
    return m;
  });
  soundGraph = {
    gain,
    low,
    high,
    wet,
    listen,
    sum,
    pianoTap,
    meters,
    buffer: new Float32Array(2048),
  };
  adjustAudio();
}
function adjustAudio() {
  const s = soundGraph;
  for (let id of ["gainIn", "low", "high", "room"]) {
    let e = $(id);
    fill(e);
    e.nextElementSibling.textContent = e.value + (id === "room" ? " %" : " dB");
  }
  if (!s) return;
  for (let [n, v] of [
    [s.gain, 10 ** (+$("gainIn").value / 20)],
    [s.low, +$("low").value],
    [s.high, +$("high").value],
    [s.wet, +$("room").value / 100],
    [s.listen, $("monitor").checked && inputStream ? 1 : 0],
    [s.pianoTap, $("mixPiano").checked ? 1 : 0],
  ])
    n.gain.setTargetAtTime(v, ctx.currentTime, 0.015);
}
for (let id of ["gainIn", "low", "high", "room", "monitor", "mixPiano"])
  $(id).oninput = adjustAudio;
on("neutral", () => {
  for (let id of ["gainIn", "low", "high", "room"]) $(id).value = 0;
  adjustAudio();
});
adjustAudio();
function meter() {
  cancelAnimationFrame(meterFrame);
  if (!$("dialog").open || $("soundPanel").hidden || $("studioPanel").hidden)
    return;
  let peaks = [0, 0];
  if (soundGraph) {
    const { meters, buffer } = soundGraph;
    peaks = meters.map((m) => {
      m.getFloatTimeDomainData(buffer);
      let a = 0;
      for (let x of buffer) a = Math.max(a, Math.abs(x));
      return a;
    });
  }
  peaks.forEach(
    (v, i) =>
      ($("levels").children[i].style.clipPath =
        "inset(0 " +
        (100 - clamp(100 + Math.log10(v) * 33.33, 0, 100)) +
        "% 0 0)"),
  );
  let peak = Math.max(...peaks);
  $("db").textContent =
    peak > 0.001 ? Math.round(20 * Math.log10(peak)) + " dBFS" : "– ∞";
  $("db").style.color = peak >= 1 ? "#ff8395" : "";
  meterFrame = requestAnimationFrame(meter);
}
async function listAudio() {
  try {
    let devices = (await navigator.mediaDevices.enumerateDevices()).filter(
      (x) => x.kind === "audioinput" && x.deviceId && x.deviceId !== "default",
    );
    let id =
      inputStream?.getAudioTracks()[0]?.getSettings().deviceId ||
      $("micList").value;
    $("micList").replaceChildren(
      new Option("Micro ou interface par défaut", ""),
      ...devices.map(
        (d, i) => new Option(d.label || "Entrée " + (i + 1), d.deviceId),
      ),
    );
    if (devices.some((d) => d.deviceId === id)) $("micList").value = id;
  } catch {}
}
function paintAudio() {
  $("captureLine").hidden = !inputStream && !wav;
  $("closeAudio").hidden = !inputStream;
  $("stopWav").hidden = !wav;
  $("audioName").textContent = inputStream
    ? "Entrée active · " + (inputStream.getAudioTracks()[0].label || "Audio")
    : "Piano interne";
  $("arm").textContent = inputStream
    ? "Désactiver l’entrée"
    : "Activer l’entrée";
  $("monitor").disabled = !inputStream;
  $("runAudio").classList.toggle("taking", !!wav);
  $("pair").disabled = !!wav || recording;
  $("micList").disabled = !!wav;
  $("runAudio").textContent = wav ? "Arrêter la prise" : "Enregistrer en WAV";
  if (wav)
    $("stopWav").textContent = "■ WAV · " + time(wav.frames / ctx.sampleRate);
}
function releaseInput() {
  if (wav && inputStream) stopWav();
  if (sourceNode) sourceNode.disconnect();
  if (inputStream) inputStream.getTracks().forEach((t) => t.stop());
  sourceNode = inputStream = null;
  $("monitor").checked = false;
  adjustAudio();
  paintAudio();
  $("micMsg").textContent = "Entrée désactivée. Le retour d’écoute est coupé.";
}
async function enableInput() {
  const id = $("micList").value;
  releaseInput();
  if (!navigator.mediaDevices?.getUserMedia) {
    $("micMsg").textContent =
      "Accès audio indisponible. Ouvre Accord en HTTPS ou sur localhost.";
    return;
  }
  $("arm").disabled = true;
  $("micList").disabled = true;
  $("micMsg").textContent =
    "Autorise l’accès au microphone pour choisir ta source audio.";
  try {
    setupSound();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(id ? { deviceId: { exact: id } } : {}),
        channelCount: { ideal: 2 },
        echoCancellation: false,
        autoGainControl: false,
        noiseSuppression: false,
      },
      video: false,
    });
    if (inMenu()) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    inputStream = stream;
    sourceNode = ctx.createMediaStreamSource(stream);
    sourceNode.connect(soundGraph.gain);
    stream.getAudioTracks()[0].onended = () => {
      if (inputStream === stream) releaseInput();
    };
    $("micMsg").textContent =
      "Entrée active. Mets un casque avant d’activer l’écoute. Ne renvoie pas la sortie vers la même entrée.";
    await listAudio();
  } catch (err) {
    releaseInput();
    $("micMsg").textContent =
      err.name === "NotAllowedError"
        ? "Accès audio refusé. Autorise le micro dans le navigateur et dans les réglages de confidentialité de ton ordinateur."
        : "Source audio indisponible · " + err.name;
  } finally {
    $("arm").disabled = false;
    paintAudio();
    meter();
  }
}
on("arm", () => (inputStream ? releaseInput() : enableInput()));
$("micList").onchange = () => {
  if (inputStream) enableInput();
};
on("closeAudio", releaseInput);
function wavFile(take) {
  let head = new ArrayBuffer(44),
    v = new DataView(head),
    size = take.frames * 4;
  const tag = (i, s) =>
    [...s].forEach((c, j) => v.setUint8(i + j, c.charCodeAt(0)));
  tag(0, "RIFF");
  v.setUint32(4, size + 36, true);
  tag(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, ctx.sampleRate, true);
  v.setUint32(28, ctx.sampleRate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  tag(36, "data");
  v.setUint32(40, size, true);
  return new Blob([head, ...take.blocks], { type: "audio/wav" });
}
function chooseTake(i) {
  selectedTake = i;
  $("reviewSound").src = takes[i].url;
  for (const [j, button] of all("#ab button").entries())
    button.classList.toggle("takeActive", i === j);
}
function review(blob) {
  if (takes.length === 2) URL.revokeObjectURL(takes.shift().url);
  takes.push({
    url: URL.createObjectURL(blob),
    name: "Accord-" + Date.now() + ".wav",
  });
  $("auditions").hidden = false;
  $("ab").replaceChildren();
  takes.forEach((t, i) => {
    let b = document.createElement("button"),
      a = document.createElement("a");
    b.className = "outline";
    b.textContent = i ? "Prise B" : "Prise A";
    b.onclick = () => {
      const player = $("reviewSound"),
        time = player.currentTime;
      if (selectedTake !== i) {
        chooseTake(i);
        player.currentTime = time;
      }
      player.play().catch(() => {});
    };
    a.href = t.url;
    a.textContent = "WAV ↓";
    a.download = t.name;
    $("ab").append(b, a);
  });
  chooseTake(takes.length - 1);
}
function startWav() {
  if (wav) return false;
  if (
    !inputStream &&
    (!$("mixPiano").checked || !localPiano() || muted || !+$("vol").value)
  ) {
    $("micMsg").textContent =
      "Aucun son actif. Active une entrée audio ou le piano interne et vérifie le volume.";
    say("Active une source audio dans Studio.");
    return false;
  }
  setupSound();
  $("reviewSound").pause();
  let tap = ctx.createScriptProcessor(2048, 2, 2);
  let take = { tap, frames: 0, blocks: [] };
  tap.onaudioprocess = (e) => {
    if (wav !== take) return;
    const l = e.inputBuffer.getChannelData(0),
      r = e.inputBuffer.getChannelData(1);
    const block = new Int16Array(l.length * 2);
    for (let i = 0; i < l.length; i++) {
      block[2 * i] = Math.round(32767 * clamp(l[i], -1, 1));
      block[2 * i + 1] = Math.round(32767 * clamp(r[i], -1, 1));
    }
    take.blocks.push(block);
    take.frames += l.length;
    if (take.frames >= ctx.sampleRate * 600) stopWav();
  };
  wav = take;
  soundGraph.sum.connect(tap);
  tap.connect(ctx.destination);
  recordTimer = setInterval(paintAudio, 300);
  paintAudio();
  return true;
}
function stopWav() {
  if (!wav) return;
  if (paired && recording) {
    finish();
    return;
  }
  const take = wav;
  wav = null;
  paired = false;
  clearInterval(recordTimer);
  soundGraph.sum.disconnect(take.tap);
  take.tap.disconnect();
  take.tap.onaudioprocess = null;
  if (take.frames) {
    const blob = wavFile(take);
    review(blob);
    if (!$("dialog").open) download(blob, takes.at(-1).name);
    $("micMsg").textContent = "Prise prête. Utilise WAV ↓ pour la conserver.";
  } else say("Prise trop courte.");
  paintAudio();
}
on("runAudio", () => {
  if (wav) stopWav();
  else if (startWav()) closePanel();
});
on("stopWav", stopWav);
window.addEventListener("pagehide", () => {
  if (inputStream) inputStream.getTracks().forEach((t) => t.stop());
});

const welcome = $("welcome");
const inMenu = () => document.body.classList.contains("home");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let introTimer,
  arriveTimer,
  pendingImport = false;
function finishIntro(skip = false) {
  clearTimeout(introTimer);
  clearTimeout(arriveTimer);
  welcome.classList.remove("intro");
  if (!skip && !reduced.matches) {
    welcome.classList.add("arriving");
    arriveTimer = setTimeout(() => welcome.classList.remove("arriving"), 1100);
  }
  if (document.activeElement === $("skipIntro"))
    $("startLive").focus({ preventScroll: true });
}
function startAnimation() {
  clearTimeout(introTimer);
  clearTimeout(arriveTimer);
  welcome.classList.remove("arriving", "intro");
  if (reduced.matches) return;
  const b = $("signature").getBoundingClientRect();
  welcome.style.setProperty(
    "--center",
    innerHeight / 2 - b.top - b.height / 2 + "px",
  );
  welcome.classList.add("intro");
  introTimer = setTimeout(() => finishIntro(), 1460);
}
function chooseMode(live) {
  if(window.desktopMidi && !port){wantsKeyboard=true; getAccess().then(devices).catch(()=>say("Vérifie ton entrée dans Clavier MIDI."))}
  finishIntro(true);
  quiet();
  document.body.classList.remove("home");
  switchView(live);
  if (!live) setMode(false);
  layout();
  page = -1;
  scrollTo(0, 0);
  $(live ? "live" : "song").focus({ preventScroll: true });
  try {
    warm();
  } catch {
    say("Le son interne est indisponible dans ce navigateur.");
  }
}
function returnHome() {
  hideLooper();
  if (recording) finish();
  stopWav();
  releaseInput();
  if (recorder) $("stopVideo").click();
  quiet();
  project(false);
  document.body.classList.add("home");
  welcome.classList.remove("intro", "arriving");
  scrollTo(0, 0);
  $("startLive").focus({ preventScroll: true });
}
on("startLive", () => chooseMode(true));
on("startStudy", () => chooseMode(false));
on("homeBrand", returnHome);
on("homeMidi", request);
on("homeInfo", () => show("help"));
on("playIntro", startAnimation);
on("skipIntro", () => finishIntro(true));
on("openHome", () => {
  pendingImport = true;
  $("file").click();
});
$("file").oncancel = () => (pendingImport = false);
window.addEventListener("keydown", (e) => {
  if (
    inMenu() &&
    welcome.classList.contains("intro") &&
    ["Enter", "Escape", " "].includes(e.key)
  ) {
    e.preventDefault();
    finishIntro(true);
    $("startLive").focus({ preventScroll: true });
  }
});
function decorate() {
  let seed = 412;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function dots(box, count, color) {
    let s = "";
    for (let i = 0; i < count; i++) {
      let x = rand() * 100,
        y = rand() * 100,
        d = rand() ** 3 * 2 + 0.65;
      s +=
        '<b style="left:' +
        x +
        "%;top:" +
        y +
        "%;--d:" +
        d +
        "px;color:" +
        (color || (x < 50 ? "#7cebdc" : "#d6b7ff")) +
        ";opacity:" +
        (rand() * 0.63 + 0.09) +
        '"></b>';
    }
    box.insertAdjacentHTML("beforeend", s);
  }
  dots($("specks"), 132);
  let s = "";
  for (let i = 0; i < 48; i++) {
    let t = i / 47,
      u = 1 - t;
    s +=
      '<path stroke-width="' +
      (0.62 + t * 0.55) +
      '" opacity="' +
      (0.09 + 0.26 * t * t) +
      '" d="M-50 ' +
      (600 - 340 * t) +
      "C250 " +
      (80 + 630 * t) +
      " 425 " +
      (910 - 390 * t) +
      " 800 " +
      (415 + 50 * t) +
      " S1370 " +
      (780 - 870 * t) +
      " 1650 " +
      (262 + 374 * t) +
      '"/>';
  }
  $("strands").innerHTML = s;
  all(".door").forEach((el, j) => {
    let s = "";
    for (let i = 0; i < (j ? 5 : 21); i++) {
      let a = i * (j ? 16 : 6);
      s +=
        '<path d="M-5 ' +
        (82 + a) +
        " C 107 " +
        (178 + a) +
        " 137 " +
        (80 + a) +
        " 250 " +
        (92 + a) +
        " S 388 " +
        (179 + a) +
        " 505 " +
        (56 + (j ? a : 125 - a)) +
        '" fill="none" stroke="currentColor" stroke-width="' +
        (j ? 1.5 : 0.85) +
        '" opacity="' +
        (j ? 0.44 : 0.15) +
        '"/>';
    }
    el.querySelector(".trails").innerHTML = s;
    dots(el.querySelector(".artBox"), 50, "var(--a)");
    el.onpointermove = (e) => {
      let b = el.getBoundingClientRect();
      el.style.setProperty("--x", e.clientX - b.left + "px");
      el.style.setProperty("--y", e.clientY - b.top + "px");
    };
  });
}
decorate();
midiBadge();
welcome.classList.remove("boot");
startAnimation();

/* LAB */
demo(true);
frame();
