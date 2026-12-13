import { useEffect, useRef, useState } from "react";
import { errText, supabase } from "./supabase";

// Foto's ter controle: de app zag misschien nog een gezicht zonder smiley.
// Je ziet de foto zoals de ouder hem afdekte (verkleind, zonder locatiegegevens; er bestaat geen origineel).
// Tik op een gezicht om er een smiley op te zetten (tik op je eigen smiley om hem weg te halen).
// Bij goedkeuren met smileys komt er een nieuwe versie en wordt de oude meteen gewist.
// Foto's die 14 dagen blijven liggen, verdwijnen vanzelf.

export interface ControleFoto {
  id: string; plek_ref: string; plek_naam: string | null; bestand: string; breedte: number | null; hoogte: number | null;
  created_at: string; gezichten_vervaagd: number; open_gezichten: number; nummer: number | null;
}
interface Smiley { x: number; y: number; r: number }

const d = (s: string) => new Date(s).toLocaleDateString("nl-NL");

// Ruimt verlopen foto's op (ook het bestand) en geeft het aantal foto's ter controle terug.
export async function telControle(): Promise<number> {
  const { data: weg } = await supabase.rpc("admin_plek_fotos_opruimen");
  const paden = (weg as string[] | null) ?? [];
  if (paden.length) await supabase.storage.from("plek-fotos").remove(paden);
  const { data } = await supabase.rpc("admin_plek_fotos_controle");
  return ((data as ControleFoto[] | null) ?? []).length;
}

