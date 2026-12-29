// Orolia · API (reservas, pagos Wompi, tarjetas de regalo, bonos, combos, promos, Club y administrador)
// Datos guardados en Netlify Blobs (store "orolia"). Wompi se firma con el Apps Script de Selah (comercio "Selah y Orolia").
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const WOMPI_SCRIPT = "https://script.google.com/macros/s/AKfycbyMHGvuOAdrPCVzsuPWFNP0inTlWfvg_32KmXHszbtSTdpw_uL2e4fVLrIrtJsUWnEK/exec";
const WOMPI_API = "https://production.wompi.co/v1/transactions/";
// Usuario y clave del administrador: se crean en Netlify como variables ADMIN_USER y ADMIN_PASSWORD (no van en el código).
// Servicios base de la página. Lo que se cambia en el administrador se guarda en d.servicios y manda sobre estos valores.
const BASE_SVC = {
  "svc-cejas": { nombre: "Diseño de cejas (hilo o cera)", precio: 30000, duracion: "30 min", descripcion: "Visajismo para encontrar la forma que va con tu rostro y depilación con hilo o con cera, como prefieras. Si lo deseas, puedes sumarle henna." },
  "svc-henna": { nombre: "Diseño de cejas + henna", precio: 50000, duracion: "50 min", descripcion: "Visajismo, depilación con hilo o cera y pigmento de henna que rellena espacios y define la forma. El color en piel dura de 5 a 10 días." },
  "svc-lifting": { nombre: "Lifting de pestañas (tradicional o coreano)", precio: 85000, duracion: "60 min", descripcion: "Técnica tradicional o coreana: curvatura natural desde la raíz con tinte, para una mirada abierta sin pestañina ni encrespador. Trabajamos tus propias pestañas; no hacemos extensiones pelo a pelo." },
  "svc-laminado": { nombre: "Laminado de cejas", precio: 90000, duracion: "60 min", descripcion: "Cejas peinadas, ordenadas y con efecto de más volumen. Incluye diseño, tinte y nutrición." },
  "svc-combo": { nombre: "Combo Mirada Orolia", precio: 160000, duracion: "2 h", descripcion: "Lifting de pestañas + laminado de cejas en una sola cita. Ahorras $15.000." },
  "svc-cera-bozo": { nombre: "Cera bozo", precio: 12000, duracion: "10 min", descripcion: "" },
  "svc-cera-menton": { nombre: "Cera mentón", precio: 12000, duracion: "10 min", descripcion: "" },
  "svc-cera-facial": { nombre: "Cera facial completa", precio: 30000, duracion: "25 min", descripcion: "Cera tibia de calidad, palito nuevo para cada clienta. Ideal para sumar a cualquier servicio." },
  "svc-micro": { nombre: "Restauración de cejas con microneedling", precio: 110000, duracion: "45 min", descripcion: "Para cejas despobladas o con huecos por depilación excesiva. Con dermapen de agujas muy finas abrimos microcanales en la zona y aplicamos un sérum fortalecedor que estimula la circulación y el folículo. Se recomiendan de 4 a 6 sesiones, una cada 15 a 21 días: paquete de 4 sesiones $380.000." },
  "svc-labios": { nombre: "Hidralips", precio: 100000, duracion: "60 min", descripcion: "Hidratación profunda y color natural para labios suaves y uniformes. Se recomiendan 3 sesiones cada 15 días: paquete $270.000. No se realiza con herpes labial activo." },
};
const CAMPOS_SVC = ["nombre", "descripcion", "precio", "duracion"];
// Lista completa: base (con sus cambios) + servicios propios creados en el administrador.
function catalogo(d) {
  const base = Object.entries(BASE_SVC).map(([id, b]) => ({ id, propio: false, etiqueta: "", foto: "", visible: true, ...b, ...(d.servicios[id] || {}) }));
  const propios = Object.entries(d.servicios).filter(([id]) => !BASE_SVC[id]).map(([id, x]) => ({ id, propio: true, ...x }));
  return base.concat(propios);
}
// Para la página: de los base solo va lo que cambió; de los propios, solo los visibles.
function serviciosPublicos(d) {
  return catalogo(d).map((x) => {
    if (x.propio) return x.visible ? x : null;
    const cambios = {}; for (const k of CAMPOS_SVC) if (x[k] !== BASE_SVC[x.id][k]) cambios[k] = x[k];
    if (x.etiqueta) cambios.etiqueta = x.etiqueta; if (x.foto) cambios.foto = x.foto;
    return x.visible && !Object.keys(cambios).length ? null : { id: x.id, propio: false, visible: x.visible, precio: x.precio, cambios };
  }).filter(Boolean);
}
const precioNormal = (cat, ids) => cat.filter((x) => (ids || []).includes(x.id)).reduce((a, x) => a + x.precio, 0);
const conAntes = (d) => { const cat = catalogo(d); return d.combos.map((c) => ({ ...c, antes: precioNormal(cat, c.servicios) })); };

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const now = () => new Date().toISOString();
const uid = (p) => p + Date.now().toString(36) + crypto.randomBytes(3).toString("hex");
const num = (v) => parseInt(String(v ?? "").replace(/\D/g, "") || "0", 10);
// En Netlify, el NOMBRE de la variable es el usuario y el VALOR es la clave (ej.: administrador = tu clave).
const NOMBRES = ["administrador", "admin", "orolia", "oroliadmon", "oroliaadmon", "orolia_admin"];
function cuentas() {
  const c = {};
  for (const [k, v] of Object.entries(process.env)) if (v && NOMBRES.includes(k.toLowerCase())) c[k.toLowerCase()] = String(v).trim();
  if (process.env.ADMIN_USER && process.env.ADMIN_PASSWORD) c[process.env.ADMIN_USER.toLowerCase()] = process.env.ADMIN_PASSWORD.trim();
  return c;
}
const PASS = () => Object.values(cuentas()).sort().join("|");
const sha = (t) => crypto.createHash("sha256").update(t).digest("hex");
const secret = () => process.env.TOKEN_SECRET || sha("orolia-token:" + PASS());
const hoy = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);

