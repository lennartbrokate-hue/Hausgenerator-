# Prüfung der Aufteilung im Browser: zu kleine Tippflächen, zu kleine Schrift in Feldern, abgeschnittene Beschriftungen, Breite der Seite.
LAGE = """() => {
  const da = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && !e.closest('[hidden]') && (!e.closest('details:not([open])') || e.matches('summary')); };
  const klein = [], schrift = [], ab = [];
  for (const e of document.querySelectorAll('button, summary, label.haken, nav label, nav a, .input, .wert')) { if (!da(e) || e.disabled) continue; const r = e.getBoundingClientRect(); if (r.height < 39.5) klein.push((e.id || e.className || e.textContent.trim().slice(0, 18)) + ' ' + Math.round(r.height)); }
  for (const e of document.querySelectorAll('input[type=text]')) if (da(e) && parseFloat(getComputedStyle(e).fontSize) < 16) schrift.push(e.id || e.getAttribute('aria-label'));
  for (const e of document.querySelectorAll('.opt span, .btn, .seg button, .fach')) if (da(e) && e.scrollWidth > e.clientWidth + 1) ab.push(e.textContent.trim().slice(0, 24));
  const f = document.querySelector('.leiste-fuss').getBoundingClientRect(), b = document.querySelector('.buehne').getBoundingClientRect();
  return { sw: document.scrollingElement.scrollWidth, iw: innerWidth, ih: innerHeight, klein, schrift, ab, fuss: f.bottom, bh: b.height, bw: b.width };
}"""
