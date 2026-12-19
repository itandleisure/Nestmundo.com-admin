import { useEffect, useState } from "react";
import { errText, supabase } from "./supabase";
import Statistieken from "./Statistieken";
import FotosControle, { ControleKaart, telControle } from "./FotosControle";
import Coaches, { telOpenCoaches } from "./Coaches";
import NietBegonnen, { telNietBegonnen } from "./NietBegonnen";
import Testgezinnen, { telNieuweTestgezinnen } from "./Testgezinnen";
import Werkgevers, { telNieuweOffertes } from "./Werkgevers";
import Aanbrengers, { telNieuweAanmeldingen } from "./Aanbrengers";
import Partners from "./Partners";
import Websitebezoek from "./Websitebezoek";
import TaalcontroleBeheer from "./TaalcontroleBeheer";

interface Overview {
  families: number; families_onboarded: number; families_new_7d: number; members_by_role: Record<string, number>;
  active_1d: number; active_7d: number; active_30d: number; learn_sessions_7d: number; tickets_open: number; tickets_answered: number;
}
interface FamilyRow {
  id: string; name: string; language: string; learn_language: string | null; created_at: string; onboarded_at: string | null;
  owner_email: string | null; parents: number; children: number; grandparents: number; last_seen_at: string | null;
}
interface TicketRow {
  id: string; subject: string; status: string; created_at: string; updated_at: string; family_name: string | null;
  requester_email: string | null; messages: number;
  // Keuzes uit de hulpvraag van de app (stap voor stap) en de voornamen van de kinderen waar het over gaat.
  details?: TicketDetails | null; profielnamen?: string[] | null;
}
interface TicketDetails {
  onderdeel?: string; soort?: string; wat?: string; wie?: string; profielen?: string[]; toestel_soort?: string;
  toestel?: Record<string, string>;
}
const ONDERDEEL: Record<string, string> = {
  spelen: "🎮 Spelletjes", leren: "📚 Leren", filmpjes: "📺 Filmpjes", profielen: "👤 Profielen en inloggen",
  speeltijd: "⏱️ Speeltijd en stickers", klusjes: "🧹 Klusjes", uitjes: "🗺️ Uitjes en kaart", tablet: "📱 Tablet en app",
  abonnement: "⭐ Abonnement en betalen", anders: "💬 Iets anders",
};
const SOORT: Record<string, string> = {
  foutmelding: "⚠️ Foutmelding", werkt_niet: "🐞 Werkt niet / doet iets vreemds", ziet_er_raar_uit: "🎨 Ziet er niet goed uit",
  niveau: "📈 Te moeilijk of te makkelijk", vraag: "❓ Vraag", idee: "💡 Idee of wens",
};
const TOESTEL: Record<string, string> = { dit: "telefoon van de ouder", tablet: "tablet van de kinderen", ander: "ander toestel" };
function wieTekst(t: TicketRow): string | null {
  const w = t.details?.wie;
  if (w === "kinderen") return t.profielnamen?.join(", ") || "kinderen (profiel bestaat niet meer)";
  return w === "alle" ? "alle kinderen" : w === "ouder" ? "de ouder zelf" : w === "onbekend" ? "weet niet" : null;
}
/** De keuzes als labels, voor in de lijst en bovenaan een ticket. */
function TicketLabels({ t }: { t: TicketRow }) {
  const d = t.details;
  if (!d) return null;
  const wie = wieTekst(t);
  return <span className="row" style={{ flexWrap: "wrap", gap: ".3rem" }}>
    {d.onderdeel && <span className="chip">{ONDERDEEL[d.onderdeel] ?? d.onderdeel}</span>}
    {d.wat && d.wat !== "onbekend" && <span className="chip">{d.wat}</span>}
    {d.soort && <span className="chip on">{SOORT[d.soort] ?? d.soort}</span>}
    {wie && <span className="chip">👥 {wie}</span>}
  </span>;
}
interface Msg { id: string; body: string; from_staff: boolean; created_at: string }

const d = (s: string | null) => (s ? new Date(s).toLocaleDateString("nl-NL") : "–");
const STATUS: Record<string, string> = { open: "Open", answered: "Beantwoord", closed: "Gesloten" };

