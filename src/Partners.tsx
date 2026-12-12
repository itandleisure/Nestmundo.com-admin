import { useEffect, useState } from "react";
import { errText, supabase } from "./supabase";

// Partners van NestMundo: betaalde, zelf gekozen bedrijven per land en regio (gestor, advocaat, accountant).
// Gezinnen zien ze in de app onder "Gestor, advocaat, accountant", altijd met het label "Betaalde partner".
// Zichtbaar zolang "actief" aan staat en "betaald tot" niet voorbij is. De notitie zien alleen beheerders.

interface Partner {
  id: string; land: string; regio: string; soort: string; naam: string; plaats: string | null; adres: string | null;
  telefoon: string | null; email: string | null; website: string | null; talen: string[]; omschrijving: Record<string, string>;
  actief: boolean; betaald_tot: string | null; notitie: string | null;
}

const LANDEN: Record<string, string> = { ES: "🇪🇸 Spanje", IT: "🇮🇹 Italië", NL: "🇳🇱 Nederland", DE: "🇩🇪 Duitsland", GB: "🇬🇧 Engeland" };
const SOORTEN: Record<string, string> = { gestoria: "📋 Gestor", advocaat: "⚖️ Advocaat", accountant: "💶 Accountant", overig: "✨ Overig" };
const TALEN: Record<string, string> = { nl: "Nederlands", es: "Spaans", en: "Engels", de: "Duits", fr: "Frans", it: "Italiaans", pt: "Portugees" };
const TEKST_TALEN = ["nl", "es", "en", "de"] as const;

const leeg = (): Partner => ({
  id: "", land: "ES", regio: "", soort: "gestoria", naam: "", plaats: "", adres: "", telefoon: "", email: "", website: "",
  talen: ["nl"], omschrijving: {}, actief: true, betaald_tot: "", notitie: "",
});
const vandaag = () => new Date().toISOString().slice(0, 10);
const zichtbaar = (p: Partner) => p.actief && (!p.betaald_tot || p.betaald_tot >= vandaag());

export default function Partners() {
  const [rows, setRows] = useState<Partner[]>([]);
  const [bewerk, setBewerk] = useState<Partner | null>(null);
  const [err, setErr] = useState("");

  const load = async () => {
    const { data, error } = await supabase.rpc("admin_partners");
    if (error) return setErr(errText(error));
    setRows((data as Partner[]) ?? []);
  };
  useEffect(() => { load(); }, []);

  if (bewerk) return <Formulier p={bewerk} klaar={() => { setBewerk(null); load(); }} />;

  // Twee partners van dezelfde soort in dezelfde regio: even laten zien, het mag wel.
  const dubbel = new Set<string>();
  const gezien = new Set<string>();
  for (const p of rows.filter(zichtbaar)) {
    const k = `${p.land}|${p.regio.toLowerCase()}|${p.soort}`;
    if (gezien.has(k)) dubbel.add(k); else gezien.add(k);
  }

  return (
    <>
      {err && <div className="error">{err}</div>}
      <div className="card">
        <p className="muted">Betaalde partners per land en regio. Gezinnen zien in de app alleen partners die actief zijn en waarvan
          "betaald tot" niet voorbij is, altijd met het label "Betaalde partner". Gezinnen kunnen niets toevoegen of beoordelen.
          De regio typ je zelf (bijvoorbeeld "Costa Blanca"); gebruik voor dezelfde regio steeds precies dezelfde naam.</p>
        <p className="muted">{rows.length} partners · {rows.filter(zichtbaar).length} zichtbaar voor gezinnen.</p>
        <button onClick={() => setBewerk(leeg())}>+ Partner toevoegen</button>
      </div>
      {rows.map((p) => {
        const k = `${p.land}|${p.regio.toLowerCase()}|${p.soort}`;
        return (
          <div key={p.id} className="card">
            <p style={{ margin: 0 }}><b>{p.naam}</b> · {SOORTEN[p.soort] ?? p.soort}</p>
            <p className="muted" style={{ margin: ".2rem 0" }}>{LANDEN[p.land] ?? p.land} · {p.regio}{p.plaats ? ` · ${p.plaats}` : ""}
              {" · "}{zichtbaar(p) ? "✅ zichtbaar" : !p.actief ? "⏸️ uitgezet" : "⌛ betaling verlopen"}
              {p.betaald_tot ? ` · betaald tot ${new Date(p.betaald_tot).toLocaleDateString("nl-NL")}` : ""}</p>
            {dubbel.has(k) && zichtbaar(p) && <p className="muted">⚠️ Er staat nog een zichtbare partner van deze soort in deze regio.</p>}
            {p.notitie && <p className="muted" style={{ whiteSpace: "pre-wrap" }}>📝 {p.notitie}</p>}
            <div className="row">
              <button className="secondary" onClick={() => setBewerk({ ...p, betaald_tot: p.betaald_tot ?? "" })}>Aanpassen</button>
              <button className="secondary" onClick={async () => {
                const { error } = await supabase.rpc("admin_partner_bewaar", { p_id: p.id, p: { ...p, actief: !p.actief } });
                if (error) setErr(errText(error)); else load();
              }}>{p.actief ? "Uitzetten" : "Weer aanzetten"}</button>
              <button className="secondary" onClick={async () => {
                if (!confirm(`${p.naam} definitief verwijderen?`)) return;
                const { error } = await supabase.rpc("admin_partner_verwijder", { p_id: p.id });
                if (error) setErr(errText(error)); else load();
              }}>Verwijderen</button>
            </div>
          </div>
        );
      })}
    </>
  );
}

