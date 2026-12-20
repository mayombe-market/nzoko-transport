// ============================================================
// Mode démonstration — utilisé UNIQUEMENT quand le site n'est relié
// à aucune base Supabase (variables d'environnement absentes).
// Dès que la base est configurée, ce fichier n'est plus utilisé :
// toutes les routes repassent sur les vraies données.
//
// Aucune donnée n'est enregistrée : les départs et l'occupation des
// bus sont calculés, et le billet de démonstration est décrit dans
// sa propre clé d'accès.
// ============================================================

import { CITY_NAMES, TERMINAL_NAMES } from "./cities";
import { seatIsPremium } from "./seat-layout";

export const DEMO_CITIES = Object.entries({
  brazzaville: "Brazzaville", kinkala: "Pool", mindouli: "Pool", madingou: "Bouenza", nkayi: "Bouenza",
  loudima: "Bouenza", dolisie: "Niari", pointenoire: "Pointe-Noire", gamboma: "Plateaux", oyo: "Cuvette",
  owando: "Cuvette", makoua: "Cuvette", ouesso: "Sangha", djambala: "Plateaux", sibiti: "Lékoumou",
}).map(([id, region]) => ({ id, name: CITY_NAMES[id] ?? id, region }))
  .sort((a, b) => a.name.localeCompare(b.name, "fr"));

export const DEMO_TERMINALS = [
  { id: "chateau-deau", city_id: "brazzaville" },
  { id: "mafouta", city_id: "brazzaville" },
  { id: "mpila", city_id: "brazzaville" },
  { id: "centre-ville", city_id: "pointenoire" },
  { id: "ngoyo", city_id: "pointenoire" },
  { id: "nkouikou", city_id: "pointenoire" },
].map((t) => ({ ...t, name: TERMINAL_NAMES[t.id] ?? t.id }));

type Stop = [city: string, offsetMin: number, km: number, price: number];
const CORRIDORS: { id: string; label: string; stops: Stop[] }[] = [
  { id: "rn1", label: "RN1 — Brazzaville ↔ Pointe-Noire", stops: [
    ["brazzaville", 0, 0, 0], ["kinkala", 75, 75, 2000], ["mindouli", 145, 140, 3500], ["madingou", 225, 240, 6000],
    ["nkayi", 270, 285, 7000], ["loudima", 310, 330, 8000], ["dolisie", 370, 390, 9500], ["pointenoire", 480, 540, 13000]] },
  { id: "rn2", label: "RN2 — Brazzaville ↔ Ouesso", stops: [
    ["brazzaville", 0, 0, 0], ["gamboma", 210, 300, 6000], ["oyo", 300, 400, 8000], ["owando", 480, 600, 12000],
    ["makoua", 560, 680, 14000], ["ouesso", 720, 840, 20000]] },
  { id: "plateaux", label: "Axe des Plateaux — Brazzaville ↔ Djambala", stops: [
    ["brazzaville", 0, 0, 0], ["gamboma", 210, 300, 6000], ["djambala", 330, 410, 8500]] },
  { id: "niari", label: "Axe Niari — Pointe-Noire ↔ Sibiti", stops: [
    ["pointenoire", 0, 0, 0], ["dolisie", 150, 150, 4000], ["sibiti", 270, 270, 7000]] },
];

const BUSES = [
  { name: "Grand Car 01", type: "coach", seats_per_row: 4, rows: 12, back_row_seats: 5, amenities: ["clim", "wifi", "usb", "toilettes"] },
  { name: "Grand Car 02", type: "coach", seats_per_row: 4, rows: 12, back_row_seats: 5, amenities: ["clim", "usb", "toilettes", "collation"] },
  { name: "Minibus 01", type: "minibus", seats_per_row: 3, rows: 5, back_row_seats: 4, amenities: ["clim"] },
  { name: "Minibus 02", type: "minibus", seats_per_row: 3, rows: 5, back_row_seats: 4, amenities: ["clim", "usb"] },
];

