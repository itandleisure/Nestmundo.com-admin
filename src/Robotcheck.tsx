// Robotcheck met Cloudflare Turnstile bij aanmelden, inloggen en wachtwoord vergeten.
// Supabase controleert het token (Authentication > Attack Protection > CAPTCHA, met de geheime sleutel).
// Meestal ziet een mens niets: alleen bij twijfel verschijnt er een vakje om aan te vinken.
// Turnstile gebruikt geen advertentiecookies. Een token werkt één keer: na elke poging een nieuw.
import { useEffect, useRef, useState } from "react";

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "0x4AAAAAAGoHFATuyEUS9fYx";
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: Turnstile } }

let laden: Promise<Turnstile> | null = null;
function laadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!laden) {
    laden = new Promise((ok, mis) => {
      const s = document.createElement("script");
      s.src = SCRIPT; s.async = true; s.defer = true;
      s.onload = () => (window.turnstile ? ok(window.turnstile) : mis(new Error("turnstile")));
      s.onerror = () => { laden = null; mis(new Error("turnstile")); };
      document.head.appendChild(s);
    });
  }
  return laden;
}

export const ROBOT_WACHT = "Even geduld, we controleren nog of je geen robot bent. Probeer het over een paar seconden opnieuw.";

function Robotcheck({ onToken }: { onToken: (t: string | null) => void }) {
  const vak = useRef<HTMLDivElement>(null);
  const [fout, setFout] = useState(false);
  useEffect(() => {
    let id: string | null = null;
    let weg = false;
    laadTurnstile().then((ts) => {
      if (weg || !vak.current) return;
      id = ts.render(vak.current, {
        sitekey: SITE_KEY,
        language: "nl",
        appearance: "interaction-only",
        callback: (t: string) => { setFout(false); onToken(t); },
        "expired-callback": () => onToken(null),
        "error-callback": () => { setFout(true); onToken(null); },
      });
    }).catch(() => setFout(true));
    return () => { weg = true; if (id && window.turnstile) window.turnstile.remove(id); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div ref={vak} style={{ marginTop: ".5rem" }} />
      {fout && <p className="muted" style={{ fontSize: ".85rem" }}>De robotcheck laadt niet. Staat er een advertentieblokker aan? Zet die voor deze pagina uit en laad de pagina opnieuw.</p>}
    </>
  );
}

// Gebruik: const rc = useRobotcheck(); zet {rc.element} in het formulier, geef rc.token mee als
// captchaToken en roep rc.reset() aan na elke poging.
export function useRobotcheck() {
  const [token, setToken] = useState<string | null>(null);
  const [ronde, setRonde] = useState(0);
  return {
    token,
    reset: () => { setToken(null); setRonde((r) => r + 1); },
    element: <Robotcheck key={ronde} onToken={setToken} />,
  };
}