async function db() {
  const st = getStore({ name: "orolia", consistency: "strong" });
  const d = (await st.get("db", { type: "json" })) || {};
  for (const k of ["promos", "club", "reservas", "combos", "bonos", "giftcards", "pagos", "resenas", "campanas"]) if (!Array.isArray(d[k])) d[k] = [];
  if (!d.nuevos || typeof d.nuevos !== "object") d.nuevos = {};
  if (!d.servicios || typeof d.servicios !== "object" || Array.isArray(d.servicios)) d.servicios = {};
  return { d, save: () => st.setJSON("db", d) };
}

/* ---------- Fotos y videos (Netlify Blobs, por partes de 3 MB) ---------- */
const PARTE = 3000000, MAX_VIDEO = 25e6, MAX_IMG = 2.5e6;
const medios = () => getStore({ name: "orolia-medios", consistency: "strong" });
const idMedio = (v) => (/^m[a-z0-9]{12,60}$/.test(String(v || "")) ? String(v) : "");
async function borrarMedio(id) {
  id = idMedio(id); if (!id) return;
  try { const st = medios(), m = await st.get(id, { type: "json" }); for (let i = 0; i < ((m && m.partes) || 0); i++) await st.delete(id + "/" + i); await st.delete(id); } catch (e) {}
}
async function verMedio(req, id) {
  const st = medios(), m = id && await st.get(id, { type: "json" });
  if (!m || !m.listo) return new Response("", { status: 404 });
  const h = { "Content-Type": m.tipo === "video" ? "video/mp4" : "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=31536000, immutable" };
  if (m.tipo !== "video") return new Response(await st.get(id + "/0", { type: "arrayBuffer" }), { headers: h });
  h["Accept-Ranges"] = "bytes";
  const g = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  if (g && (g[1] || g[2])) {
    let a = g[1] ? Number(g[1]) : Math.max(0, m.peso - Number(g[2])), z = g[1] && g[2] ? Number(g[2]) : m.peso - 1;
    if (a >= m.peso || z < a) return new Response("", { status: 416, headers: { "Content-Range": "bytes */" + m.peso } });
    const p = Math.floor(a / PARTE); z = Math.min(z, m.peso - 1, (p + 1) * PARTE - 1);
    const buf = Buffer.from(await st.get(id + "/" + p, { type: "arrayBuffer" })).subarray(a - p * PARTE, z - p * PARTE + 1);
    return new Response(buf, { status: 206, headers: { ...h, "Content-Range": `bytes ${a}-${z}/${m.peso}`, "Content-Length": String(buf.length) } });
  }
  let i = 0;
  const flujo = new ReadableStream({ async pull(c) { if (i >= m.partes) return c.close(); c.enqueue(new Uint8Array(await st.get(id + "/" + i++, { type: "arrayBuffer" }))); } });
  return new Response(flujo, { headers: { ...h, "Content-Length": String(m.peso) } });
}
/* ---------- Citas: confirmación de la clienta con enlace propio ---------- */
const nuevaClave = () => crypto.randomBytes(12).toString("hex");
const CERRADAS = ["Realizada", "Cancelada", "Saldo a favor"];
// Hora de inicio en Colombia (UTC-5): la hora exacta si ya se fijó, o el inicio de la franja.
function inicioCita(r) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.fecha || "")) return 0;
  const f = String(r.franja || ""), h = /^\d{2}:\d{2}$/.test(r.hora || "") ? r.hora : f.startsWith("Tarde") ? "12:00" : f.startsWith("Noche") ? "17:00" : "08:00";
  return Date.parse(r.fecha + "T" + h + ":00-05:00") || 0;
}
function buscarCita(d, b) {
  const r = d.reservas.find((x) => x.id === String(b.id || "")), k = String(b.k || "");
  return r && r.clave && k.length === r.clave.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(r.clave)) ? r : null;
}
const citaPublica = (r) => ({ nombre: String(r.nombre || "").trim().split(/\s+/)[0], servicios: r.servicios, fecha: r.fecha, hora: r.hora || "", franja: r.franja, municipio: r.municipio, saldo: r.saldo, estado: r.estado,
  asistencia: r.asistencia || "", vigente: !CERRADAS.includes(r.estado) && inicioCita(r) > Date.now(), horas: Math.floor((inicioCita(r) - Date.now()) / 36e5), puedeResena: r.estado === "Realizada" && !r.resena });