// [corridor, bus, horaires]
const SERVICES: [number, number, string[]][] = [
  [0, 0, ["06:00", "09:30", "14:00", "21:00"]],
  [0, 1, ["07:00", "12:00", "20:00"]],
  [0, 2, ["05:30", "08:00", "11:00", "16:00"]],
  [1, 0, ["06:00", "19:30"]],
  [1, 2, ["07:30"]],
  [2, 3, ["07:00", "13:30"]],
  [3, 3, ["08:00", "15:00"]],
];

export const PREMIUM_SUPPLEMENT = 1000;

// Identifiant de départ au format attendu par les routes (UUID) :
// de0de0de-<axe><service><horaire><sens>-<aaaa>-<mmjj>-000000000000
export function demoTripId(c: number, s: number, t: number, retour: boolean, date: string) {
  const [y, m, d] = date.split("-");
  return `de0de0de-${c}${s}${t}${retour ? 1 : 0}-${y}-${m}${d}-000000000000`;
}

function parseTripId(id: string) {
  const m = /^de0de0de-(\d)(\d)(\d)([01])-(\d{4})-(\d{2})(\d{2})-0{12}$/.exec(id);
  if (!m) return null;
  return { c: +m[1], s: +m[2], t: +m[3], retour: m[4] === "1", date: `${m[5]}-${m[6]}-${m[7]}` };
}

export function isDemoTripId(id: string) {
  return parseTripId(id) !== null;
}