export default function Dashboard() {
  const [tab, setTab] = useState<"overzicht" | "statistieken" | "website" | "gezinnen" | "testgezinnen" | "werkgevers" | "aanbrengers" | "nietbegonnen" | "tickets" | "controle" | "fotos" | "reacties" | "gidsvragen" | "prikbord" | "bedrijven" | "plekken" | "uitjesfotos" | "coaches" | "taalcontrole">(() => {
    const t = new URLSearchParams(location.search).get("tab");
    return t === "testgezinnen" || t === "werkgevers" || t === "aanbrengers" || t === "statistieken" || t === "website" || t === "taalcontrole" ? t : "overzicht";
  });
  const [controle, setControle] = useState(0);
  const [coaches, setCoaches] = useState(0);
  const [nietBegonnen, setNietBegonnen] = useState(0);
  const [testgezinnen, setTestgezinnen] = useState(0);
  const [offertes, setOffertes] = useState(0);
  const [partners, setPartners] = useState(0);
  const [ov, setOv] = useState<Overview | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    supabase.rpc("admin_overview").then(({ data, error }) => {
      if (error) setErr(/beheerders/.test(error.message) ? "Dit account is geen beheerder van Nestmundo." : errText(error));
      else setOv(data as Overview);
    });
    telControle().then(setControle).catch(() => {});
    telOpenCoaches().then(setCoaches).catch(() => {});
    telNietBegonnen().then(setNietBegonnen).catch(() => {});
    telNieuweTestgezinnen().then(setTestgezinnen).catch(() => {});
    telNieuweOffertes().then(setOffertes).catch(() => {});
    telNieuweAanmeldingen().then(setPartners).catch(() => {});
  }, []);

  if (err) return <div className="wrap"><div className="error">{err}</div></div>;

  return (
    <div className="wrap">
      <nav className="tabs" aria-label="Onderdelen">
        {(["overzicht", "statistieken", "website", "gezinnen", "testgezinnen", "werkgevers", "aanbrengers", "nietbegonnen", "tickets", "controle", "fotos", "reacties", "gidsvragen", "prikbord", "bedrijven", "plekken", "uitjesfotos", "coaches", "taalcontrole"] as const).map((t) => (
          <button key={t} className={tab === t ? "" : "secondary"} onClick={() => setTab(t)}>
            {t === "overzicht" ? "Overzicht" : t === "statistieken" ? "Statistieken" : t === "website" ? "Websitebezoek" : t === "gezinnen" ? "Gezinnen" : t === "testgezinnen" ? `Testgezinnen${testgezinnen ? ` (${testgezinnen} nieuw)` : ""}` : t === "werkgevers" ? `Werkgevers${offertes ? ` (${offertes} nieuw)` : ""}` : t === "aanbrengers" ? `Aanbrengers${partners ? ` (${partners} nieuw)` : ""}` : t === "nietbegonnen" ? `Aangemeld, niet begonnen${nietBegonnen ? ` (${nietBegonnen})` : ""}` : t === "controle" ? `Foto's ter controle${controle ? ` (${controle})` : ""}` : t === "fotos" ? "Gemelde foto's" : t === "reacties" ? "Gemelde tips" : t === "gidsvragen" ? "Gemelde vragen (community)" : t === "prikbord" ? "Gemeld op het prikbord" : t === "bedrijven" ? "Partners (gestor, advocaat)" : t === "plekken" ? "Gemelde plekken" : t === "uitjesfotos" ? "Foto's per uitje" : t === "coaches" ? `Taalcoaches${coaches ? ` (${coaches})` : ""}` : t === "taalcontrole" ? "Taalcontrole" : `Supporttickets${ov?.tickets_open ? ` (${ov.tickets_open})` : ""}`}
          </button>
        ))}
      </nav>
      {tab === "overzicht" && controle > 0 && (
        <div className="error" style={{ cursor: "pointer" }} onClick={() => setTab("controle")}>
          📷 {controle === 1 ? "Er wacht 1 foto" : `Er wachten ${controle} foto's`} op controle: misschien staat er nog een gezicht zonder smiley op. Bekijk {controle === 1 ? "hem" : "ze"} →
        </div>
      )}
      {tab === "overzicht" && coaches > 0 && (
        <div className="error" style={{ cursor: "pointer" }} onClick={() => setTab("coaches")}>
          🗣️ {coaches === 1 ? "1 taalcoach wacht" : `${coaches} taalcoaches wachten`} op screening of er is een melding. Bekijk →
        </div>
      )}
      {tab === "overzicht" && testgezinnen > 0 && (
        <div className="error" style={{ cursor: "pointer" }} onClick={() => setTab("testgezinnen")}>
          🏡 {testgezinnen === 1 ? "1 nieuw testgezin heeft" : `${testgezinnen} nieuwe testgezinnen hebben`} zich aangemeld via de website. Bekijk →
        </div>
      )}
      {tab === "overzicht" && offertes > 0 && (
        <div className="error" style={{ cursor: "pointer" }} onClick={() => setTab("werkgevers")}>
          💼 {offertes === 1 ? "1 werkgever heeft" : `${offertes} werkgevers hebben`} een offerte aangevraagd via de website. Bekijk →
        </div>
      )}
      {tab === "overzicht" && partners > 0 && (
        <div className="error" style={{ cursor: "pointer" }} onClick={() => setTab("aanbrengers")}>
          🤝 {partners === 1 ? "1 nieuwe partner heeft" : `${partners} nieuwe partners hebben`} zich aangemeld via de website. Bekijk →
        </div>
      )}
      {tab === "overzicht" && nietBegonnen > 0 && (
        <div className="card" style={{ cursor: "pointer" }} onClick={() => setTab("nietbegonnen")}>
          👋 {nietBegonnen === 1 ? "1 aanmelding is" : `${nietBegonnen} aanmeldingen zijn`} nog niet begonnen (e-mail niet bevestigd, nog geen gezin of keuzehulp niet af). Bekijk →
        </div>
      )}
      {tab === "overzicht" && <Aanmeldingen />}
      {tab === "overzicht" && ov && <Stats ov={ov} />}
      {tab === "controle" && <FotosControle bijgewerkt={setControle} />}
      {tab === "statistieken" && <Statistieken />}
      {tab === "website" && <Websitebezoek />}
      {tab === "gezinnen" && <Families />}
      {tab === "testgezinnen" && <Testgezinnen bijgewerkt={setTestgezinnen} />}
      {tab === "werkgevers" && <Werkgevers bijgewerkt={setOffertes} />}
      {tab === "aanbrengers" && <Aanbrengers bijgewerkt={setPartners} />}
      {tab === "nietbegonnen" && <NietBegonnen bijgewerkt={setNietBegonnen} />}
      {tab === "tickets" && <Tickets />}
      {tab === "fotos" && <GemeldeFotos />}
      {tab === "reacties" && <GemeldeReacties />}
      {tab === "gidsvragen" && <GemeldeGidsBerichten />}
      {tab === "prikbord" && <GemeldPrikbord />}
      {tab === "bedrijven" && <Partners />}
      {tab === "plekken" && <GemeldePlekken />}
      {tab === "uitjesfotos" && <UitjesFotos />}
      {tab === "coaches" && <Coaches bijgewerkt={setCoaches} />}
      {tab === "taalcontrole" && <TaalcontroleBeheer />}
    </div>
  );
}