function tekenSmiley(ctx: CanvasRenderingContext2D, v: Smiley) {
  const s = v.r;
  ctx.save();
  ctx.beginPath();
  ctx.arc(v.x, v.y, s, 0, Math.PI * 2);
  ctx.fillStyle = "#f6c945";
  ctx.fill();
  ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.strokeStyle = "#d9a21b";
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle = "#3b2f1e";
  for (const dx of [-0.35, 0.35]) {
    ctx.beginPath();
    ctx.ellipse(v.x + dx * s, v.y - 0.22 * s, 0.09 * s, 0.13 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.lineWidth = Math.max(2, s * 0.08);
  ctx.lineCap = "round";
  ctx.arc(v.x, v.y + 0.02 * s, 0.45 * s, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

export default function FotosControle({ bijgewerkt }: { bijgewerkt: (n: number) => void }) {
  const [rows, setRows] = useState<ControleFoto[]>([]);
  const [err, setErr] = useState("");
  const [geladen, setGeladen] = useState(false);

  async function load() {
    setErr("");
    const n = await telControle();
    const { data, error } = await supabase.rpc("admin_plek_fotos_controle");
    if (error) return setErr(errText(error));
    const lijst = (data as ControleFoto[]) ?? [];
    setRows(lijst);
    setGeladen(true);
    bijgewerkt(Math.max(n, lijst.length));
  }
  useEffect(() => { load(); }, []);

  return (
    <div className="card">
      <p className="muted">Bij deze foto's zag de app misschien nog een gezicht zonder smiley. Ze staan nog niet online.
        Tik op elk gezicht dat nog open staat om er een smiley op te zetten, en keur de foto dan goed. Foto's die 14 dagen
        blijven liggen, verdwijnen vanzelf.</p>
      {err && <div className="error">{err}</div>}
      {geladen && rows.length === 0 && <p className="muted">Geen foto's om te controleren.</p>}
      {rows.map((f) => <ControleKaart key={f.id} f={f} klaar={load} fout={setErr} />)}
    </div>
  );
}

// Ook gebruikt bij gemelde foto's: staat er iemand herkenbaar op, dan zet je er een smiley op in plaats van de foto
// weg te halen (gemeld = true).
export function ControleKaart({ f, klaar, fout, gemeld = false }: { f: ControleFoto; klaar: () => void; fout: (s: string) => void; gemeld?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [beeld, setBeeld] = useState<ImageBitmap | null>(null);
  const [smileys, setSmileys] = useState<Smiley[]>([]);
  const [grootte, setGrootte] = useState(14); // straal in procent van de korte zijde
  const [bezig, setBezig] = useState(false);

  // Foto ophalen als bestand, zodat we erop kunnen tekenen.
  useEffect(() => {
    let stop = false;
    (async () => {
      const { data, error } = await supabase.storage.from("plek-fotos").download(f.bestand);
      if (error || !data) return fout(error ? errText(error) : "Foto niet gevonden");
      const bmp = await createImageBitmap(data);
      if (!stop) setBeeld(bmp);
    })();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.bestand]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !beeld) return;
    c.width = beeld.width;
    c.height = beeld.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(beeld, 0, 0);
    for (const s of smileys) tekenSmiley(ctx, s);
  }, [beeld, smileys]);

  function tik(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvas.current;
    if (!c || !beeld) return;
    const r = c.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * beeld.width;
    const y = ((e.clientY - r.top) / r.height) * beeld.height;
    const raak = smileys.findIndex((s) => (x - s.x) ** 2 + (y - s.y) ** 2 <= s.r ** 2);
    if (raak >= 0) setSmileys(smileys.filter((_, i) => i !== raak));
    else setSmileys([...smileys, { x, y, r: Math.max(12, Math.min(beeld.width, beeld.height) * grootte / 100) }]);
  }

  async function keur() {
    const c = canvas.current;
    if (!c || !beeld) return;
    if (!smileys.length && !confirm("Goedkeuren zonder extra smileys? Doe dit alleen als er niemand herkenbaar op staat.")) return;
    setBezig(true);
    try {
      let nieuw: string | null = null;
      if (smileys.length) {
        const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.85));
        if (!blob) throw new Error("De foto kon niet worden opgeslagen.");
        const map = f.bestand.split("/")[0];
        nieuw = `${map}/${crypto.randomUUID()}.jpg`;
        const up = await supabase.storage.from("plek-fotos").upload(nieuw, blob, { contentType: "image/jpeg", upsert: false });
        if (up.error) throw up.error;
      }
      const { data, error } = await supabase.rpc("admin_keur_plek_foto", { p_foto_id: f.id, p_nieuw_bestand: nieuw });
      if (error) {
        if (nieuw) await supabase.storage.from("plek-fotos").remove([nieuw]);
        throw error;
      }
      // De oude versie (met het open gezicht) meteen wissen.
      if (data) await supabase.storage.from("plek-fotos").remove([data as string]);
      klaar();
    } catch (x) {
      fout(errText(x));
    } finally {
      setBezig(false);
    }
  }

  async function weg() {
    if (!confirm("Foto definitief verwijderen?")) return;
    const { data, error } = await supabase.rpc("verwijder_plek_foto", { p_foto_id: f.id });
    if (error) return fout(errText(error));
    if (data) await supabase.storage.from("plek-fotos").remove([data as string]);
    klaar();
  }

  return (
    <div className="card">
      <p>{f.nummer && <b>NM-{String(f.nummer).padStart(6, "0")} · </b>}<b>{f.plek_naam ?? f.plek_ref}</b></p>
      {gemeld ? <p className="muted">Tik op elk herkenbaar gezicht. Opslaan zet de foto met smileys terug op de kaart; de oude versie wordt gewist.</p>
      : <p className="muted">Geplaatst {d(f.created_at)} · {f.gezichten_vervaagd} smiley(s) van de ouder
        {f.open_gezichten > 0 ? ` · app zag nog ${f.open_gezichten} mogelijk gezicht(en)` : " · nakijken lukte niet op het toestel"}</p>}
      {beeld ? (
        <canvas ref={canvas} onPointerUp={tik} style={{ width: "100%", maxWidth: 520, borderRadius: 10, cursor: "crosshair", touchAction: "manipulation" }}
          aria-label="Foto. Tik op een gezicht om er een smiley op te zetten." />
      ) : <p className="muted">Foto laden…</p>}
      <label style={{ display: "block", margin: ".5rem 0" }}>
        Grootte nieuwe smiley: <input type="range" min={3} max={25} value={grootte} onChange={(e) => setGrootte(Number(e.target.value))} />
      </label>
      <div className="row" style={{ flexWrap: "wrap", gap: ".5rem" }}>
        <button disabled={bezig || !beeld} onClick={keur}>{smileys.length ? `Opslaan met ${smileys.length} smiley(s) en ${gemeld ? "terugzetten" : "goedkeuren"}` : gemeld ? "Terugzetten zonder smiley" : "Goedkeuren"}</button>
        {smileys.length > 0 && <button className="secondary" onClick={() => setSmileys(smileys.slice(0, -1))}>Laatste smiley weg</button>}
        <button className="secondary" disabled={bezig} onClick={weg}>Verwijderen</button>
      </div>
    </div>
  );
}