function addMinutes(date: string, time: string, minutes: number) {
  const d = new Date(`${date}T${time}:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) };
}

/** Heure actuelle au Congo (UTC+1), « aaaa-mm-jjThh:mm » */
function nowCongo() {
  return new Date(Date.now() + 3600_000).toISOString().slice(0, 16);
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function allSeats(bus: (typeof BUSES)[number]) {
  const out: string[] = [];
  for (let r = 1; r <= bus.rows; r++) {
    const n = r === bus.rows ? bus.back_row_seats : bus.seats_per_row;
    for (let c = 0; c < n; c++) out.push(String.fromCharCode(65 + c) + r);
  }
  return out;
}

/** Sièges déjà vendus (calculés, toujours les mêmes pour un départ donné) */
function takenSeats(tripId: string, bus: (typeof BUSES)[number]) {
  let x = hash(tripId);
  const rnd = () => ((x = (Math.imul(x, 1103515245) + 12345) >>> 0) / 4294967296);
  const rate = 0.25 + rnd() * 0.35;
  return allSeats(bus).filter(() => rnd() < rate);
}

interface Segment {
  tripId: string; corridor: (typeof CORRIDORS)[number]; bus: (typeof BUSES)[number]; retour: boolean;
  depart: { date: string; time: string }; arrive: { date: string; time: string };
  km: number; durationMin: number; price: number;
}

function segment(c: number, s: number, t: number, retour: boolean, date: string, from: string, to: string): Segment | null {
  const corridor = CORRIDORS[c];
  const service = SERVICES[s];
  if (!corridor || !service || service[0] !== c || !service[2][t]) return null;
  const a = corridor.stops.find((x) => x[0] === from);
  const b = corridor.stops.find((x) => x[0] === to);
  if (!a || !b || a === b) return null;
  const isRetour = corridor.stops.indexOf(a) > corridor.stops.indexOf(b);
  if (isRetour !== retour) return null;
  const max = corridor.stops[corridor.stops.length - 1][1];
  const off = (st: Stop) => (retour ? max - st[1] : st[1]);
  const time = service[2][t];
  return {
    tripId: demoTripId(c, s, t, retour, date), corridor, bus: BUSES[service[1]], retour,
    depart: addMinutes(date, time, off(a)), arrive: addMinutes(date, time, off(b)),
    km: Math.abs(b[2] - a[2]), durationMin: Math.abs(b[1] - a[1]), price: Math.abs(b[3] - a[3]),
  };
}

export function demoDepartures(from: string, to: string, date: string) {
  const now = nowCongo();
  const list: Segment[] = [];
  CORRIDORS.forEach((corridor, c) => {
    const ia = corridor.stops.findIndex((x) => x[0] === from);
    const ib = corridor.stops.findIndex((x) => x[0] === to);
    if (ia < 0 || ib < 0 || ia === ib) return;
    SERVICES.forEach((service, s) => {
      if (service[0] !== c) return;
      service[2].forEach((_, t) => {
        const seg = segment(c, s, t, ia > ib, date, from, to);
        if (seg && `${seg.depart.date}T${seg.depart.time}` > now) list.push(seg);
      });
    });
  });
  list.sort((x, y) => (x.depart.time < y.depart.time ? -1 : 1));
  return list.map((seg) => {
    const total = allSeats(seg.bus).length;
    return {
      tripId: seg.tripId,
      corridorLabel: seg.corridor.label,
      direction: seg.retour ? "retour" : "aller",
      departTime: seg.depart.time, departDate: seg.depart.date,
      arriveTime: seg.arrive.time, arriveDate: seg.arrive.date,
      durationMin: seg.durationMin, km: seg.km, price: seg.price,
      premiumSupplement: PREMIUM_SUPPLEMENT,
      busName: seg.bus.name, busType: seg.bus.type, amenities: seg.bus.amenities,
      seatsTotal: total, seatsLeft: total - takenSeats(seg.tripId, seg.bus).length,
      status: "scheduled", delayMinutes: 0, statusReason: null,
    };
  });
}

export function demoTrip(tripId: string, from: string, to: string) {
  const p = parseTripId(tripId);
  if (!p) return null;
  const seg = segment(p.c, p.s, p.t, p.retour, p.date, from, to);
  if (!seg) return null;
  const taken = takenSeats(tripId, seg.bus);
  return {
    tripId, status: "scheduled", corridorLabel: seg.corridor.label, from, to,
    fromName: CITY_NAMES[from] ?? from, toName: CITY_NAMES[to] ?? to,
    departDate: seg.depart.date, departTime: seg.depart.time, arriveDate: seg.arrive.date, arriveTime: seg.arrive.time,
    price: seg.price, premiumSupplement: PREMIUM_SUPPLEMENT,
    bus: { name: seg.bus.name, type: seg.bus.type, seats_per_row: seg.bus.seats_per_row, rows: seg.bus.rows, back_row_seats: seg.bus.back_row_seats },
    taken, booked: taken, held: [] as string[],
  };
}

/** Sièges déjà vendus d'un départ de démonstration (null si l'identifiant n'en est pas un) */
export function demoTakenSeats(tripId: string): string[] | null {
  const p = parseTripId(tripId);
  const service = p && SERVICES[p.s];
  if (!p || !service || service[0] !== p.c || !service[2][p.t]) return null;
  return takenSeats(tripId, BUSES[service[1]]);
}

export function demoPaymentInfo(fromTerminal: string | null, from: string) {
  const terminal = DEMO_TERMINALS.find((t) => t.id === fromTerminal) ?? DEMO_TERMINALS.find((t) => t.city_id === from);
  return {
    status: "ok",
    agency_name: terminal?.name ?? "Agence principale",
    agency_city: CITY_NAMES[terminal?.city_id ?? from] ?? from,
    accounts: [
      { provider: "mtn", number: "06 000 00 00", holder_name: "Nzoko Transport — démonstration", is_demo: true },
      { provider: "airtel", number: "05 000 00 00", holder_name: "Nzoko Transport — démonstration", is_demo: true },
    ],
    demo_site: true,
  };
}

// ---------- Billet de démonstration (décrit dans sa clé d'accès) ----------

interface DemoTicket {
  r: string; f: string; t: string; ft: string | null; tt: string | null; d: string; h: string; b: string; p: number;
  x: { n: string; s: string }[];
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const unb64 = (s: string) => Buffer.from(s, "base64url").toString("utf8");

export function demoCreateBooking(input: {
  tripId: string; from: string; to: string; fromTerminal: string | null; toTerminal: string | null;
  passengers: { full_name: string; seat: string }[];
}) {
  const trip = demoTrip(input.tripId, input.from, input.to);
  if (!trip) return { ok: false as const, error: "DEPART_INDISPONIBLE" };
  if (input.passengers.length === 0 || input.passengers.some((p) => !p.full_name.trim())) return { ok: false as const, error: "NOM_PASSAGER_MANQUANT" };
  if (input.passengers.some((p) => trip.taken.includes(p.seat))) return { ok: false as const, error: "SIEGE_PRIS" };
  const premium = input.passengers.filter((p) => seatIsPremium(trip.bus, p.seat)).length;
  const total = input.passengers.length * trip.price + premium * PREMIUM_SUPPLEMENT;
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const rand = Array.from({ length: 4 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  const reference = `NZK-${trip.departDate.slice(2).replace(/-/g, "")}-${rand}`;
  const ticket: DemoTicket = {
    r: reference, f: input.from, t: input.to, ft: input.fromTerminal, tt: input.toTerminal,
    d: trip.departDate, h: trip.departTime, b: trip.bus.name, p: total,
    x: input.passengers.map((p) => ({ n: p.full_name.slice(0, 60), s: p.seat })),
  };
  return {
    ok: true as const,
    reference, accessKey: `demo.${b64(JSON.stringify(ticket))}`, totalPrice: total, unitPrice: trip.price,
    premiumSeats: premium, agencyName: demoPaymentInfo(input.fromTerminal, input.from).agency_name,
  };
}

export function demoTicketView(reference: string, key: string | null) {
  if (!key?.startsWith("demo.")) return null;
  let t: DemoTicket;
  try { t = JSON.parse(unb64(key.slice(5))); } catch { return null; }
  if (t.r !== reference) return null;
  return {
    reference, status: "confirmed", date: t.d, departure_time: t.h,
    from_city_name: CITY_NAMES[t.f] ?? t.f, to_city_name: CITY_NAMES[t.t] ?? t.t,
    from_terminal_name: t.ft ? TERMINAL_NAMES[t.ft] ?? t.ft : null, to_terminal_name: t.tt ? TERMINAL_NAMES[t.tt] ?? t.tt : null,
    total_price: t.p, bus_name: t.b, authorized: true, customer_phone_masked: null,
    passengers: t.x.map((p, i) => ({
      full_name: p.n, seat_number: p.s, is_primary: i === 0,
      ticket_code: (reference.replace(/[^A-Z0-9]/g, "") + p.s + "DEMO").slice(0, 12).padEnd(12, "0"),
      ticket_status: "valid",
    })),
    trip_status: "scheduled", delay_minutes: 0, trip_status_reason: null,
  };
}

export function demoParcel(reference: string) {
  const h = hash(reference);
  const from = h % 2 ? "Brazzaville" : "Pointe-Noire";
  const to = from === "Brazzaville" ? "Pointe-Noire" : "Brazzaville";
  const now = Date.now();
  const at = (hoursAgo: number) => new Date(now - hoursAgo * 3600_000).toISOString();
  return {
    reference, status: "pret_au_retrait", from_city: from, to_city: to,
    to_terminal: to === "Pointe-Noire" ? "Centre-ville" : "Château d'eau", payment_due: false,
    timeline: [
      { status: "depose", at: at(11) }, { status: "en_transit", at: at(9) },
      { status: "arrive", at: at(1.5) }, { status: "pret_au_retrait", at: at(1) },
    ],
  };
}