function Stats({ ov }: { ov: Overview }) {
  const r = ov.members_by_role;
  const items: [string, number][] = [
    ["Gezinnen", ov.families], ["Keuzehulp afgerond", ov.families_onboarded], ["Nieuw (7 dagen)", ov.families_new_7d],
    ["Actief vandaag", ov.active_1d], ["Actief (7 dagen)", ov.active_7d], ["Actief (30 dagen)", ov.active_30d],
    ["Ouders", (r.owner ?? 0) + (r.parent ?? 0)], ["Kinderen", r.child ?? 0], ["Opa's en oma's", r.grandparent ?? 0],
    ["Leersessies (7 dagen)", ov.learn_sessions_7d], ["Open tickets", ov.tickets_open], ["Beantwoord", ov.tickets_answered],
  ];
  return <div className="stats">{items.map(([l, v]) => <div className="stat" key={l}><b>{v}</b>{l}</div>)}</div>;
}

function Families() {
  const [rows, setRows] = useState<FamilyRow[]>([]);
  const [q, setQ] = useState("");
  const load = (search: string) => supabase.rpc("admin_families", { p_search: search || null, p_limit: 200 })
    .then(({ data }) => setRows((data as FamilyRow[]) ?? []));
  useEffect(() => { load(""); }, []);
  return (
    <div className="card">
      <form className="row" onSubmit={(e) => { e.preventDefault(); load(q); }}>
        <input type="text" placeholder="Zoek op gezinsnaam of e-mail" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 360, flex: "1 1 200px" }} />
        <button>Zoeken</button>
      </form>
      <table className="stack" style={{ marginTop: "1rem" }}>
        <thead><tr><th>Gezin</th><th>Hoofdouder</th><th>Ouders</th><th>Kinderen</th><th>Opa/oma</th><th>Taal / leert</th><th>Aangemeld</th><th>Laatst actief</th></tr></thead>
        <tbody>{rows.map((f) => (
          <tr key={f.id}>
            <td className="kop">{f.name}{!f.onboarded_at && <span className="muted"> (keuzehulp niet af)</span>}</td>
            <td data-label="Hoofdouder">{f.owner_email ?? "–"}</td><td data-label="Ouders">{f.parents}</td>
            <td data-label="Kinderen">{f.children}</td><td data-label="Opa/oma">{f.grandparents}</td>
            <td data-label="Taal / leert">{f.language} / {f.learn_language ?? "–"}</td>
            <td data-label="Aangemeld">{d(f.created_at)}</td><td data-label="Laatst actief">{d(f.last_seen_at)}</td>
          </tr>
        ))}</tbody>
      </table>
      {rows.length === 0 && <p className="muted">Geen gezinnen gevonden.</p>}
    </div>
  );
}

