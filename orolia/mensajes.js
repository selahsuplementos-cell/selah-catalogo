/* Orolia · Mensajes con imagen (confirmación, pago, cuidados, cumpleaños).
   Dibuja una pieza 1080×1350 con la identidad de Orolia y la comparte por WhatsApp o correo. */
(function () {
  const C = { esp: "#3B2A20", ter: "#A65E3A", are: "#E9DCC9", cre: "#F7F1E8", dor: "#C9A14A", dor2: "#7A5C1A", sua: "#6B5647" };
  const W = 1080, H = 1350;
  const SERIF = '"Cormorant Garamond", Georgia, serif', SANS = '"Jost", system-ui, sans-serif';

  const CUIDADOS = {
    "Lifting de pestañas": ["Primeras 24 h: no mojarlas, sin vapor, sauna ni piscina.", "No uses pestañina ni encrespador en 24 h.", "No las frotes; duerme boca arriba la primera noche.", "Desde el día 3, peínalas y nútrelas con sérum."],
    "Laminado de cejas": ["Primeras 24 h: sin agua, maquillaje ni cremas.", "Péinalas cada mañana hacia arriba.", "Desde el día 2, nútrelas con aceite o sérum.", "Evita exfoliantes y ácidos en la zona."],
    "Cejas con henna": ["No las mojes las primeras 12 a 24 h.", "Limpia con agua y limpiador suave, sin aceites.", "Evita sol directo prolongado, piscina y sauna.", "No rasques la piel aunque veas pigmento."],
    "Hilo y cera": ["Un leve enrojecimiento es normal y pasa pronto.", "24 h sin maquillaje, sol directo, piscina ni sauna.", "Aplica aloe vera o crema calmante sin perfume.", "No exfolies la zona durante 48 h."],
    "Microneedling de cejas": ["Enrojecimiento leve las primeras horas es normal.", "24 h: no toques la zona, sin maquillaje ni ejercicio intenso.", "48 h sin sol, piscina ni sauna; luego protector solar.", "7 días sin exfoliantes, retinol, tinte ni henna. Usa tu sérum a diario."],
    "Hidralips": ["Con herpes labial no se realiza: espera a estar totalmente sana.", "Si hay leve inflamación, aplica frío envuelto en tela limpia.", "24 h sin labial y sin comidas muy calientes o picantes.", "No arranques la piel; hidrata con el bálsamo indicado."],
  };
  const PLANTILLAS = {
    confirmacion: { nombre: "Confirmación de cita", campos: ["nombre", "servicio", "fecha", "franja", "lugar", "abono", "saldo"] },
    recordatorio: { nombre: "Recordatorio de cita", campos: ["nombre", "servicio", "fecha", "franja", "lugar", "saldo"] },
    pago: { nombre: "Pago recibido", campos: ["nombre", "servicio", "valor", "concepto", "saldo", "fecha"] },
    cuidados: { nombre: "Cuidados del procedimiento", campos: ["nombre", "procedimiento"] },
    cumple: { nombre: "Feliz cumpleaños", campos: ["nombre", "regalo"] },
  };
  const ETIQ = { nombre: "Nombre", servicio: "Servicio", fecha: "Fecha", franja: "Hora o franja", lugar: "Lugar", abono: "Abono recibido", saldo: "Saldo pendiente",
    valor: "Valor recibido", concepto: "Concepto", procedimiento: "Procedimiento", regalo: "Regalo de cumpleaños" };
  const DEF = { concepto: "Abono del 50 %", regalo: "15 % de descuento en tu próximo servicio este mes", procedimiento: "Lifting de pestañas" };

  const imgs = {};
  const load = (src) => imgs[src] || (imgs[src] = new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));

  /* Logotipo Orolia dibujado: arco dorado + OROLIA + línea pequeña. (x,y) = esquina superior izquierda, w = ancho. */
  function wordmark(ctx, x, y, w, col, sub) {
    const h = w * .34, fs = w * .25;
    ctx.save();
    ctx.strokeStyle = C.dor; ctx.lineWidth = Math.max(3, w * .022); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x + w * .01, y + h * .3); ctx.quadraticCurveTo(x + w * .1, y + h * .02, x + w * .19, y + h * .22); ctx.stroke();
    ctx.fillStyle = col; ctx.font = `600 ${fs}px ${SERIF}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    try { ctx.letterSpacing = (w * .03) + "px"; } catch (e) {}
    ctx.fillText("OROLIA", x, y + h * .78);
    ctx.font = `500 ${w * .045}px ${SANS}`; ctx.fillStyle = sub || C.dor2; try { ctx.letterSpacing = (w * .012) + "px"; } catch (e) {}
    ctx.fillText("CEJAS · PESTAÑAS · LABIOS", x + w * .1, y + h * 1.02);
    ctx.restore();
  }

  function wrap(ctx, text, maxW) {
    const words = String(text || "").split(/\s+/), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  }
  function arc(ctx, x, y, w, col, lw) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x, y + w * .12); ctx.quadraticCurveTo(x + w / 2, y - w * .22, x + w, y + w * .06); ctx.stroke(); ctx.restore(); }
  function frame(ctx, col) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2; const r = 34, x = 44, y = 44, w = W - 88, h = H - 88; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.stroke(); ctx.restore(); }
  function label(ctx, t, x, y, col, align) { ctx.save(); ctx.font = `500 26px ${SANS}`; ctx.fillStyle = col; ctx.textAlign = align || "left"; ctx.letterSpacing = "6px"; ctx.fillText(t.toUpperCase(), x, y); ctx.restore(); }
  function rows(ctx, list, x, y, w, dark) {
    for (const [k, v] of list) {
      if (!v) continue;
      ctx.font = `400 28px ${SANS}`; ctx.fillStyle = dark ? "#D8C7B3" : C.sua; ctx.textAlign = "left"; ctx.fillText(k, x, y);
      ctx.font = `600 36px ${SERIF}`; ctx.fillStyle = dark ? C.cre : C.esp; ctx.textAlign = "right";
      const lines = wrap(ctx, v, w * .62); lines.forEach((l, i) => ctx.fillText(l, x + w, y + i * 40));
      y += Math.max(1, lines.length) * 40 + 18;
      ctx.strokeStyle = dark ? "rgba(233,220,201,.22)" : "rgba(59,42,32,.14)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y - 30); ctx.lineTo(x + w, y - 26); ctx.stroke();
      y += 8;
    }
    return y;
  }
  function footer(ctx, dark) {
    ctx.save(); ctx.textAlign = "center"; ctx.font = `500 26px ${SANS}`; ctx.fillStyle = dark ? C.dor : C.dor2; ctx.letterSpacing = "4px";
    ctx.fillText("WHATSAPP 321 649 5458 · @OROLIA.MEDELLIN", W / 2, H - 92); ctx.restore();
  }

  async function fonts() {
    await Promise.all([document.fonts.load(`600 80px ${SERIF}`), document.fonts.load(`italic 500 80px ${SERIF}`), document.fonts.load(`500 26px ${SANS}`), document.fonts.load(`400 28px ${SANS}`)]).catch(() => {});
  }

  async function draw(canvas, tipo, d) {
    await fonts();
    const foto = await load("/hero-rostro.jpg");
    const ctx = canvas.getContext("2d"); canvas.width = W; canvas.height = H;
    const nombre = String(d.nombre || "").trim().split(" ")[0] || "";
    const dark = tipo === "pago" || tipo === "cumple";
    ctx.fillStyle = dark ? C.esp : C.cre; ctx.fillRect(0, 0, W, H);

    if (tipo === "confirmacion" || tipo === "recordatorio") {
      const rec = tipo === "recordatorio";
      ctx.save(); ctx.beginPath(); const fx = 610, fy = 150, fw = 380, fh = 500; ctx.roundRect(fx, fy, fw, fh, [190, 190, 24, 24]); ctx.clip();
      if (foto) { const s = Math.max(fw / foto.width, fh / foto.height); ctx.drawImage(foto, fx + (fw - foto.width * s) / 2, fy, foto.width * s, foto.height * s); } else { ctx.fillStyle = C.are; ctx.fill(); }
      ctx.restore(); ctx.strokeStyle = C.dor; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(fx - 14, fy - 14, fw + 28, fh + 28, [204, 204, 32, 32]); ctx.stroke();
      wordmark(ctx, 96, 110, 330, C.esp);
      label(ctx, rec ? "Recordatorio de tu cita" : "Tu cita está confirmada", 96, 300, C.ter);
      ctx.font = `500 86px ${SERIF}`; ctx.fillStyle = C.esp; ctx.textAlign = "left";
      ctx.fillText(nombre ? nombre + "," : "¡Te", 96, 400); ctx.font = `italic 500 86px ${SERIF}`; ctx.fillStyle = C.ter; ctx.fillText(nombre ? "te esperamos" : "esperamos!", 96, 490);
      ctx.font = `400 27px ${SANS}`; ctx.fillStyle = C.sua;
      wrap(ctx, rec ? "Si necesitas cambiarla, avísanos con mínimo 12 horas y usas tu abono para reprogramar. No hacemos devolución de dinero." : "Llevamos el kit y los productos. Ten listo un lugar cómodo para recostarte, con buena luz.", 440).forEach((l, i) => ctx.fillText(l, 96, 545 + i * 36));
      const datos = [["Servicio", d.servicio], ["Fecha", d.fecha], ["Hora", d.franja], ["Lugar", d.lugar], ["Abono recibido", rec ? "" : d.abono], [rec ? "Saldo por pagar ese día" : "Saldo el día de la cita", d.saldo]];
      const by = 700, tope = rec ? 390 : 520, alto = rows(ctx, datos, 140, by + 60, W - 280) - by - 26, z = Math.min(1, tope / alto), bh = alto * z;
      ctx.fillStyle = C.cre; ctx.fillRect(90, by - 6, W - 180, H - by); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(96, by, W - 192, bh, 28); ctx.fill();
      ctx.save(); ctx.translate(W / 2, by); ctx.scale(z, z); ctx.translate(-W / 2, -by); rows(ctx, datos, 140, by + 60, W - 280); ctx.restore();
      if (rec) { ctx.fillStyle = C.esp; ctx.beginPath(); ctx.roundRect(96, by + bh + 26, W - 192, 84, 42); ctx.fill(); ctx.fillStyle = C.cre; ctx.textAlign = "center"; ctx.font = `500 32px ${SANS}`; ctx.fillText("Confirma tu cita en el enlace del mensaje", W / 2, by + bh + 79); }
      footer(ctx, false);
    }

    if (tipo === "pago") {
      frame(ctx, "rgba(201,161,74,.7)");
      wordmark(ctx, (W - 360) / 2, 120, 360, C.cre, C.dor);
      ctx.save(); ctx.translate(W / 2, 400); ctx.strokeStyle = C.dor; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(-30, 2); ctx.lineTo(-8, 26); ctx.lineTo(34, -22); ctx.stroke(); ctx.restore();
      ctx.textAlign = "center"; label(ctx, "Pago recibido", W / 2, 540, C.dor, "center");
      ctx.font = `500 84px ${SERIF}`; ctx.fillStyle = C.cre; ctx.fillText(nombre ? "¡Gracias, " + nombre + "!" : "¡Gracias!", W / 2, 640);
      ctx.font = `600 110px ${SERIF}`; ctx.fillStyle = C.dor; ctx.fillText(d.valor || "", W / 2, 770);
      rows(ctx, [["Concepto", d.concepto], ["Servicio", d.servicio], ["Fecha", d.fecha], ["Saldo pendiente", d.saldo]], 150, 860, W - 300, true);
      ctx.textAlign = "center"; ctx.font = `400 26px ${SANS}`; ctx.fillStyle = "#BFAE99";
      ctx.fillText("Si reprogramas con 12 horas o más, tu abono queda como saldo a favor.", W / 2, H - 140);
      footer(ctx, true);
    }

    if (tipo === "cuidados") {
      frame(ctx, "rgba(201,161,74,.7)");
      ctx.fillStyle = C.are; ctx.beginPath(); ctx.arc(W - 40, 260, 300, 0, Math.PI * 2); ctx.fill();
      wordmark(ctx, 110, 120, 300, C.esp);
      label(ctx, "Cuidados después de tu cita", 110, 320, C.ter);
      ctx.textAlign = "left"; ctx.font = `500 80px ${SERIF}`; ctx.fillStyle = C.esp;
      const proc = d.procedimiento || DEF.procedimiento;
      const tl = wrap(ctx, proc, 820); tl.forEach((l, i) => ctx.fillText(l, 110, 420 + i * 86));
      let y = 420 + tl.length * 86 + 40;
      if (nombre) { ctx.font = `italic 500 46px ${SERIF}`; ctx.fillStyle = C.ter; ctx.fillText(nombre + ", para que te dure más:", 110, y); y += 80; }
      (CUIDADOS[proc] || []).forEach((t, i) => {
        ctx.fillStyle = C.dor; ctx.beginPath(); ctx.arc(130, y - 12, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = C.esp; ctx.textAlign = "center"; ctx.font = `600 28px ${SANS}`; ctx.fillText(String(i + 1), 130, y - 2);
        ctx.textAlign = "left"; ctx.font = `400 34px ${SANS}`; ctx.fillStyle = C.esp;
        const ls = wrap(ctx, t, 760); ls.forEach((l, j) => ctx.fillText(l, 180, y + j * 46)); y += ls.length * 46 + 40;
      });
      ctx.font = `400 26px ${SANS}`; ctx.fillStyle = C.ter; ctx.fillText("¿Ardor, picazón o hinchazón que no mejora en 24 h? Escríbenos y consulta al médico.", 110, H - 160, W - 220);
      footer(ctx, false);
    }

    if (tipo === "cumple") {
      frame(ctx, "rgba(201,161,74,.7)");
      for (let i = 0; i < 60; i++) { const x = (i * 197) % W, y = (i * 331) % (H - 200) + 60; ctx.fillStyle = i % 3 ? "rgba(201,161,74,.55)" : "rgba(247,241,232,.35)"; ctx.beginPath(); ctx.arc(x, y, i % 4 ? 4 : 7, 0, Math.PI * 2); ctx.fill(); }
      wordmark(ctx, (W - 320) / 2, 130, 320, C.cre, C.dor);
      arc(ctx, W / 2 - 160, 380, 320, C.dor, 10);
      ctx.textAlign = "center"; label(ctx, "Hoy celebramos", W / 2, 470, C.dor, "center");
      ctx.font = `italic 500 120px ${SERIF}`; ctx.fillStyle = C.cre; ctx.fillText("¡Feliz", W / 2, 620); ctx.fillText("cumpleaños!", W / 2, 740);
      if (nombre) { ctx.font = `600 90px ${SERIF}`; ctx.fillStyle = C.dor; ctx.fillText(nombre, W / 2, 860); }
      ctx.font = `400 32px ${SANS}`; ctx.fillStyle = "#E9DCC9";
      wrap(ctx, "Gracias por dejarnos ser parte de tu belleza. Tienes un regalo:", 760).forEach((l, i) => ctx.fillText(l, W / 2, 950 + i * 44));
      ctx.fillStyle = C.dor; ctx.beginPath(); ctx.roundRect(150, 1050, W - 300, 120, 60); ctx.fill();
      ctx.fillStyle = C.esp; ctx.font = `600 40px ${SERIF}`; const rl = wrap(ctx, d.regalo || DEF.regalo, W - 380); rl.slice(0, 2).forEach((l, i) => ctx.fillText(l, W / 2, 1100 + i * 42 - (rl.length > 1 ? 18 : -4)));
      footer(ctx, true);
    }
  }

  /* Post de una promo (1080×1350) para Instagram, WhatsApp y la página. d: titulo, descripcion, precio, antes, etiqueta, vigencia. foto: Image opcional. */
  /* "80000" o "80.000" → "$80.000"; un texto como "Desde $12.000" se deja igual. */
  function cop(v) { const t = String(v == null ? "" : v).trim(); if (!t) return ""; if (/^[\d.,\s$]+$/.test(t)) { const n = t.replace(/[^\d]/g, ""); return n ? "$" + n.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : t; } return t; }

  /* Fotos por tipo de servicio (Unsplash, uso libre) y detección por palabras del título y la descripción. */
  const U = (id) => "https://images.unsplash.com/photo-" + id + "?w=1080&q=80&fit=max";
  const FOTOS = {
    depilacion: ["1519415387722-a1c3bbef716c", "1581003250898-36050e78fcd3", "1790244342917-b08f24662dde", "1792679430669-caa0d70a9c52", "1696192410531-dc179772a0e8"].map(U),
    visajismo: ["1729015931011-8326e5a8f242", "1622336889416-8d790ad807d7", "1618322802324-a9185814211d", "1651839633408-3fccd671b832", "1761169563770-c6b8e61eb57a"].map(U),
    laminado: ["1698335107935-e2c8287c4947", "1612864271882-5107e9e3b0ce", "1587910234573-d6fc84743bc8", "1651839633408-3fccd671b832", "1761169563770-c6b8e61eb57a"].map(U),
    pestanas: ["1639629509821-c54cdd984227", "1730226995154-efe9e13db300", "1613057388812-029549dc3d39", "1586479843395-d1603e97c553", "1588892838749-6e03aed62918"].map(U),
    labios: ["1731355771418-f10ab62c9f86", "1598300188904-6287d52746ad", "1746017062285-13c77e29fc25", "1654375078795-7229b6458d25", "1643630661247-2474f10e4f70", "1654374504608-67c4cfe65fca"].map(U),
    microcejas: ["1585885970325-81cba4494c27", "1785860945533-918a531bcdeb", "1731514798247-2d7ecb6fa45a", "1785861485926-93a13556d656", "1792679430669-caa0d70a9c52"].map(U),
    microlabios: ["1785861084191-3600dfc2a6d6", "1654374504608-67c4cfe65fca", "1643630661247-2474f10e4f70", "1654375078795-7229b6458d25", "1586811032606-f8fd4a8f80dd"].map(U),
    remocion: ["1785860945533-918a531bcdeb", "1552693673-1bf958298935", "1713085085470-fba013d67e65", "1571332283201-99c82a8b3046", "1570172619644-dfd03ed5d881"].map(U),
    dermapen: ["1761819920857-7edc5e808fd3", "1713085085470-fba013d67e65", "1733685373369-95bda03f2b40", "1512290923902-8a9f81dc236c", "1552693673-1bf958298935", "1570172619644-dfd03ed5d881"].map(U),
    capilar: ["1785860458107-5be1a99d4188", "1785860333038-5c6dce348544", "1785860420936-b4f8bb4de5e1", "1733685373279-a10ac3f255e7", "1717160675332-1a8d1080ae3d", "1633179963355-44f57f194d54"].map(U),
    facial: ["1761718210055-e83ca7e2c9ad", "1670201203150-bf8771401590", "1761718210089-ba3bb5ccb54f", "1761718209835-c8586b7dcac0", "1731355771317-b2ab72c79124"].map(U),
    dermapenlabios: ["1731355771418-f10ab62c9f86", "1746017062285-13c77e29fc25", "1731355773301-ebbf3457e877", "1598300188904-6287d52746ad", "1654374504608-67c4cfe65fca"].map(U),
    general: ["/hero-rostro.jpg", U("1728727217834-b190862837a3"), U("1615652431553-6e2a40ff06cb"), U("1616394584738-fc6e612e71b9"), U("1596755389378-c31d21fd1273")],
  };
  const TIPOS = { depilacion: "Cejas: depilación con hilo o cera", visajismo: "Cejas: visajismo y diseño", laminado: "Cejas: laminado", pestanas: "Pestañas: lifting tradicional y coreano", labios: "Labios: Hidralips",
    microcejas: "Micropigmentación de cejas", microlabios: "Micropigmentación de labios", remocion: "Remoción química", dermapen: "Dermapen en la cara", dermapenlabios: "Dermapen en los labios", capilar: "Dermapen capilar (Dermahair)", facial: "Depilación facial con cera", general: "General Orolia" };
  function tipoDe(texto) {
    const t = String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const ceja = /ceja|brow/.test(t), labio = /labio|boca|lip/.test(t);
    if (/remocion|remover|despigment|quimic/.test(t)) return "remocion";
    if (/capilar|cabello|cuero cabellud|dermahair|caida|alopecia|peine/.test(t)) return "capilar";
    if (/micropigment|microblad|micro de|microsombr|pigmentacion|lip blush/.test(t)) return labio ? "microlabios" : "microcejas";
    if (/dermapen|microneedl/.test(t) && labio) return "dermapenlabios";
    if (/hidralip/.test(t) || labio) return "labios";
    if (/pestan|lifting|lash|coreano/.test(t)) return "pestanas";
    if (/laminad/.test(t)) return "laminado";
    if (/visaj/.test(t)) return "visajismo";
    if (ceja && /hilo|cera|depila/.test(t)) return "depilacion";
    if (ceja && /diseno|henna|microneedl/.test(t)) return "visajismo";
    if (ceja) return "depilacion";
    if (/dermapen|microneedl|facial|piel|hidrataci|peeling|limpieza/.test(t) && !/cera|bozo|menton|depila/.test(t)) return "dermapen";
    if (/cera|bozo|menton|depila|patilla/.test(t)) return "facial";
    return "general";
  }
  const loadCors = (src) => imgs["c:" + src] || (imgs["c:" + src] = new Promise((ok) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));

  async function promo(canvas, d, foto) {
    await fonts();
    d = Object.assign({}, d, { precio: cop(d.precio), antes: cop(d.antes) });
    if (typeof foto === "string") foto = await loadCors(foto);
    if (!foto) foto = await load("/hero-rostro.jpg");
    const ctx = canvas.getContext("2d"); canvas.width = W; canvas.height = H;
    ctx.fillStyle = C.esp; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i++) { const x = (i * 211) % W, y = (i * 347) % H; ctx.fillStyle = i % 3 ? "rgba(201,161,74,.35)" : "rgba(247,241,232,.18)"; ctx.beginPath(); ctx.arc(x, y, i % 4 ? 3 : 6, 0, Math.PI * 2); ctx.fill(); }
    frame(ctx, "rgba(201,161,74,.6)");
    wordmark(ctx, (W - 280) / 2, 70, 280, C.cre, C.dor);
    const fx = 220, fy = 200, fw = 640, fh = 500;
    ctx.save(); ctx.beginPath(); ctx.roundRect(fx, fy, fw, fh, [320, 320, 26, 26]); ctx.clip();
    if (foto) { const s = Math.max(fw / foto.width, fh / foto.height); ctx.drawImage(foto, fx + (fw - foto.width * s) / 2, fy + (fh - foto.height * s) * .2, foto.width * s, foto.height * s); } else { ctx.fillStyle = C.are; ctx.fill(); }
    ctx.restore(); ctx.strokeStyle = C.dor; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(fx - 14, fy - 14, fw + 28, fh + 28, [334, 334, 36, 36]); ctx.stroke();
    let y = fy + fh + 14;
    const tag = String(d.etiqueta || "Promoción").toUpperCase();
    ctx.font = `600 26px ${SANS}`; try { ctx.letterSpacing = "5px"; } catch (e) {}
    const tw = ctx.measureText(tag).width + 56;
    ctx.fillStyle = C.dor; ctx.beginPath(); ctx.roundRect((W - tw) / 2, y - 26, tw, 56, 28); ctx.fill();
    ctx.fillStyle = C.esp; ctx.textAlign = "center"; ctx.fillText(tag, W / 2 + 2, y + 11); try { ctx.letterSpacing = "0px"; } catch (e) {}
    y += 128;
    let fs = 84, tl;
    do { ctx.font = `600 ${fs}px ${SERIF}`; tl = wrap(ctx, d.titulo || "Promo Orolia", 900); fs -= 6; } while (tl.length > 2 && fs > 50);
    ctx.fillStyle = C.cre; tl.slice(0, 2).forEach((l, i) => ctx.fillText(l, W / 2, y + i * (fs + 4)));
    y += Math.min(2, tl.length) * (fs + 4) + 4;
    if (d.descripcion) {
      ctx.font = `400 30px ${SANS}`; ctx.fillStyle = "#D8C7B3";
      const dl = wrap(ctx, d.descripcion, 860).slice(0, 3); dl.forEach((l, i) => ctx.fillText(l, W / 2, y + i * 40)); y += dl.length * 40 + 20;
    }
    if (d.precio) {
      ctx.font = `500 92px ${SANS}`; const pw = ctx.measureText(d.precio).width;
      let aw = 0; if (d.antes) { ctx.font = `400 38px ${SANS}`; aw = ctx.measureText(d.antes).width + 28; }
      const x0 = (W - pw - aw) / 2; ctx.textAlign = "left";
      ctx.font = `500 92px ${SANS}`; ctx.fillStyle = C.dor; ctx.fillText(d.precio, x0, y + 70);
      if (d.antes) { ctx.font = `400 38px ${SANS}`; ctx.fillStyle = "#BFAE99"; const ax = x0 + pw + 28; ctx.fillText(d.antes, ax, y + 66); ctx.strokeStyle = "#BFAE99"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ax - 4, y + 54); ctx.lineTo(ax + aw - 24, y + 54); ctx.stroke(); }
      ctx.textAlign = "center"; y += 104;
    }
    if (d.vigencia) { ctx.font = `500 26px ${SANS}`; ctx.fillStyle = "#BFAE99"; try { ctx.letterSpacing = "3px"; } catch (e) {} ctx.fillText(("Válida hasta " + String(d.vigencia).split("-").reverse().join("/")).toUpperCase(), W / 2, Math.min(y + 30, H - 150)); try { ctx.letterSpacing = "0px"; } catch (e) {} }
    footer(ctx, true);
  }

  /* Campaña de expectativa (1080×1350). d: etapa ("intriga" | "pronto" | "llego"), servicio, frase, fecha. */
  const ETAPAS = { intriga: "1 · Intriga (sin decir qué es)", pronto: "2 · Muy pronto (se revela el servicio)", llego: "3 · ¡Ya llegó! (lanzamiento)" };
  async function expectativa(canvas, d, foto) {
    await fonts();
    if (typeof foto === "string") foto = await loadCors(foto);
    if (!foto) foto = await load("/hero-rostro.jpg");
    const et = d.etapa || "pronto", ctx = canvas.getContext("2d"); canvas.width = W; canvas.height = H;
    ctx.fillStyle = C.esp; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { const x = (i * 211) % W, y = (i * 347) % H; ctx.fillStyle = i % 3 ? "rgba(201,161,74,.45)" : "rgba(247,241,232,.22)"; ctx.beginPath(); ctx.arc(x, y, i % 5 ? 3 : 7, 0, Math.PI * 2); ctx.fill(); }
    frame(ctx, "rgba(201,161,74,.6)");
    wordmark(ctx, (W - 280) / 2, 70, 280, C.cre, C.dor);
    const fx = 220, fy = 200, fw = 640, fh = 500;
    ctx.save(); ctx.beginPath(); ctx.roundRect(fx, fy, fw, fh, [320, 320, 26, 26]); ctx.clip();
    if (foto) { if (et === "intriga") ctx.filter = "blur(22px) brightness(.8)"; const s = Math.max(fw / foto.width, fh / foto.height) * (et === "intriga" ? 1.15 : 1); ctx.drawImage(foto, fx + (fw - foto.width * s) / 2, fy + (fh - foto.height * s) * .2, foto.width * s, foto.height * s); ctx.filter = "none"; }
    if (et === "intriga") { ctx.fillStyle = "rgba(59,42,32,.35)"; ctx.fillRect(fx, fy, fw, fh); ctx.fillStyle = C.cre; ctx.textAlign = "center"; ctx.font = `600 220px ${SERIF}`; ctx.fillText("?", W / 2, fy + fh / 2 + 78); }
    ctx.restore(); ctx.strokeStyle = C.dor; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(fx - 14, fy - 14, fw + 28, fh + 28, [334, 334, 36, 36]); ctx.stroke();
    let y = fy + fh + 14;
    const tag = et === "intriga" ? "ALGO NUEVO" : et === "pronto" ? "MUY PRONTO" : "¡YA LLEGÓ!";
    ctx.font = `600 28px ${SANS}`; try { ctx.letterSpacing = "6px"; } catch (e) {}
    const tw = ctx.measureText(tag).width + 60;
    ctx.fillStyle = C.dor; ctx.beginPath(); ctx.roundRect((W - tw) / 2, y - 28, tw, 60, 30); ctx.fill();
    ctx.fillStyle = C.esp; ctx.textAlign = "center"; ctx.fillText(tag, W / 2 + 3, y + 12); try { ctx.letterSpacing = "0px"; } catch (e) {}
    y += 132;
    const titulo = et === "intriga" ? "Algo nuevo llega a Orolia" : (d.servicio || "Nuevo servicio");
    let fs = 82, tl; do { ctx.font = `600 ${fs}px ${SERIF}`; tl = wrap(ctx, titulo, 900); fs -= 6; } while (tl.length > 2 && fs > 50);
    ctx.fillStyle = C.cre; tl.slice(0, 2).forEach((l, i) => ctx.fillText(l, W / 2, y + i * (fs + 4))); y += Math.min(2, tl.length) * (fs + 4) + 6;
    const frase = d.frase || (et === "intriga" ? "Estoy preparando una sorpresa para ti. ¿Adivinas qué es?" : et === "pronto" ? "Me estoy certificando para traerte lo mejor. Sé de las primeras en saberlo." : "Ya puedes agendar tu valoración. Cupos limitados de lanzamiento.");
    ctx.font = `italic 500 40px ${SERIF}`; ctx.fillStyle = "#E9DCC9";
    const fl = wrap(ctx, frase, 860).slice(0, 3); fl.forEach((l, i) => ctx.fillText(l, W / 2, y + i * 48)); y += fl.length * 48 + 22;
    const cta = et === "llego" ? "AGENDA AL WHATSAPP 321 649 5458" : "ÚNETE AL CLUB OROLIA Y ENTÉRATE PRIMERO";
    ctx.font = `500 26px ${SANS}`; ctx.fillStyle = C.dor; try { ctx.letterSpacing = "3px"; } catch (e) {} ctx.fillText(d.fecha ? String(d.fecha).toUpperCase() : cta, W / 2, Math.min(y + 10, H - 150)); try { ctx.letterSpacing = "0px"; } catch (e) {}
    footer(ctx, true);
  }

  /* PNG del logotipo para encabezados de Excel */
  async function logoPNG() {
    await fonts();
    const c = document.createElement("canvas"); c.width = 600; c.height = 207; const x = c.getContext("2d");
    x.fillStyle = C.cre; x.fillRect(0, 0, c.width, c.height); wordmark(x, 20, 10, 560, C.esp);
    return c.toDataURL("image/png");
  }

  function texto(tipo, d) {
    const n = String(d.nombre || "").trim().split(" ")[0];
    if (tipo === "confirmacion") return `Hola ${n}. Tu cita en Orolia está confirmada.\n\n${d.servicio || ""}\n${d.fecha || ""} · ${d.franja || ""}\n${d.lugar || ""}\n\nAbono recibido: ${d.abono || "-"}\nSaldo el día de la cita: ${d.saldo || "-"}\n\nTen listo un lugar cómodo donde puedas recostarte (cama, sofá o silla reclinable), con buena luz y cerca de un tomacorriente; por ahora no llevamos camilla. ¡Te esperamos!`;
    if (tipo === "recordatorio") return `Hola ${n}. Te escribe Diana de Orolia para recordarte tu cita: ${d.fecha || ""}${d.franja ? ", " + d.franja : ""}. ¿Me confirmas, por favor?`;
    if (tipo === "pago") return `Hola ${n}. Recibimos tu pago de ${d.valor || ""} (${d.concepto || ""}) por ${d.servicio || "tu servicio"}. ¡Gracias!${d.saldo ? "\nSaldo pendiente: " + d.saldo : ""}\n\nRecuerda: si reprogramas con 12 horas o más, tu abono queda como saldo a favor.`;
    if (tipo === "cuidados") return `Hola ${n}. Estos son tus cuidados después de ${d.procedimiento || ""}:\n\n` + (CUIDADOS[d.procedimiento] || []).map((t, i) => `${i + 1}. ${t}`).join("\n") + `\n\nTodos nuestros productos tienen registro INVIMA, pero cada persona es diferente: si notas alguna reacción, escríbenos.`;
    if (tipo === "cumple") return `¡Feliz cumpleaños, ${n}! Gracias por dejarnos ser parte de tu belleza. Tu regalo: ${d.regalo || DEF.regalo}. Agenda respondiendo este mensaje.`;
    return "";
  }

  window.OroliaMensajes = { PLANTILLAS, ETIQ, DEF, CUIDADOS, draw, texto, wordmark, logoPNG, fonts, promo, load, cop, FOTOS, TIPOS, tipoDe, loadCors, expectativa, ETAPAS };
})();
