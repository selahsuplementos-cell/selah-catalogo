// Orolia · API (reservas, pagos Wompi, tarjetas de regalo, bonos, combos, promos, Club y administrador)
// Datos guardados en Netlify Blobs (store "orolia"). Wompi se firma con el Apps Script de Selah (comercio "Selah y Orolia").
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const WOMPI_SCRIPT = "https://script.google.com/macros/s/AKfycbyMHGvuOAdrPCVzsuPWFNP0inTlWfvg_32KmXHszbtSTdpw_uL2e4fVLrIrtJsUWnEK/exec";
const WOMPI_API = "https://production.wompi.co/v1/transactions/";
// Usuario y clave del administrador: se crean en Netlify como variables ADMIN_USER y ADMIN_PASSWORD (no van en el código).
const SVC_P = { "svc-cejas": 30000, "svc-henna": 50000, "svc-lifting": 85000, "svc-laminado": 90000, "svc-combo": 160000, "svc-labios": 100000, "svc-micro": 110000, "svc-cera-bozo": 12000, "svc-cera-menton": 12000, "svc-cera-facial": 30000 };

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
  for (const k of ["promos", "club", "reservas", "combos", "bonos", "giftcards", "pagos"]) if (!Array.isArray(d[k])) d[k] = [];
  if (!d.nuevos || typeof d.nuevos !== "object") d.nuevos = {};
  return { d, save: () => st.setJSON("db", d) };
}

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
    if (action === "promos") {
      const { d } = await db(); const h = hoy();
      return json({ ok: true,
        promos: d.promos.filter((p) => p.activa && (!p.vigencia || p.vigencia >= h)),
        combos: d.combos.filter((c) => c.activo && (!c.vigencia || c.vigencia >= h)),
        bonos: d.bonos.filter((x) => x.publico && !bonoVigente(x)).map(bonoPublico), nuevos: d.nuevos });
    }
    if (action === "reserva") {
      const { d, save } = await db();
      const r = recalc({ id: uid("R"), registro: now(), nombre: b.nombre, cel: b.cel, servicios: b.servicios, servicios_ids: b.servicios_ids || [], fecha: b.fecha, dia: b.dia,
        franja: b.franja, municipio: b.municipio, barrio: b.barrio, primera: b.primera, notas: b.notas, total: b.total, abono: b.abono, bono: b.bono || "", pagos: [], estado: "Pendiente de abono" });
      d.reservas.push(r); await save(); return json({ ok: true, id: r.id });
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
      let total = 0;
      for (const k of ids) {
        if (SVC_P[k]) total += SVC_P[k];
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
    if (action === "confirmar_pago") {
      const id = String(b.id || "").trim(); if (!id) return json({ ok: false });
      const t = (await (await fetch(WOMPI_API + encodeURIComponent(id))).json()).data;
      if (!t) return json({ ok: false });
      const { d, save } = await db();
      const p = d.pagos.find((x) => x.ref === t.reference);
      if (!p) return json({ ok: true, estado: t.status, valor: Math.round(t.amount_in_cents / 100), medio: MEDIOS[t.payment_method_type] || t.payment_method_type });
      const valor = Math.round(t.amount_in_cents / 100), medio = "Wompi · " + (MEDIOS[t.payment_method_type] || t.payment_method_type || "");
      const estado = t.status === "APPROVED" && valor >= p.valor ? "APPROVED" : t.status === "APPROVED" ? "ERROR" : t.status;
      p.estado = estado; p.tx = t.id;
      if (p.tipo === "reserva" && p.reserva_id) {
        const r = d.reservas.find((x) => x.id === p.reserva_id);
        if (r) { r.pagos = (r.pagos || []).filter((x) => x.ref !== p.ref); r.pagos.push({ ref: p.ref, valor, medio, estado, fecha: now() }); recalc(r); }
      }
      if (p.tipo === "gift" && estado === "APPROVED") {
        const g = d.giftcards.find((x) => x.ref === p.ref);
        if (g && !g.code) { g.code = "OR" + crypto.randomBytes(3).toString("hex").toUpperCase(); g.estado = "Activa"; g.medio = medio;
          const v = new Date(); v.setMonth(v.getMonth() + 6); g.vence = v.toISOString().slice(0, 10); }
      }
      if (p.tipo === "reserva" && estado === "APPROVED") {
        const r = d.reservas.find((x) => x.id === p.reserva_id);
        if (r && r.bono && !p.bonoContado) { const x = d.bonos.find((y) => y.codigo === r.bono); if (x) x.usos = (x.usos || 0) + 1; p.bonoContado = true; }
      }
      await save();
      return json({ ok: true, estado, valor, medio, gift: p.tipo === "gift" });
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
        case "admin_datos": d.reservas.forEach(recalc); return json({ ok: true, promos: d.promos, club: d.club, reservas: d.reservas, combos: d.combos, bonos: d.bonos, giftcards: d.giftcards.filter((g) => g.code), nuevos: d.nuevos });
        case "admin_guardar_promo": {
          const p = b.promo || {}; const o = { titulo: p.titulo || "", descripcion: p.descripcion || "", precio: p.precio || "", antes: p.antes || "", etiqueta: p.etiqueta || "", vigencia: p.vigencia || "", activa: !!p.activa };
          let ya = p.id && d.promos.find((x) => x.id === p.id); if (ya) Object.assign(ya, o); else { ya = { id: uid("P"), ...o }; d.promos.push(ya); }
          const m = String(p.imagen || "").match(/^data:image\/jpeg;base64,(.+)$/);
          if (m) { await getStore({ name: "orolia-img", consistency: "strong" }).set("promo/" + ya.id, Buffer.from(m[1], "base64")); ya.img = Date.now(); }
          return ok({ id: ya.id });
        }
        case "admin_nuevos_guardar": { const n = b.nuevos || {}; for (const k of ["capilar", "microcejas", "microlabios", "remocion"]) if (["oculto", "pronto", "activo"].includes(n[k])) d.nuevos[k] = n[k]; return ok(); }
        case "admin_borrar_promo": d.promos = d.promos.filter((x) => x.id !== b.id); try { await getStore({ name: "orolia-img" }).delete("promo/" + b.id); } catch (e) {} return ok();
        case "admin_estado_club": { const c = d.club.find((x) => x.id === b.id); if (c) c.estado = b.estado; return ok(); }
        case "admin_estado_reserva": { const r = d.reservas.find((x) => x.id === b.id); if (r) r.estado = b.estado; return ok(); }
        case "admin_registrar_pago": {
          const r = d.reservas.find((x) => x.id === b.id); if (!r) return json({ ok: false });
          r.pagos = r.pagos || []; r.pagos.push({ ref: uid("M"), valor: num(b.valor), medio: String(b.medio || "Otro"), estado: "APPROVED", fecha: now(), manual: true }); recalc(r); return ok();
        }
        case "admin_quitar_pago": { const r = d.reservas.find((x) => x.id === b.id); if (r) { r.pagos = (r.pagos || []).filter((p) => !(p.manual && p.ref === b.ref)); recalc(r); } return ok(); }
        case "admin_combo_guardar": {
          const c = b.combo || {}; if (!String(c.nombre || "").trim()) return json({ ok: false, error: "Escribe el nombre del combo." });
          const servicios = (c.servicios || []).filter((k) => SVC_P[k]); const precio = num(c.precio);
          if (!precio) return json({ ok: false, error: "Escribe el precio del combo." });
          const o = { nombre: c.nombre.trim(), descripcion: c.descripcion || "", servicios, precio, antes: servicios.reduce((a, k) => a + SVC_P[k], 0), vigencia: c.vigencia || "", activo: !!c.activo, destacado: !!c.destacado };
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