function Tickets() {
  const [filter, setFilter] = useState<string>("open");
  const [rows, setRows] = useState<TicketRow[]>([]);
  const [open, setOpen] = useState<TicketRow | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [reply, setReply] = useState("");
  const [err, setErr] = useState("");
  const [fotos, setFotos] = useState<string[]>([]);

  const load = () => supabase.rpc("admin_tickets", { p_status: filter || null }).then(({ data }) => setRows((data as TicketRow[]) ?? []));
  useEffect(() => { load(); }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps

  async function show(t: TicketRow) {
    setOpen(t);
    const { data } = await supabase.from("support_messages").select("id, body, from_staff, created_at").eq("ticket_id", t.id).order("created_at");
    setMsgs((data as Msg[]) ?? []);
    // Foto's die de gebruiker bijvoegde (privé opslag, tijdelijke links van een uur).
    const { data: files } = await supabase.storage.from("support-fotos").list(t.id, { sortBy: { column: "created_at", order: "asc" } });
    const paden = (files ?? []).filter((f) => f.name.endsWith(".jpg")).map((f) => `${t.id}/${f.name}`);
    if (!paden.length) { setFotos([]); return; }
    const { data: links } = await supabase.storage.from("support-fotos").createSignedUrls(paden, 3600);
    setFotos(((links ?? []).map((l) => l.signedUrl).filter(Boolean)) as string[]);
  }
  async function send(status: string | null) {
    if (!open) return;
    setErr("");
    const { error } = await supabase.rpc("reply_ticket", { p_ticket_id: open.id, p_body: reply.trim() || null, p_status: status });
    if (error) return setErr(errText(error));
    setReply("");
    await show({ ...open, status: status ?? "answered" });
    load();
  }

  if (open) return (
    <div className="card">
      <button className="link" onClick={() => { setOpen(null); load(); }}>← Alle tickets</button>
      <h2 style={{ marginTop: ".5rem" }}>{open.subject}</h2>
      <p className="muted">{open.requester_email} · {open.family_name ?? "geen gezin"} · {STATUS[open.status]}</p>
      <TicketLabels t={open} />
      {open.details?.toestel_soort && <p className="muted">Toestel: {TOESTEL[open.details.toestel_soort] ?? open.details.toestel_soort}
        {open.details.toestel && ` · app-versie ${open.details.toestel.app ?? "?"} (${open.details.toestel.app_of_web ?? "?"}) · ${open.details.toestel.systeem ?? "?"} · ${open.details.toestel.browser ?? "?"} · scherm ${open.details.toestel.scherm ?? "?"} · venster ${open.details.toestel.venster ?? "?"} · taal ${open.details.toestel.taal ?? "?"}`}</p>}
      {msgs.map((m) => (
        <div key={m.id} className="card" style={{ background: m.from_staff ? "var(--groenbg)" : "#fff" }}>
          <div className="muted">{m.from_staff ? "Nestmundo" : "Gebruiker"} · {new Date(m.created_at).toLocaleString("nl-NL")}</div>
          <p style={{ whiteSpace: "pre-wrap" }}>{m.body}</p>
        </div>
      ))}
      {fotos.length > 0 && <div className="row" style={{ flexWrap: "wrap", margin: ".5rem 0" }}>
        {fotos.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Foto van de gebruiker" style={{ maxWidth: 220, maxHeight: 220, borderRadius: 10 }} /></a>)}
      </div>}
      <textarea placeholder="Antwoord" value={reply} onChange={(e) => setReply(e.target.value)} />
      {err && <div className="error">{err}</div>}
      <div className="row" style={{ marginTop: ".5rem" }}>
        <button onClick={() => send(null)} disabled={!reply.trim()}>Antwoord versturen</button>
        <button className="secondary" onClick={() => send("closed")}>Sluiten</button>
      </div>
      <p className="muted">De gebruiker ziet je antwoord in de app bij "Hulp en vragen". E-mailmeldingen komen later.</p>
    </div>
  );

  return (
    <div className="card">
      <div className="row">
        {[["open", "Open"], ["answered", "Beantwoord"], ["closed", "Gesloten"], ["", "Alles"]].map(([k, l]) => (
          <button key={k} className={`chip ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      <table className="stack" style={{ marginTop: "1rem" }}>
        <thead><tr><th>Onderwerp</th><th>Van</th><th>Gezin</th><th>Status</th><th>Berichten</th><th>Bijgewerkt</th></tr></thead>
        <tbody>{rows.map((t) => (
          <tr key={t.id} style={{ cursor: "pointer" }} onClick={() => show(t)}>
            <td className="kop"><a href="#" onClick={(e) => e.preventDefault()}>{t.subject}</a>{t.details && <div><TicketLabels t={t} /></div>}</td>
            <td data-label="Van">{t.requester_email ?? "–"}</td><td data-label="Gezin">{t.family_name ?? "–"}</td>
            <td data-label="Status">{STATUS[t.status]}</td><td data-label="Berichten">{t.messages}</td>
            <td data-label="Bijgewerkt">{d(t.updated_at)}</td>
          </tr>
        ))}</tbody>
      </table>
      {rows.length === 0 && <p className="muted">Geen tickets.</p>}
    </div>
  );
}

// Foto's van de inspiratiekaart die na een melding verborgen zijn.
interface GemeldeFoto {
  id: string; plek_ref: string; bestand: string; created_at: string; verborgen_at: string | null;
  door_gezin_teruggezet: boolean; gezichten_vervaagd: number; family_name: string;
  nummer?: number;
  meldingen: { reden: string; toelichting: string | null; created_at: string }[];
}
const REDEN: Record<string, string> = {
  kind: "Kind herkenbaar", persoon: "Volwassene herkenbaar", prive: "Privégegevens (kenteken, huisnummer, naambordje)", anders: "Iets anders",
};

function GemeldeFotos() {
  const [rows, setRows] = useState<GemeldeFoto[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const [smiley, setSmiley] = useState<string | null>(null);

  async function load() {
    setSmiley(null);
    const { data, error } = await supabase.rpc("admin_plek_fotos_gemeld");
    if (error) return setErr(errText(error));
    const lijst = (data as GemeldeFoto[]) ?? [];
    setRows(lijst);
    if (lijst.length) {
      const { data: s } = await supabase.storage.from("plek-fotos").createSignedUrls(lijst.map((f) => f.bestand), 600);
      const l: Record<string, string> = {};
      for (const x of s ?? []) if (x.path && x.signedUrl) l[x.path] = x.signedUrl;
      setLinks(l);
    }
  }
  useEffect(() => { load(); }, []);

  async function terug(f: GemeldeFoto) {
    if (!confirm("Foto terugzetten op de kaart? Doe dit alleen als er niemand herkenbaar op staat.")) return;
    const { error } = await supabase.rpc("zet_plek_foto_terug", { p_foto_id: f.id });
    if (error) setErr(errText(error));
    load();
  }
  async function weg(f: GemeldeFoto) {
    if (!confirm("Foto definitief verwijderen?")) return;
    const { data, error } = await supabase.rpc("verwijder_plek_foto", { p_foto_id: f.id });
    if (error) return setErr(errText(error));
    if (data) await supabase.storage.from("plek-fotos").remove([data as string]);
    load();
  }

  return (
    <div className="card">
      <p className="muted">Een foto verdwijnt na één melding van de kaart. Het gezin mag hem één keer terugzetten;
        daarna beslis jij. Melders blijven anoniem. Staat er iemand herkenbaar op? Zet er dan een smiley op: zo blijft
        de foto bij het uitje en is de persoon onherkenbaar. Verwijder alleen als dat niet lukt.</p>
      {err && <div className="error">{err}</div>}
      {rows.length === 0 && <p className="muted">Geen gemelde foto's.</p>}
      {rows.map((f) => (
        <div key={f.id} className="card" style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          {links[f.bestand] && <a href={links[f.bestand]} target="_blank" rel="noreferrer">
            <img src={links[f.bestand]} alt="" style={{ width: 260, maxWidth: "100%", borderRadius: 10 }} /></a>}
          <div style={{ flex: "1 1 240px", minWidth: 0 }}>
            <p>{f.nummer && <b>NM-{String(f.nummer).padStart(6, "0")} · </b>}<b>{f.family_name}</b> · plek {f.plek_ref}</p>
            <p className="muted">Geplaatst {d(f.created_at)} · verborgen {d(f.verborgen_at)}
              {f.gezichten_vervaagd > 0 && ` · ${f.gezichten_vervaagd} smiley(s)`}
              {f.door_gezin_teruggezet && " · al eens door het gezin teruggezet"}</p>
            <ul>{f.meldingen.map((m, i) => <li key={i}>{REDEN[m.reden] ?? m.reden}{m.toelichting ? `: "${m.toelichting}"` : ""} <span className="muted">({d(m.created_at)})</span></li>)}</ul>
            <div className="row" style={{ flexWrap: "wrap", gap: ".5rem" }}>
              <button onClick={() => setSmiley(smiley === f.id ? null : f.id)}>🙂 Smiley erop zetten</button>
              <button className="secondary" onClick={() => terug(f)}>Terugzetten</button>
              <button className="secondary" onClick={() => weg(f)}>Verwijderen</button>
            </div>
          </div>
          {smiley === f.id && <div style={{ flexBasis: "100%" }}>
            <ControleKaart gemeld klaar={load} fout={setErr}
              f={{ id: f.id, plek_ref: f.plek_ref, plek_naam: null, bestand: f.bestand, breedte: null, hoogte: null,
                created_at: f.created_at, gezichten_vervaagd: f.gezichten_vervaagd, open_gezichten: 0, nummer: f.nummer ?? null }} />
          </div>}
        </div>
      ))}
    </div>
  );
}

interface Melding { reden: string; toelichting: string | null; created_at: string }
const REDEN_TIP: Record<string, string> = {
  persoonsgegevens: "Persoonsgegevens", ongepast: "Ongepast", reclame: "Reclame of spam", anders: "Iets anders",
};
const REDEN_PLEK: Record<string, string> = {
  prive: "Woonhuis of privéadres", klopt_niet: "Bestaat niet of verkeerde plek", ongepast: "Ongepast", anders: "Iets anders",
};
const Meldingen = ({ m, namen }: { m: Melding[]; namen: Record<string, string> }) => (
  <ul>{m.map((x, i) => <li key={i}>{namen[x.reden] ?? x.reden}{x.toelichting ? `: "${x.toelichting}"` : ""} <span className="muted">({d(x.created_at)})</span></li>)}</ul>
);

// Tips (reacties) bij plekken die na een melding verborgen zijn.
interface GemeldeReactie {
  id: string; plek_ref: string; plek_naam: string | null; tekst: string; created_at: string; verborgen_at: string | null;
  door_gezin_teruggezet: boolean; family_name: string; meldingen: Melding[];
}
function GemeldeReacties() {
  const [rows, setRows] = useState<GemeldeReactie[]>([]);
  const [err, setErr] = useState("");
  async function load() {
    const { data, error } = await supabase.rpc("admin_plek_reacties_gemeld");
    if (error) return setErr(errText(error));
    setRows((data as GemeldeReactie[]) ?? []);
  }
  useEffect(() => { load(); }, []);
  async function terug(r: GemeldeReactie) {
    if (!confirm("Tip terugzetten voor alle gezinnen?")) return;
    const { error } = await supabase.rpc("zet_plek_reactie_terug", { p_id: r.id });
    if (error) setErr(errText(error));
    load();
  }
  async function weg(r: GemeldeReactie) {
    if (!confirm("Tip definitief verwijderen?")) return;
    const { error } = await supabase.rpc("verwijder_plek_reactie", { p_id: r.id });
    if (error) setErr(errText(error));
    load();
  }
  return (
    <div className="card">
      <p className="muted">Een tip verdwijnt na één melding. Het gezin mag hem één keer terugzetten; daarna beslis jij. Melders blijven anoniem.</p>
      {err && <div className="error">{err}</div>}
      {rows.length === 0 && <p className="muted">Geen gemelde tips.</p>}
      {rows.map((r) => (
        <div key={r.id} className="card">
          <p style={{ whiteSpace: "pre-wrap" }}>{r.tekst}</p>
          <p className="muted"><b>{r.family_name}</b> · {r.plek_naam ?? r.plek_ref} · geplaatst {d(r.created_at)} · verborgen {d(r.verborgen_at)}
            {r.door_gezin_teruggezet && " · al eens door het gezin teruggezet"}</p>
          <Meldingen m={r.meldingen} namen={REDEN_TIP} />
          <div className="row">
            <button onClick={() => weg(r)}>Verwijderen</button>
            <button className="secondary" onClick={() => terug(r)}>Terugzetten</button>
          </div>
        </div>
      ))}
    </div>
  );
}

// Vragen en antwoorden in de Verhuisgids die na een melding verborgen zijn.
interface GemeldGidsBericht {
  id: string; onderwerp: string; is_antwoord: boolean; tekst: string; created_at: string; verborgen_at: string | null;
  door_gezin_teruggezet: boolean; family_name: string; meldingen: Melding[];
}
function GemeldeGidsBerichten() {
  const [rows, setRows] = useState<GemeldGidsBericht[]>([]);
  const [err, setErr] = useState("");
  async function load() {
    const { data, error } = await supabase.rpc("admin_gids_berichten_gemeld");
    if (error) return setErr(errText(error));
    setRows((data as GemeldGidsBericht[]) ?? []);
  }
  useEffect(() => { load(); }, []);
  async function terug(r: GemeldGidsBericht) {
    if (!confirm("Bericht terugzetten voor alle gezinnen?")) return;
    const { error } = await supabase.rpc("zet_gids_bericht_terug", { p_id: r.id });
    if (error) setErr(errText(error));
    load();
  }
  async function weg(r: GemeldGidsBericht) {
    if (!confirm(r.is_antwoord ? "Antwoord definitief verwijderen?" : "Vraag (met alle antwoorden) definitief verwijderen?")) return;
    const { error } = await supabase.rpc("verwijder_gids_bericht", { p_id: r.id });
    if (error) setErr(errText(error));
    load();
  }
  return (
    <div className="card">
      <p className="muted">Vragen en antwoorden in de Community. Een bericht verdwijnt na één melding. Het gezin mag het één keer terugzetten; daarna beslis jij. Melders blijven anoniem.</p>
      {err && <div className="error">{err}</div>}
      {rows.length === 0 && <p className="muted">Geen gemelde vragen of antwoorden.</p>}
      {rows.map((r) => (
        <div key={r.id} className="card">
          <p style={{ whiteSpace: "pre-wrap" }}>{r.tekst}</p>
          <p className="muted"><b>{r.family_name}</b> · {r.is_antwoord ? "antwoord" : "vraag"} in onderwerp "{r.onderwerp}" · geplaatst {d(r.created_at)} · verborgen {d(r.verborgen_at)}
            {r.door_gezin_teruggezet && " · al eens door het gezin teruggezet"}</p>
          <Meldingen m={r.meldingen} namen={REDEN_TIP} />
          <div className="row">
            <button onClick={() => weg(r)}>Verwijderen</button>
            <button className="secondary" onClick={() => terug(r)}>Terugzetten</button>
          </div>
        </div>
      ))}
    </div>
  );
}

// Berichten en reacties op het prikbord die na een melding verborgen zijn.
interface GemeldPrikbordBericht {
  id: string; is_reactie: boolean; prive: boolean; regio: string; soort: string | null; titel: string | null; tekst: string;
  created_at: string; verborgen_at: string | null; door_gezin_teruggezet: boolean; family_name: string; meldingen: Melding[];
}
function GemeldPrikbord() {
  const [rows, setRows] = useState<GemeldPrikbordBericht[]>([]);
  const [err, setErr] = useState("");
  async function load() {
    const { data, error } = await supabase.rpc("admin_prikbord_gemeld");
    if (error) return setErr(errText(error));
    setRows((data as GemeldPrikbordBericht[]) ?? []);
  }
  useEffect(() => { load(); }, []);
  async function terug(r: GemeldPrikbordBericht) {
    if (!confirm("Terugzetten op het prikbord?")) return;
    const { error } = await supabase.rpc("zet_prikbord_bericht_terug", { p_id: r.id });
    if (error) setErr(errText(error));
    load();
  }
  async function weg(r: GemeldPrikbordBericht) {
    if (!confirm(r.is_reactie ? "Reactie definitief verwijderen?" : "Bericht (met alle reacties) definitief verwijderen?")) return;
    const { error } = await supabase.rpc("verwijder_prikbord_bericht", { p_id: r.id });
    if (error) setErr(errText(error));
    load();
  }
  return (
    <div className="card">
      <p className="muted">Berichten en reacties op het prikbord. Ze verdwijnen na één melding. Het gezin mag één keer terugzetten; daarna beslis jij. Melders blijven anoniem.</p>
      {err && <div className="error">{err}</div>}
      {rows.length === 0 && <p className="muted">Niets gemeld op het prikbord.</p>}
      {rows.map((r) => (
        <div key={r.id} className="card">
          {r.titel && <p><b>{r.titel}</b></p>}
          <p style={{ whiteSpace: "pre-wrap" }}>{r.tekst}</p>
          <p className="muted"><b>{r.family_name}</b> · {r.is_reactie ? (r.prive ? "privéreactie" : "reactie") : `bericht (${r.soort})`} · {r.regio} · geplaatst {d(r.created_at)} · verborgen {d(r.verborgen_at)}
            {r.door_gezin_teruggezet && " · al eens door het gezin teruggezet"}</p>
          <Meldingen m={r.meldingen} namen={REDEN_TIP} />
          <div className="row">
            <button onClick={() => weg(r)}>Verwijderen</button>
            <button className="secondary" onClick={() => terug(r)}>Terugzetten</button>
          </div>
        </div>
      ))}
    </div>
  );
}

// Plekken op de inspiratiekaart met een melding.
interface GemeldePlek {
  id: string; naam: string; soort: string; plaats: string; omschrijving: string; lat: number | null; lng: number | null;
  status: string; van_nestmundo: boolean; family_name: string | null; door_gezin_teruggezet: boolean; meldingen: Melding[];
}
function GemeldePlekken() {
  const [rows, setRows] = useState<GemeldePlek[]>([]);
  const [err, setErr] = useState("");
  async function load() {
    const { data, error } = await supabase.rpc("admin_plekken_gemeld");
    if (error) return setErr(errText(error));
    setRows((data as GemeldePlek[]) ?? []);
  }
  useEffect(() => { load(); }, []);
  async function terug(p: GemeldePlek) {
    if (!confirm(p.status === "verborgen" ? "Plek terugzetten op de kaart?" : "Meldingen afhandelen en de plek laten staan?")) return;
    const { error } = await supabase.rpc("zet_plek_terug", { p_id: p.id });
    if (error) setErr(errText(error));
    load();
  }
  async function weg(p: GemeldePlek) {
    if (!confirm("Plek definitief verwijderen, met alle foto's en tips?")) return;
    const { data, error } = await supabase.rpc("plek_verwijderen", { p_id: p.id });
    if (error) return setErr(errText(error));
    const bestanden = (data as string[]) ?? [];
    if (bestanden.length) await supabase.storage.from("plek-fotos").remove(bestanden);
    load();
  }
  return (
    <div className="card">
      <p className="muted">Een plek van een gezin verdwijnt na één melding van de kaart. Plekken van Nestmundo blijven staan tot jij beslist.</p>
      {err && <div className="error">{err}</div>}
      {rows.length === 0 && <p className="muted">Geen gemelde plekken.</p>}
      {rows.map((p) => (
        <div key={p.id} className="card">
          <p><b>{p.naam}</b> · {p.soort}{p.plaats ? ` · ${p.plaats}` : ""} · {p.van_nestmundo ? "Nestmundo" : p.family_name}
            {p.status === "verborgen" ? " · verborgen" : " · staat nog op de kaart"}</p>
          {p.omschrijving && <p className="muted">{p.omschrijving}</p>}
          {p.lat != null && <p><a href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`} target="_blank" rel="noreferrer">Bekijk op de kaart</a></p>}
          <Meldingen m={p.meldingen} namen={REDEN_PLEK} />
          <div className="row">
            <button onClick={() => weg(p)}>Verwijderen</button>
            <button className="secondary" onClick={() => terug(p)}>{p.status === "verborgen" ? "Terugzetten" : "Laten staan"}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

interface UitjeFotos { plek_ref: string; naam: string | null; soort: string | null; plaats: string | null; fotos: number; laatste_foto: string | null }

// Alle uitjes met het aantal foto's, zodat je ziet waar nog foto's nodig zijn.
function UitjesFotos() {
  const [rows, setRows] = useState<UitjeFotos[]>([]);
  const [err, setErr] = useState("");
  const [alleenZonder, setAlleenZonder] = useState(false);
  const [zoek, setZoek] = useState("");

  useEffect(() => {
    supabase.rpc("admin_uitjes_fotos").then(({ data, error }) => {
      if (error) setErr(errText(error));
      else setRows((data as UitjeFotos[]) ?? []);
    });
  }, []);

  const q = zoek.trim().toLowerCase();
  const lijst = rows.filter((r) => (!alleenZonder || r.fotos === 0)
    && (!q || [r.naam, r.soort, r.plaats, r.plek_ref].some((x) => x?.toLowerCase().includes(q))));
  const zonder = rows.filter((r) => r.fotos === 0).length;
  const totaal = rows.reduce((n, r) => n + r.fotos, 0);

  return (
    <div className="card">
      <p className="muted">{rows.length} uitjes · {totaal} foto's · {zonder} uitjes nog zonder foto.</p>
      {err && <div className="error">{err}</div>}
      <div className="row" style={{ gap: ".75rem", flexWrap: "wrap", alignItems: "center" }}>
        <input type="text" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek op naam, soort of plaats" style={{ maxWidth: 320 }} />
        <label style={{ display: "flex", gap: ".4rem", alignItems: "center" }}>
          <input type="checkbox" checked={alleenZonder} onChange={(e) => setAlleenZonder(e.target.checked)} /> Alleen zonder foto
        </label>
      </div>
      <table className="stack" style={{ marginTop: "1rem" }}>
        <thead><tr><th>Uitje</th><th>Soort</th><th>Plaats</th><th>Foto's</th><th>Laatste foto</th></tr></thead>
        <tbody>
          {lijst.map((r) => (
            <tr key={r.plek_ref}>
              <td className="kop">{r.naam ?? <span className="muted">{r.plek_ref} (OpenStreetMap)</span>}</td>
              <td data-label="Soort">{r.soort ?? "–"}</td>
              <td data-label="Plaats">{r.plaats || "–"}</td>
              <td data-label="Foto's" style={{ fontWeight: r.fotos ? 400 : 700, color: r.fotos ? undefined : "#b3261e" }}>{r.fotos}</td>
              <td data-label="Laatste foto">{d(r.laatste_foto)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Nieuwe aanmeldingen vandaag, met een seintje als het ineens veel meer is dan normaal
// (kan wijzen op nep-accounts of iemand die probeert de app leeg te halen).
type Aanm = { vandaag: number; laatste_uur: number; onbevestigd: number; gezinnen_vandaag: number;
  gemiddeld_per_dag: number; per_uur: number[]; niveau: "normaal" | "let_op" | "piek" };

function Aanmeldingen() {
  const [a, setA] = useState<Aanm | null>(null);
  useEffect(() => {
    const laad = () => supabase.rpc("admin_aanmeldingen").then(({ data }) => { if (data) setA(data as Aanm); });
    laad();
    const t = setInterval(laad, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, []);
  if (!a) return null;
  const max = Math.max(1, ...a.per_uur);
  const kleur = a.niveau === "piek" ? "#c0392b" : a.niveau === "let_op" ? "#d9822b" : "#2e7d4f";
  return (
    <div className="card" style={{ borderLeft: `6px solid ${kleur}` }}>
      {a.niveau !== "normaal" && (
        <div className="error" style={{ marginTop: 0 }}>
          {a.niveau === "piek" ? "🚨 Piek in aanmeldingen" : "⚠️ Meer aanmeldingen dan normaal"}: {a.vandaag} vandaag
          ({a.laatste_uur} in het laatste uur), terwijl een gewone dag er {a.gemiddeld_per_dag} heeft.
          Kijk bij Gezinnen of het echte gezinnen zijn.
        </div>
      )}
      <h3 style={{ marginTop: 0 }}>Aanmeldingen vandaag</h3>
      <div className="stats">
        <div className="stat"><b>{a.vandaag}</b>Nieuwe accounts</div>
        <div className="stat"><b>{a.laatste_uur}</b>Laatste uur</div>
        <div className="stat"><b>{a.gezinnen_vandaag}</b>Nieuwe gezinnen</div>
        <div className="stat"><b>{a.onbevestigd}</b>E-mail nog niet bevestigd</div>
        <div className="stat"><b>{a.gemiddeld_per_dag}</b>Gewone dag (gemiddeld)</div>
      </div>
      <div aria-label="Aanmeldingen per uur" style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 60, marginTop: ".75rem" }}>
        {a.per_uur.map((n, u) => (
          <div key={u} title={`${u}:00 – ${n}`} style={{ flex: 1, background: n ? kleur : "#e5e2dc", height: `${Math.max(4, (n / max) * 100)}%`, borderRadius: 2 }} />
        ))}
      </div>
      <p className="muted" style={{ fontSize: ".8rem", margin: ".25rem 0 0" }}>Per uur, van 0:00 tot 23:00 (Spaanse tijd). Ververst elke 5 minuten.</p>
    </div>
  );
}