/* ---------- Campaña de expectativa por fechas (hora de Colombia) ---------- */
const masDias = (f, n) => new Date(Date.parse(f + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
function etapaDe(c, h = hoy()) {
  if (!c.activa || h > (c.f3 ? masDias(c.f3, 14) : masDias(c.f2, 30))) return "";
  return c.f3 && h >= c.f3 ? "llego" : h >= c.f2 ? "pronto" : h >= c.f1 ? "intriga" : "";
}
// Solo se envía la etapa de hoy: el nombre del servicio no sale antes de tiempo.
function campanaPublica(d) {
  const c = d.campanas.filter((x) => etapaDe(x)).pop(); if (!c) return null; const etapa = etapaDe(c);
  return { etapa, servicio: etapa === "intriga" ? "" : c.servicio, clave: etapa === "intriga" ? "" : c.clave, img: c.img[etapa] };
}
function nuevosDeHoy(d) {
  const n = { ...d.nuevos }; for (const c of d.campanas) { const e = etapaDe(c); if (c.clave && e === "pronto" && n[c.clave] !== "activo") n[c.clave] = "pronto"; if (c.clave && e === "llego") n[c.clave] = "activo"; }
  return n;
}
const resenaPublica = (r) => ({ id: r.id, tipo: r.tipo, nombre: r.nombre, servicio: r.servicio, texto: r.texto, foto: r.foto, antes: r.antes, despues: r.despues, video: r.video, portada: r.portada });

function firmar(exp) { return exp + "." + crypto.createHmac("sha256", secret()).update(String(exp)).digest("hex"); }
function tokenOk(t) {
  const [exp, mac] = String(t || "").split(".");
  if (!exp || !mac || Number(exp) < Date.now()) return false;
  const good = firmar(exp).split(".")[1];
  return mac.length === good.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good));
}
function loginOk(u, c) {
  u = String(u || "").trim(); c = String(c || "");
  const cs = cuentas(), k = u.toLowerCase();
  return !!cs[k] && c.trim() === cs[k];
}

function recalc(r) {
  r.pagos = Array.isArray(r.pagos) ? r.pagos : [];
  r.totalNum = num(r.total) || r.totalNum || 0;
  r.pagado = r.pagos.filter((p) => p.estado === "APPROVED").reduce((a, p) => a + num(p.valor), 0);
  r.saldo = Math.max(0, r.totalNum - r.pagado);
  r.medios = [...new Set(r.pagos.filter((p) => p.estado === "APPROVED").map((p) => p.medio))].join(", ");
  if (r.pagado > 0 && r.estado === "Pendiente de abono") r.estado = r.saldo > 0 ? "Confirmada" : "Pagada";
  return r;
}

function bonoVigente(b) {
  if (!b || !b.activo) return "Ese código no está activo.";
  if (b.vigencia && b.vigencia < hoy()) return "Ese código ya venció.";
  if (b.usosMax && (b.usos || 0) >= b.usosMax) return "Ese código ya se usó el máximo de veces.";
  return "";
}
const bonoPublico = (b) => ({ codigo: b.codigo, titulo: b.titulo, tipo: b.tipo, valor: b.valor, minimo: b.minimo, vigencia: b.vigencia, mensaje: b.mensaje, destacado: !!b.destacado });

async function linkWompi(site, ref, monto, nombre, cel) {
  const q = new URLSearchParams({ accion: "wompi", ref, monto: String(monto), nombre: nombre || "", cel: cel || "", email: "", doc: "" });
  const r = await fetch(WOMPI_SCRIPT + "?" + q.toString(), { redirect: "follow" });
  const j = await r.json().catch(() => null);
  if (!j || !j.ok || !j.url) throw new Error((j && (j.error || j.motivo)) || "wompi");
  const u = new URL(j.url);
  u.searchParams.set("redirect-url", site + "/?pago=" + encodeURIComponent(ref));
  return u.toString();
}

const MEDIOS = { CARD: "Tarjeta", PSE: "PSE", NEQUI: "Nequi", BANCOLOMBIA_TRANSFER: "Bancolombia", BANCOLOMBIA_QR: "Bancolombia QR", DAVIPLATA: "Daviplata", BANCOLOMBIA_COLLECT: "Bancolombia" };

