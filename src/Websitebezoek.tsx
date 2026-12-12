import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { errText, supabase } from "./supabase";

// Tabblad Websitebezoek: onze eigen bezoekersteller en heatmap voor www.nestmundo.com
// (in plaats van Google Analytics en Hotjar). De website meet zonder cookies, zonder IP-adres en zonder ID
// (assets/meting.js in de website-repo); de database (migratie website_bezoeken in de app-repo) geeft hier
// alleen opgetelde cijfers en klikposities terug.

const SITE = "https://www.nestmundo.com";

interface Teller { sleutel: string; bezoeken: number }
interface Pagina { pad: string; weergaven: number; binnenkomst: number; duur_s: number; scroll_pct: number }
interface Stat {
  dagen: number; van: string; tot: string;
  totaal: { weergaven: number; bezoeken: number; duur_s: number; scroll_pct: number; klikken: number };
  per_dag: { dag: string; weergaven: number; bezoeken: number }[];
  paginas: Pagina[]; verwijzers: Teller[]; bronnen: Teller[]; apparaten: Teller[]; talen: Teller[]; tijdzones: Teller[];
}
interface Heat {
  weergaven: number; breedte: number | null; hoogte: number | null;
  scroll: { pct: number; aandeel: number }[];
  klikken: [number, number][];
  doelen: { doel: string; klikken: number }[];
}
type Apparaat = "telefoon" | "tablet" | "computer";

const n = (v: number) => v.toLocaleString("nl-NL");
const datum = (s: string) => new Date(s).toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
const duur = (s: number) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60 ? `${s % 60} sec` : ""}`.trim());
const APPARAAT: Record<string, string> = { telefoon: "📱 Telefoon", tablet: "📲 Tablet", computer: "💻 Computer" };
const STANDAARD_BREEDTE: Record<Apparaat, number> = { telefoon: 390, tablet: 820, computer: 1280 };
// Zo breed tonen we de pagina hoogstens in Beheer, zodat een telefoonpagina niet eindeloos lang wordt
const MAX_TOON: Record<Apparaat, number> = { telefoon: 320, tablet: 560, computer: 1100 };
const TAAL: Record<string, string> = { nl: "Nederlands", en: "Engels", es: "Spaans", de: "Duits", "": "Onbekend" };

// Tijdzone naar land: grof, maar genoeg om te zien of iemand in Nederland, België of Spanje zit.
const TZ_LAND: Record<string, string> = {
  "Europe/Amsterdam": "Nederland", "Europe/Brussels": "België", "Europe/Madrid": "Spanje", "Atlantic/Canary": "Spanje (Canarische Eilanden)",
  "Africa/Ceuta": "Spanje (Ceuta)", "Europe/Berlin": "Duitsland", "Europe/London": "Verenigd Koninkrijk", "Europe/Paris": "Frankrijk",
  "Europe/Lisbon": "Portugal", "Europe/Luxembourg": "Luxemburg", "Europe/Zurich": "Zwitserland", "Europe/Vienna": "Oostenrijk",
  "Europe/Rome": "Italië", "Europe/Dublin": "Ierland", "America/Curacao": "Curaçao", "America/Aruba": "Aruba", "America/Paramaribo": "Suriname",
};
const tzNaam = (tz: string) => (tz ? TZ_LAND[tz] ?? tz.split("/").pop()!.replace(/_/g, " ") : "Onbekend");

function Staven({ rijen }: { rijen: { label: string; waarde: number }[] }) {
  const max = Math.max(1, ...rijen.map((r) => r.waarde));
  return (
    <div className="staven" role="img" aria-label={rijen.map((r) => `${r.label}: ${r.waarde}`).join(", ")}>
      {rijen.map((r, i) => (
        <div className="staaf" key={i}>
          <span className="staaf-getal">{r.waarde || ""}</span>
          <span className="staaf-balk" style={{ height: `${(r.waarde / max) * 100}%` }} />
          <span className="staaf-label">{r.label}</span>
        </div>
      ))}
    </div>
  );
}

function perPeriode(rijen: Stat["per_dag"], dagen: number) {
  if (dagen <= 14) return rijen.map((r) => ({ label: datum(r.dag), ...r }));
  const weken = new Map<string, { weergaven: number; bezoeken: number }>();
  for (const r of rijen) {
    const d = new Date(r.dag);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const k = d.toISOString().slice(0, 10);
    const w = weken.get(k) ?? { weergaven: 0, bezoeken: 0 };
    w.weergaven += r.weergaven; w.bezoeken += r.bezoeken;
    weken.set(k, w);
  }
  return [...weken.entries()].sort().map(([k, w]) => ({ label: datum(k), ...w }));
}

function Lijst({ kop, rijen, naam, totaal }: { kop: string; rijen: Teller[]; naam: (s: string) => string; totaal: number }) {
  if (rijen.length === 0) return null;
  return (
    <table className="stack">
      <thead><tr><th>{kop}</th><th>Aantal</th><th>Aandeel</th></tr></thead>
      <tbody>{rijen.map((r) => (
        <tr key={r.sleutel}>
          <td className="kop">{naam(r.sleutel)}</td>
          <td data-label="Aantal">{n(r.bezoeken)}</td>
          <td data-label="Aandeel">{totaal ? Math.round((100 * r.bezoeken) / totaal) : 0}%</td>
        </tr>
      ))}</tbody>
    </table>
  );
}

// Kleuren van koud (blauw) naar heet (rood) voor de heatmap
function kleur(a: number): [number, number, number] {
  const stops: [number, [number, number, number]][] = [[0, [0, 80, 255]], [0.35, [0, 220, 120]], [0.6, [255, 230, 0]], [1, [240, 30, 30]]];
  for (let i = 1; i < stops.length; i++) {
    const [p1, c1] = stops[i];
    const [p0, c0] = stops[i - 1];
    if (a <= p1) {
      const f = (a - p0) / (p1 - p0);
      return [0, 1, 2].map((j) => Math.round(c0[j] + (c1[j] - c0[j]) * f)) as [number, number, number];
    }
  }
  return stops[stops.length - 1][1];
}

function tekenHeat(canvas: HTMLCanvasElement, punten: [number, number][], straal: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  if (!punten.length || !w || !h) return;
  // Eerst alleen dichtheid (zwart met doorzichtigheid), daarna inkleuren.
  ctx.globalCompositeOperation = "source-over";
  const sterkte = Math.max(0.08, Math.min(0.5, 6 / Math.sqrt(punten.length)));
  for (const [x, y] of punten) {
    const px = (x / 1000) * w, py = (y / 1000) * h;
    const g = ctx.createRadialGradient(px, py, 0, px, py, straal);
    g.addColorStop(0, `rgba(0,0,0,${sterkte})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(px - straal, py - straal, straal * 2, straal * 2);
  }
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    if (a === 0) continue;
    const [r, g, b] = kleur(a);
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = Math.round(Math.min(1, a * 1.6 + 0.15) * 200);
  }
  ctx.putImageData(img, 0, 0);
}