function Formulier({ p: start, klaar }: { p: Partner; klaar: () => void }) {
  const [p, setP] = useState<Partner>(start);
  const [err, setErr] = useState("");
  const [bezig, setBezig] = useState(false);
  const zet = <K extends keyof Partner>(k: K, v: Partner[K]) => setP((x) => ({ ...x, [k]: v }));
  const veld = (k: "naam" | "regio" | "plaats" | "adres" | "telefoon" | "email" | "website", label: string, hint = "") => (
    <label style={{ display: "block", margin: ".5rem 0" }}>{label}
      <input style={{ width: "100%" }} value={p[k] ?? ""} placeholder={hint} onChange={(e) => zet(k, e.target.value)} />
    </label>
  );

  async function bewaar() {
    setErr("");
    if (p.naam.trim().length < 2) return setErr("Vul de naam in.");
    if (p.regio.trim().length < 2) return setErr("Vul de regio in.");
    if (p.website && !p.website.startsWith("https://")) return setErr("Een website begint met https://");
    setBezig(true);
    const omschrijving = Object.fromEntries(Object.entries(p.omschrijving).filter(([, v]) => v.trim()));
    const { error } = await supabase.rpc("admin_partner_bewaar", { p_id: p.id || null, p: { ...p, omschrijving } });
    setBezig(false);
    if (error) setErr(errText(error)); else klaar();
  }

  return (
    <div className="card">
      <h3>{p.id ? "Partner aanpassen" : "Partner toevoegen"}</h3>
      <div className="row">
        <label>Land <select value={p.land} onChange={(e) => zet("land", e.target.value)}>
          {Object.entries(LANDEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Soort <select value={p.soort} onChange={(e) => zet("soort", e.target.value)}>
          {Object.entries(SOORTEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      {veld("regio", "Regio", "bijvoorbeeld Costa Blanca")}
      {veld("naam", "Naam van het bedrijf")}
      {veld("plaats", "Plaats")}
      {veld("adres", "Adres (mag leeg)")}
      {veld("telefoon", "Telefoon", "+34 ...")}
      {veld("email", "E-mail van het bedrijf")}
      {veld("website", "Website", "https://...")}
      <p style={{ margin: ".5rem 0 .25rem" }}>Spreekt</p>
      <div className="row">
        {Object.entries(TALEN).map(([k, v]) => (
          <label key={k}><input type="checkbox" checked={p.talen.includes(k)}
            onChange={(e) => zet("talen", e.target.checked ? [...p.talen, k] : p.talen.filter((t) => t !== k))} /> {v}</label>
        ))}
      </div>
      <p style={{ margin: ".75rem 0 .25rem" }}>Korte tekst voor gezinnen (wat doen ze, voor wie). Per taal; leeg = de Nederlandse tekst.</p>
      {TEKST_TALEN.map((t) => (
        <label key={t} style={{ display: "block", margin: ".4rem 0" }}>{TALEN[t]}
          <textarea rows={3} style={{ width: "100%" }} maxLength={600} value={p.omschrijving[t] ?? ""}
            onChange={(e) => zet("omschrijving", { ...p.omschrijving, [t]: e.target.value })} />
        </label>
      ))}
      <div className="row" style={{ margin: ".5rem 0" }}>
        <label><input type="checkbox" checked={p.actief} onChange={(e) => zet("actief", e.target.checked)} /> Actief</label>
        <label>Betaald tot <input type="date" value={p.betaald_tot ?? ""} onChange={(e) => zet("betaald_tot", e.target.value)} /></label>
      </div>
      <label style={{ display: "block", margin: ".5rem 0" }}>Notitie (alleen voor beheer: afspraken, prijs, contactpersoon)
        <textarea rows={3} style={{ width: "100%" }} value={p.notitie ?? ""} onChange={(e) => zet("notitie", e.target.value)} />
      </label>
      {err && <div className="error">{err}</div>}
      <div className="row">
        <button disabled={bezig} onClick={bewaar}>Bewaren</button>
        <button className="secondary" onClick={klaar}>Annuleren</button>
      </div>
    </div>
  );
}