export default async (req) => {
  const url = new URL(req.url);
  const site = process.env.URL || url.origin;
  let b = {};
  if (req.method === "POST") { try { b = await req.json(); } catch (e) { return json({ ok: false, error: "json" }, 400); } }
  const action = b.action || url.searchParams.get("action") || "";

  try {
    /* ---------- Público ---------- */
    if (action === "promo_img") {
      const img = await getStore({ name: "orolia-img", consistency: "strong" }).get("promo/" + String(url.searchParams.get("id") || ""), { type: "arrayBuffer" });
      if (!img) return new Response("", { status: 404 });
      return new Response(img, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=300" } });
    }
    if (action === "medio") return verMedio(req, idMedio(url.searchParams.get("id")));
    if (action === "promos") {
      const { d } = await db(); const h = hoy();
      return json({ ok: true,
        promos: d.promos.filter((p) => p.activa && (!p.vigencia || p.vigencia >= h)),
        combos: conAntes(d).filter((c) => c.activo && (!c.vigencia || c.vigencia >= h)),
        servicios: serviciosPublicos(d), resenas: d.resenas.filter((r) => r.visible).slice().reverse().map(resenaPublica), campana: campanaPublica(d),
        bonos: d.bonos.filter((x) => x.publico && !bonoVigente(x)).map(bonoPublico), nuevos: nuevosDeHoy(d) });
    }
    if (action === "reserva") {
      const { d, save } = await db();
      const r = recalc({ id: uid("R"), clave: nuevaClave(), registro: now(), nombre: b.nombre, cel: b.cel, servicios: b.servicios, servicios_ids: b.servicios_ids || [], fecha: b.fecha, dia: b.dia,
        franja: b.franja, municipio: b.municipio, barrio: b.barrio, primera: b.primera, notas: b.notas, total: b.total, abono: b.abono, bono: b.bono || "", pagos: [], estado: "Pendiente de abono" });
      d.reservas.push(r); await save(); return json({ ok: true, id: r.id });
    }
    if (action.startsWith("cita_")) {
      const { d, save } = await db(); const r = buscarCita(d, b);
      if (!r) return json({ ok: false, error: "Este enlace ya no es válido. Escríbenos por WhatsApp." });
      recalc(r);
      if (action === "cita_confirmar" || action === "cita_cambio") {
        if (!citaPublica(r).vigente) return json({ ok: false, error: "Esta cita ya pasó o fue cerrada. Escríbenos por WhatsApp." });
        r.asistencia = action === "cita_confirmar" ? "Confirmada" : "Pide cambio"; r.asistencia_fecha = now(); await save();
      }
      if (action === "cita_resena") {
        const texto = String(b.texto || "").trim().slice(0, 500);
        if (!citaPublica(r).puedeResena) return json({ ok: false, error: "Ya recibimos tu reseña. ¡Gracias!" });
        if (texto.length < 5) return json({ ok: false, error: "Escribe tu reseña." });
        if (!b.permiso) return json({ ok: false, error: "Autoriza la publicación para enviarla." });
        d.resenas.push({ id: uid("re"), registro: now(), tipo: "texto", nombre: String(b.nombre || "").trim().slice(0, 40), servicio: String(r.servicios || "").slice(0, 80), texto, foto: "", antes: "", despues: "", video: "", portada: "", visible: false, permiso: true, origen: "clienta" });
        r.resena = true; await save();
      }
      return json({ ok: true, cita: citaPublica(r) });
    }
    if (action === "suscribir") {
      const { d, save } = await db();
      const cel = String(b.cel || "").replace(/\D/g, ""), correo = String(b.correo || "").trim().toLowerCase();
      const ya = d.club.find((c) => (cel && c.cel.replace(/\D/g, "") === cel) || (correo && c.correo === correo));
      const o = { nombre: b.nombre || "", cel: b.cel || "", correo, canal: b.canal || "WhatsApp", cumple: b.cumple || "", estado: "Activa" };
      if (ya) Object.assign(ya, o); else d.club.push({ id: uid("C"), fecha: now(), ...o });
      await save(); return json({ ok: true });
    }
    if (action === "bono_validar") {
      const { d } = await db(); const code = String(b.codigo || "").trim().toUpperCase();
      const x = d.bonos.find((y) => y.codigo === code); const err = x ? bonoVigente(x) : "Ese código no es válido.";
      return err ? json({ ok: false, error: err }) : json({ ok: true, bono: bonoPublico(x) });
    }
    if (action === "pago") {
      const { d, save } = await db();
      const ids = Array.isArray(b.servicios) ? b.servicios : [];
      let total = 0; const cat = catalogo(d);
      for (const k of ids) {
        const sv = cat.find((x) => x.id === k);
        if (sv && !sv.visible) return json({ ok: false, error: "servicio-no-disponible" });
        if (sv) total += sv.precio;
        else if (k.startsWith("combo-")) { const c = d.combos.find((x) => "combo-" + x.id === k && x.activo); if (c) total += num(c.precio); }
      }
      if (b.bono) {
        const x = d.bonos.find((y) => y.codigo === String(b.bono).toUpperCase());
        if (x && !bonoVigente(x) && !(x.minimo && total < x.minimo)) total -= Math.min(total, x.tipo === "pct" ? Math.round(total * x.valor / 100) : num(x.valor));
      }
      const pct = Number(b.pct) === 100 ? 100 : 50;
      const monto = Math.round(total * pct / 100);
      if (monto < 1500) return json({ ok: false, error: "monto" });
      const ref = "ORO-" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString("hex").toUpperCase();
      const link = await linkWompi(site, ref, monto, b.nombre, b.cel);
      d.pagos.push({ ref, tipo: "reserva", reserva_id: b.reserva_id || "", valor: monto, pct, fecha: now(), estado: "PENDING" });
      await save(); return json({ ok: true, url: link, ref });
    }
    if (action === "gift_comprar") {
      const valor = Math.round(num(b.valor) / 1000) * 1000;
      if (valor < 35000) return json({ ok: false, error: "valor" });
      const { d, save } = await db();
      const ref = "ORG-" + Date.now().toString(36).toUpperCase() + crypto.randomBytes(2).toString("hex").toUpperCase();
      const link = await linkWompi(site, ref, valor, b.comprador, b.cel);
      d.giftcards.push({ code: "", ref, registro: now(), valor, saldo: valor, comprador: b.comprador || "", cel: b.cel || "", correo: b.correo || "", para: b.para || "", mensaje: b.mensaje || "", medio: "Wompi", vence: "", estado: "Pendiente de pago" });
      d.pagos.push({ ref, tipo: "gift", valor, fecha: now(), estado: "PENDING" });
      await save(); return json({ ok: true, url: link, ref });
    }
    // wompi_evento: aviso automático de Wompi (URL de eventos). No se confía en lo que trae: con el id se consulta el pago en Wompi.
    if (action === "confirmar_pago" || action === "wompi_evento") {
      const evento = action === "wompi_evento", tx = evento ? b.data && b.data.transaction : null;
      // Pagos de Selah (mismo comercio de Wompi): su Apps Script consulta el pago y actualiza la hoja "Pagos en linea".
      if (evento && b.event === "transaction.updated" && tx && /^SELAH/.test(String(tx.reference || "")) && /^[\w-]{5,80}$/.test(String(tx.id || ""))) {
        const r = await fetch(WOMPI_SCRIPT + "?accion=wompi_estado&id=" + encodeURIComponent(tx.id), { redirect: "follow", signal: AbortSignal.timeout(9000) }).then((x) => x.json()).catch(() => null);
        return json({ ok: !!(r && r.ok), selah: true }, r ? 200 : 503);
      }
      if (evento && !(b.event === "transaction.updated" && tx && /^OR[OG]-/.test(String(tx.reference || "")))) return json({ ok: true, ignorado: true });
      const id = String((evento ? tx.id : b.id) || "").trim(); if (!id) return json({ ok: false });
      const t = (await (await fetch(WOMPI_API + encodeURIComponent(id))).json()).data;
      if (!t) return json({ ok: false }, evento ? 503 : 200); // con 503 Wompi vuelve a avisar más tarde
      const { d, save } = await db();
      const p = d.pagos.find((x) => x.ref === t.reference);
      if (!p) return json({ ok: true, estado: t.status, valor: Math.round(t.amount_in_cents / 100), medio: MEDIOS[t.payment_method_type] || t.payment_method_type });
      const valor = Math.round(t.amount_in_cents / 100), medio = "Wompi · " + (MEDIOS[t.payment_method_type] || t.payment_method_type || "");
      const estado = t.status === "APPROVED" && valor >= p.valor ? "APPROVED" : t.status === "APPROVED" ? "ERROR" : t.status;
      if (evento && p.estado === estado && p.tx === t.id) return json({ ok: true });
      if (p.estado !== estado) p.pagado_el = now(); p.estado = estado; p.tx = t.id; p.medio = medio; p.recibido = valor;
      if (p.tipo === "reserva" && p.reserva_id) {
        const r = d.reservas.find((x) => x.id === p.reserva_id);
        if (r) { const antes = (r.pagos || []).find((x) => x.ref === p.ref); r.pagos = (r.pagos || []).filter((x) => x.ref !== p.ref); r.pagos.push({ ref: p.ref, valor, medio, estado, fecha: antes && antes.estado === estado ? antes.fecha : now() }); recalc(r); }
      }
      if (p.tipo === "gift" && estado === "APPROVED") {
        const g = d.giftcards.find((x) => x.ref === p.ref);
        if (g && !g.code) { g.code = "OR" + sha(secret() + ":" + g.ref).slice(0, 6).toUpperCase(); g.estado = "Activa"; g.medio = medio;
          const v = new Date(); v.setMonth(v.getMonth() + 6); g.vence = v.toISOString().slice(0, 10); }
      }
      if (p.tipo === "reserva" && estado === "APPROVED") {
        const r = d.reservas.find((x) => x.id === p.reserva_id);
        if (r && r.bono && !p.bonoContado) { const x = d.bonos.find((y) => y.codigo === r.bono); if (x) x.usos = (x.usos || 0) + 1; p.bonoContado = true; }
      }
      await save();
      return json({ ok: true, propio: true, estado, valor, medio, gift: p.tipo === "gift" });
    }
    if (action === "gift_ver") {
      const { d } = await db(); const g = d.giftcards.find((x) => x.ref === b.ref && x.estado === "Activa");
      return g ? json({ ok: true, gift: { valor: g.valor, para: g.para, de: g.comprador, mensaje: g.mensaje, code: g.code, vence: g.vence } }) : json({ ok: false });
    }

    /* ---------- Administrador ---------- */
    if (action === "admin_login") {
      if (!PASS()) return json({ ok: false, error: "sin-clave" });
      if (!loginOk(b.usuario, b.clave)) return json({ ok: false, error: "clave" });
      const exp = Date.now() + 12 * 3600e3; return json({ ok: true, token: firmar(exp), exp });
    }
    if (action.startsWith("admin_")) {
      if (!tokenOk(b.token)) return json({ ok: false, error: "sesion" });
      const { d, save } = await db();
      const ok = async (extra) => { await save(); return json(Object.assign({ ok: true }, extra || {})); };
      switch (action) {
        case "admin_datos": {
          const sin = d.reservas.filter((r) => !r.clave); sin.forEach((r) => (r.clave = nuevaClave())); if (sin.length) await save();
          d.reservas.forEach((r) => { recalc(r); r.inicio = inicioCita(r); }); return json({ ok: true, pagos: d.pagos, promos: d.promos, club: d.club, reservas: d.reservas, combos: conAntes(d), servicios: catalogo(d), campanas: d.campanas.map((c) => ({ ...c, etapa: etapaDe(c) })), resenas: d.resenas, bonos: d.bonos, giftcards: d.giftcards.filter((g) => g.code), nuevos: d.nuevos });
        }
        case "admin_campana_guardar": {
          const x = b.campana || {}, fe = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || ""), clave = ["capilar", "microcejas", "microlabios", "remocion"].includes(x.clave) ? x.clave : "";
          const c = { id: uid("ca"), servicio: String(x.servicio || "").trim().slice(0, 80), clave, f1: x.f1, f2: x.f2, f3: x.f3 || "", permiso: !!x.permiso, activa: true, img: { intriga: idMedio(x.img && x.img.intriga), pronto: idMedio(x.img && x.img.pronto), llego: idMedio(x.img && x.img.llego) } };
          if (!c.servicio || !fe(c.f1) || !fe(c.f2) || (c.f3 && !fe(c.f3))) return json({ ok: false, error: "Completa el servicio y las fechas." });
          if (c.f2 <= c.f1 || (c.f3 && c.f3 <= c.f2)) return json({ ok: false, error: "Las fechas deben ir en orden: intriga, muy pronto y lanzamiento." });
          if (c.f3 && !c.permiso) return json({ ok: false, error: "Para poner fecha de lanzamiento, confirma que ya puedes prestar el servicio." });
          if (!c.img.intriga || !c.img.pronto || (c.f3 && !c.img.llego)) return json({ ok: false, error: "Faltan las imágenes de la campaña." });
          d.campanas.forEach((y) => (y.activa = false)); d.campanas.push(c); return ok();
        }
        case "admin_campana_activa": { const c = d.campanas.find((y) => y.id === b.id); if (c) { if (b.activa) d.campanas.forEach((y) => (y.activa = false)); c.activa = !!b.activa; } return ok(); }
        case "admin_campana_borrar": { const c = d.campanas.find((y) => y.id === b.id); d.campanas = d.campanas.filter((y) => y.id !== b.id); await save(); if (c) for (const k of Object.values(c.img)) await borrarMedio(k); return json({ ok: true }); }
        case "admin_cita_agendar": {
          const r = d.reservas.find((x) => x.id === b.id); if (!r) return json({ ok: false, error: "Esa cita ya no existe." });
          if (!/^\d{4}-\d{2}-\d{2}$/.test(b.fecha || "") || !/^\d{2}:\d{2}$/.test(b.hora || "")) return json({ ok: false, error: "Elige la fecha y la hora." });
          if (r.fecha !== b.fecha || (r.hora && r.hora !== b.hora)) { r.asistencia = ""; r.asistencia_fecha = ""; r.recordado = ""; }
          r.fecha = b.fecha; r.hora = b.hora; r.dia = new Date(b.fecha + "T12:00:00Z").toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
          if (CERRADAS.includes(r.estado)) r.estado = r.pagado > 0 ? "Confirmada" : "Pendiente de abono"; recalc(r); return ok();
        }
        case "admin_cita_recordada": { const r = d.reservas.find((x) => x.id === b.id); if (r) r.recordado = now(); return ok(); }
        case "admin_cita_asistencia": { const r = d.reservas.find((x) => x.id === b.id); if (r) { r.asistencia = b.confirmada ? "Confirmada" : ""; r.asistencia_fecha = b.confirmada ? now() : ""; } return ok(); }
        case "admin_guardar_promo": {
          const p = b.promo || {}; const o = { titulo: p.titulo || "", descripcion: p.descripcion || "", precio: p.precio || "", antes: p.antes || "", etiqueta: p.etiqueta || "", vigencia: p.vigencia || "", activa: !!p.activa };
          let ya = p.id && d.promos.find((x) => x.id === p.id); if (ya) Object.assign(ya, o); else { ya = { id: uid("P"), ...o }; d.promos.push(ya); }
          const m = String(p.imagen || "").match(/^data:image\/jpeg;base64,(.+)$/);
          if (m) { await getStore({ name: "orolia-img", consistency: "strong" }).set("promo/" + ya.id, Buffer.from(m[1], "base64")); ya.img = Date.now(); }
          return ok({ id: ya.id });
        }
        case "admin_nuevos_guardar": { const n = b.nuevos || {}; for (const k of ["capilar", "microcejas", "microlabios", "remocion"]) if (["oculto", "pronto", "activo"].includes(n[k])) d.nuevos[k] = n[k]; return ok(); }
        case "admin_servicio_guardar": {
          const x = b.servicio || {}, txt = (v, n) => String(v ?? "").trim().slice(0, n);
          const o = { nombre: txt(x.nombre, 80), descripcion: txt(x.descripcion, 600), precio: num(x.precio), duracion: txt(x.duracion, 30), etiqueta: txt(x.etiqueta, 24), foto: idMedio(x.foto), visible: !!x.visible };
          if (!o.nombre) return json({ ok: false, error: "Escribe el nombre del servicio." });
          if (o.precio && (o.precio < 3000 || o.precio > 5000000)) return json({ ok: false, error: "Revisa el precio: debe estar entre $3.000 y $5.000.000, o vacío si es según valoración." });
          let id = String(x.id || "");
          if (id && !BASE_SVC[id] && !Object.hasOwn(d.servicios, id)) return json({ ok: false, error: "Ese servicio ya no existe. Actualiza la página." });
          if (!id) id = uid("svc-p");
          const fotoVieja = (d.servicios[id] || {}).foto; d.servicios[id] = o;
          await save(); if (fotoVieja && fotoVieja !== o.foto) await borrarMedio(fotoVieja); return json({ ok: true, id });
        }
        case "admin_servicio_borrar": {
          const id = String(b.id || "");
          if (!BASE_SVC[id] && d.combos.some((c) => (c.servicios || []).includes(id))) return json({ ok: false, error: "Ese servicio está en un combo. Quítalo del combo primero, o solo ocúltalo." });
          const foto = (d.servicios[id] || {}).foto; delete d.servicios[id]; await save(); await borrarMedio(foto); return json({ ok: true });
        }
        case "admin_medio_subir": {
          const st = medios(), i = Number(b.i), buf = Buffer.from(String(b.datos || ""), "base64"), tipo = b.tipo === "video" ? "video" : "foto";
          if (!buf.length || buf.length > PARTE || !Number.isInteger(i) || i < 0) return json({ ok: false, error: "Archivo no válido." });
          let id = idMedio(b.id), m;
          if (i === 0) {
            const bien = tipo === "foto" ? buf[0] === 0xff && buf[1] === 0xd8 : buf.subarray(4, 8).toString("latin1") === "ftyp";
            if (!bien) return json({ ok: false, error: tipo === "foto" ? "La foto no es válida." : "El video debe ser MP4." });
            id = "m" + Date.now().toString(36) + crypto.randomBytes(10).toString("hex"); m = { tipo, partes: 0, peso: 0, listo: false };
          } else m = id && await st.get(id, { type: "json" });
          if (!m || m.listo || m.partes !== i) return json({ ok: false, error: "Se perdió una parte del archivo. Súbelo de nuevo." });
          if (m.peso + buf.length > (m.tipo === "video" ? MAX_VIDEO : MAX_IMG)) { await borrarMedio(id); return json({ ok: false, error: "El archivo pesa demasiado." }); }
          if (!b.fin && buf.length !== PARTE) return json({ ok: false, error: "Archivo no válido." });
          await st.set(id + "/" + i, buf); m.partes++; m.peso += buf.length; m.listo = !!b.fin; await st.setJSON(id, m);
          return json({ ok: true, id });
        }
        case "admin_resena_guardar": {
          const x = b.resena || {}, txt = (v, n) => String(v ?? "").trim().slice(0, n), tipo = ["antes", "foto", "video", "texto"].includes(x.tipo) ? x.tipo : "texto";
          const o = { tipo, nombre: txt(x.nombre, 40), servicio: txt(x.servicio, 80), texto: txt(x.texto, 500), foto: "", antes: "", despues: "", video: "", portada: "", visible: !!x.visible, permiso: !!x.permiso };
          if (tipo === "antes") { o.antes = idMedio(x.antes); o.despues = idMedio(x.despues); if (!o.antes || !o.despues) return json({ ok: false, error: "Sube las dos fotos: antes y después." }); }
          if (tipo === "foto") { o.foto = idMedio(x.foto); if (!o.foto) return json({ ok: false, error: "Sube la foto." }); }
          if (tipo === "video") { o.video = idMedio(x.video); o.portada = idMedio(x.portada); if (!o.video) return json({ ok: false, error: "Sube el video." }); }
          if (tipo === "texto" && !o.texto) return json({ ok: false, error: "Escribe la reseña." });
          if (!o.permiso) return json({ ok: false, error: "Confirma que la clienta te autorizó." });
          const ya = x.id && d.resenas.find((r) => r.id === x.id), viejos = ya ? ["foto", "antes", "despues", "video", "portada"].map((k) => ya[k]) : [];
          if (x.id && !ya) return json({ ok: false, error: "Esa reseña ya no existe. Actualiza la página." });
          if (ya) Object.assign(ya, o); else d.resenas.push({ id: uid("re"), registro: now(), ...o });
          await save(); for (const v of viejos) if (v && !Object.values(o).includes(v)) await borrarMedio(v);
          return json({ ok: true });
        }
        case "admin_resena_visible": { const r = d.resenas.find((y) => y.id === b.id); if (!r) return json({ ok: false }); r.visible = !!b.visible; return ok(); }
        case "admin_resena_borrar": {
          const r = d.resenas.find((y) => y.id === b.id); d.resenas = d.resenas.filter((y) => y.id !== b.id); await save();
          if (r) for (const k of ["foto", "antes", "despues", "video", "portada"]) await borrarMedio(r[k]);
          return json({ ok: true });
        }
        case "admin_borrar_promo": d.promos = d.promos.filter((x) => x.id !== b.id); try { await getStore({ name: "orolia-img" }).delete("promo/" + b.id); } catch (e) {} return ok();
        case "admin_estado_club": { const c = d.club.find((x) => x.id === b.id); if (c) c.estado = b.estado; return ok(); }
        case "admin_estado_reserva": { const r = d.reservas.find((x) => x.id === b.id); if (r) r.estado = b.estado; return ok(); }
        case "admin_registrar_pago": {
          const r = d.reservas.find((x) => x.id === b.id); if (!r) return json({ ok: false });
          const valor = num(b.valor); if (!valor && b.total === undefined) return json({ ok: false, error: "Escribe el valor que pagó." });
          if (b.total !== undefined) { r.total = String(num(b.total)); r.totalNum = num(b.total); }
          const f = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || "") && b.fecha !== hoy() ? b.fecha + "T12:00:00-05:00" : "";
          r.pagos = r.pagos || []; if (valor) r.pagos.push({ ref: uid("M"), valor, medio: String(b.medio || "Otro").slice(0, 40), estado: "APPROVED", fecha: f ? new Date(f).toISOString() : now(), manual: true }); recalc(r); return ok();
        }
        case "admin_quitar_pago": { const r = d.reservas.find((x) => x.id === b.id); if (r) { r.pagos = (r.pagos || []).filter((p) => !(p.manual && p.ref === b.ref)); recalc(r); } return ok(); }
        case "admin_combo_guardar": {
          const c = b.combo || {}; if (!String(c.nombre || "").trim()) return json({ ok: false, error: "Escribe el nombre del combo." });
          const cat = catalogo(d), servicios = (c.servicios || []).filter((k) => cat.some((x) => x.id === k)); const precio = num(c.precio);
          if (!precio) return json({ ok: false, error: "Escribe el precio del combo." });
          const o = { nombre: c.nombre.trim(), descripcion: c.descripcion || "", servicios, precio, antes: precioNormal(cat, servicios), vigencia: c.vigencia || "", activo: !!c.activo, destacado: !!c.destacado };
          const ya = c.id && d.combos.find((x) => x.id === c.id); if (ya) Object.assign(ya, o); else d.combos.push({ id: uid("cb"), ...o }); return ok();
        }
        case "admin_combo_borrar": d.combos = d.combos.filter((x) => x.id !== b.id); return ok();
        case "admin_bono_guardar": {
          const x = b.bono || {}; const valor = num(x.valor); if (!String(x.titulo || "").trim() || !valor) return json({ ok: false, error: "Escribe el título y el descuento." });
          let codigo = String(x.codigo || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "") || ("OR" + crypto.randomBytes(3).toString("hex").toUpperCase());
          if (d.bonos.some((y) => y.codigo === codigo && y.id !== x.id)) return json({ ok: false, error: "Ese código ya existe." });
          const o = { titulo: x.titulo.trim(), tipo: x.tipo === "valor" ? "valor" : "pct", valor: x.tipo === "valor" ? valor : Math.min(100, valor), codigo, minimo: num(x.minimo), vigencia: x.vigencia || "",
            usosMax: num(x.usosMax), mensaje: x.mensaje || "", activo: !!x.activo, publico: !!x.publico, destacado: !!x.destacado };
          const ya = x.id && d.bonos.find((y) => y.id === x.id); if (ya) Object.assign(ya, o); else d.bonos.push({ id: uid("bn"), usos: 0, ...o }); return ok({ codigo });
        }
        case "admin_bono_borrar": d.bonos = d.bonos.filter((x) => x.id !== b.id); return ok();
        case "admin_gift_crear": {
          const valor = num(b.valor); if (!valor) return json({ ok: false });
          const code = "OR" + crypto.randomBytes(3).toString("hex").toUpperCase(); const v = new Date(); v.setMonth(v.getMonth() + 6);
          d.giftcards.push({ code, ref: uid("GM"), registro: now(), valor, saldo: valor, comprador: b.comprador || "", cel: b.cel || "", correo: "", para: b.para || "", mensaje: b.mensaje || "", medio: b.medio || "Otro", vence: v.toISOString().slice(0, 10), estado: "Activa" });
          return ok({ code });
        }
        case "admin_gift_usar": {
          const g = d.giftcards.find((x) => x.code === b.code && x.estado === "Activa"); if (!g) return json({ ok: false });
          const v = Math.min(g.saldo, num(b.valor)); g.saldo -= v; if (g.saldo <= 0) g.estado = "Usada";
          if (b.reserva_id) { const r = d.reservas.find((x) => x.id === b.reserva_id); if (r) { r.pagos = r.pagos || []; r.pagos.push({ ref: uid("M"), valor: v, medio: "Tarjeta de regalo " + g.code, estado: "APPROVED", fecha: now(), manual: true }); recalc(r); } }
          return ok({ saldo: g.saldo });
        }
        case "admin_gift_estado": { const g = d.giftcards.find((x) => x.code === b.code); if (g) g.estado = b.estado; return ok(); }
      }
      return json({ ok: false, error: "accion" }, 400);
    }
    return json({ ok: false, error: "accion" }, 400);
  } catch (e) {
    return json({ ok: false, error: String(e && e.message || e) }, 500);
  }
};

export const config = { path: "/api" };