function Heatmap({ paginas, dagen }: { paginas: Pagina[]; dagen: number }) {
  const [pad, setPad] = useState(paginas[0]?.pad ?? "/");
  const [apparaat, setApparaat] = useState<Apparaat>("telefoon");
  const [heat, setHeat] = useState<Heat | null>(null);
  const [fout, setFout] = useState("");
  const [laden, setLaden] = useState(true);
  const [ruimte, setRuimte] = useState(0);
  const vak = useRef<HTMLDivElement>(null);
  const doek = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!paginas.some((p) => p.pad === pad) && paginas[0]) setPad(paginas[0].pad);
  }, [paginas, pad]);

  useEffect(() => {
    setLaden(true); setFout("");
    supabase.rpc("admin_website_heatmap", { p_pad: pad, p_apparaat: apparaat, p_dagen: dagen }).then(({ data, error }) => {
      setLaden(false);
      if (error) { setFout(errText(error)); setHeat(null); return; }
      setHeat(data as Heat);
    });
  }, [pad, apparaat, dagen]);

  useLayoutEffect(() => {
    const el = vak.current;
    if (!el) return;
    const meet = () => setRuimte(el.clientWidth);
    meet();
    const ro = new ResizeObserver(meet);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const breedte = heat?.breedte ?? STANDAARD_BREEDTE[apparaat];
  const hoogte = Math.min(30000, heat?.hoogte ?? 3000);
  const schaal = ruimte ? Math.min(1, Math.min(ruimte, MAX_TOON[apparaat]) / breedte) : 0;
  const cw = Math.round(breedte * schaal), ch = Math.round(hoogte * schaal);

  useEffect(() => {
    const c = doek.current;
    if (!c || !heat || !schaal) return;
    c.width = cw; c.height = Math.min(ch, 16000);
    tekenHeat(c, heat.klikken, Math.max(10, 28 * schaal));
  }, [heat, cw, ch, schaal]);

  return (
    <section className="card">
      <h2>Heatmap: waar klikken en scrollen bezoekers?</h2>
      <div className="row groepkeuze">
        <label>Pagina{" "}
          <select value={pad} onChange={(e) => setPad(e.target.value)}>
            {paginas.map((p) => <option key={p.pad} value={p.pad}>{p.pad} ({n(p.weergaven)})</option>)}
          </select>
        </label>
      </div>
      <div className="row groepkeuze" role="group" aria-label="Apparaat">
        {(["telefoon", "tablet", "computer"] as const).map((a) => (
          <button key={a} className={`chip ${apparaat === a ? "on" : ""}`} aria-pressed={apparaat === a} onClick={() => setApparaat(a)}>
            {APPARAAT[a]}
          </button>
        ))}
      </div>
      {laden && <p className="muted">Heatmap laden…</p>}
      {fout && <p className="muted">{fout}</p>}
      {heat && !laden && (
        <p className="muted">
          {n(heat.weergaven)} keer bekeken op een {apparaat}, {n(heat.klikken.length)} klikken.
          {heat.weergaven < 20 && " Nog weinig bezoeken: het beeld wordt betrouwbaarder naarmate er meer bezoekers zijn."}
        </p>
      )}
      {heat && heat.doelen.length > 0 && <>
        <h3>Meest aangeklikt</h3>
        <table className="stack">
          <thead><tr><th>Knop of link</th><th>Klikken</th></tr></thead>
          <tbody>{heat.doelen.map((d) => (
            <tr key={d.doel}><td className="kop">{d.doel.replace(/^a /, "🔗 ").replace(/^button /, "🔘 ")}</td><td data-label="Klikken">{n(d.klikken)}</td></tr>
          ))}</tbody>
        </table>
      </>}
      <p className="muted">Rood = veel klikken, blauw = weinig. Rechts zie je welk deel van de bezoekers tot die hoogte scrolde.
        De pagina hieronder is de huidige versie; is hij sinds de klikken veranderd, dan kunnen de vlekken iets verschoven zijn.</p>
      <div ref={vak}>
      <div className="heatmap-vak" style={{ width: cw || undefined, height: ch || undefined }}>
        {schaal > 0 && <>
          <iframe
            title={`Voorbeeld van ${pad}`}
            src={`${SITE}${pad}`}
            className="heatmap-pagina"
            style={{ width: breedte, height: hoogte, transform: `scale(${schaal})` }}
            sandbox="allow-scripts allow-same-origin"
            tabIndex={-1}
            loading="lazy"
          />
          <canvas ref={doek} className="heatmap-doek" style={{ width: cw, height: ch }} />
          {heat?.scroll.filter((s) => s.pct > 0 && s.pct < 100).map((s) => (
            <div key={s.pct} className="heatmap-lijn" style={{ top: (s.pct / 100) * ch }}>
              <span>{s.aandeel}% komt hier</span>
            </div>
          ))}
        </>}
      </div>
      </div>
    </section>
  );
}

export default function Websitebezoek() {
  const [dagen, setDagen] = useState(28);
  const [st, setSt] = useState<Stat | null>(null);
  const [fout, setFout] = useState("");
  const [meer, setMeer] = useState(false);

  useEffect(() => {
    setFout("");
    supabase.rpc("admin_website_statistiek", { p_dagen: dagen }).then(({ data, error }) => {
      if (error) {
        setFout(/admin_website_statistiek|could not find/i.test(error.message)
          ? "De bezoekersteller staat nog niet in de database. Dit lost zich vanzelf op zodra de app-update live staat."
          : errText(error));
        return;
      }
      setSt(data as Stat);
    });
  }, [dagen]);

  const periode = st ? perPeriode(st.per_dag, st.dagen) : [];
  const t = st?.totaal;

  return (
    <div className="statistieken">
      <p className="muted">Onze eigen bezoekersteller voor www.nestmundo.com, zonder Google Analytics of Hotjar.
        Geen cookies, geen IP-adressen en geen bezoekers-ID: we kunnen niemand herkennen of volgen.
        Daardoor tellen we bezoeken, niet unieke personen. Wie "niet volgen" aan heeft in de browser, tellen we niet.</p>
      <div className="row groepkeuze" role="group" aria-label="Periode">
        {[7, 28, 90, 365].map((d) => (
          <button key={d} className={`chip ${dagen === d ? "on" : ""}`} aria-pressed={dagen === d} onClick={() => setDagen(d)}>
            {d === 365 ? "1 jaar" : `${d} dagen`}
          </button>
        ))}
      </div>
      {fout && <div className="error">{fout}</div>}
      {!st && !fout && <p className="muted">Bezoekerscijfers laden…</p>}
      {st && t && <>
        <section className="card">
          <h2>Bezoekers</h2>
          <p className="muted">{datum(st.van)} t/m {datum(st.tot)}. Cijfers zijn direct bijgewerkt.</p>
          <div className="stats">
            <div className="stat"><b>{n(t.bezoeken)}</b>Bezoeken<div className="muted">binnengekomen van buiten de site</div></div>
            <div className="stat"><b>{n(t.weergaven)}</b>Paginaweergaven</div>
            <div className="stat"><b>{t.bezoeken ? (t.weergaven / t.bezoeken).toLocaleString("nl-NL", { maximumFractionDigits: 1 }) : "–"}</b>Pagina's per bezoek<div className="muted">gemiddeld, bij benadering</div></div>
            <div className="stat"><b>{duur(t.duur_s)}</b>Tijd op een pagina<div className="muted">mediaan, alleen zichtbare tijd</div></div>
            <div className="stat"><b>{t.scroll_pct}%</b>Gescrold<div className="muted">gemiddeld deel van de pagina gezien</div></div>
          </div>
          {periode.length > 0 && <>
            <h3>Bezoeken per {st.dagen <= 14 ? "dag" : "week"}</h3>
            <Staven rijen={periode.map((p) => ({ label: p.label, waarde: p.bezoeken }))} />
            <h3>Paginaweergaven per {st.dagen <= 14 ? "dag" : "week"}</h3>
            <Staven rijen={periode.map((p) => ({ label: p.label, waarde: p.weergaven }))} />
          </>}
          <h3>Pagina's</h3>
          {st.paginas.length === 0
            ? <p className="muted">Nog geen bezoeken gemeten in deze periode.</p>
            : <table className="stack">
                <thead><tr><th>Pagina</th><th>Weergaven</th><th>Binnenkomst</th><th>Tijd</th><th>Gescrold</th></tr></thead>
                <tbody>{(meer ? st.paginas : st.paginas.slice(0, 10)).map((p) => (
                  <tr key={p.pad}>
                    <td className="kop"><a href={`${SITE}${p.pad}`} target="_blank" rel="noreferrer">{p.pad}</a></td>
                    <td data-label="Weergaven">{n(p.weergaven)}</td>
                    <td data-label="Binnenkomst">{n(p.binnenkomst)}</td>
                    <td data-label="Tijd">{duur(p.duur_s)}</td>
                    <td data-label="Gescrold">{p.scroll_pct}%</td>
                  </tr>
                ))}</tbody>
              </table>}
          {st.paginas.length > 10 && (
            <button className="chip" onClick={() => setMeer(!meer)}>{meer ? "Minder tonen" : `Alle ${st.paginas.length} tonen`}</button>
          )}
          <p className="muted">"Binnenkomst" = de eerste pagina van een bezoek.</p>
          <h3>Waar komen bezoekers vandaan?</h3>
          <Lijst kop="Website" rijen={st.verwijzers} totaal={t.bezoeken} naam={(s) => s || "Direct (getypt, bladwijzer of app)"} />
          <Lijst kop="Campagne (?utm_source of ?ref)" rijen={st.bronnen} totaal={t.bezoeken} naam={(s) => s} />
          <h3>Regio, apparaat en taal</h3>
          <Lijst kop="Regio (via tijdzone)" rijen={st.tijdzones} totaal={t.bezoeken} naam={tzNaam} />
          <Lijst kop="Apparaat" rijen={st.apparaten} totaal={t.weergaven} naam={(s) => APPARAAT[s] ?? s} />
          <Lijst kop="Taal van de pagina" rijen={st.talen} totaal={t.weergaven} naam={(s) => TAAL[s] ?? s} />
        </section>
        {st.paginas.length > 0 && <Heatmap paginas={st.paginas} dagen={st.dagen} />}
      </>}
    </div>
  );
}
