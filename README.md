# Nestmundo beheer (admin.nestmundo.com)

Beheeromgeving voor het Nestmundo-team.

- Inloggen met e-mail en wachtwoord, daarna een code uit een authenticator-app (MFA).
  De tweede stap staat **voorlopig uit** (schakelaar in Supabase). Weer aan zetten in de SQL Editor:
  `update public.platform_settings set admin_mfa_required = true;`
  De database geeft beheergegevens alleen vrij na deze tweede stap.
- **Overzicht**: aantal gezinnen, actieve gebruikers (vandaag, 7 en 30 dagen), ouders, kinderen, opa's en oma's,
  leersessies en open tickets.
- **Statistieken**: groei (nieuwe gezinnen per week, van aanmelding tot actief kind, nog actief na 7 en 30 dagen),
  zoekcijfers uit Google Search Console (vertoningen, klikken, zoekwoorden, pagina's), populairste en nooit gespeelde spellen per leeftijdsgroep, leren en waar kinderen vastlopen, uitjes en techniek.
  Alleen opgetelde cijfers; een leeftijdsgroep met minder dan 3 kinderen blijft leeg.
- **Websitebezoek**: onze eigen bezoekersteller voor www.nestmundo.com (in plaats van Google Analytics en Hotjar):
  bezoeken, paginaweergaven, tijd en scrolldiepte per pagina, waar bezoekers vandaan komen, regio (via tijdzone),
  apparaat en taal, plus een heatmap per pagina en apparaat (klikken en tot waar bezoekers scrollen).
  Zonder cookies, IP-adressen of bezoekers-ID; gegevens worden na 400 dagen gewist.
- **Werkgevers**: offerteaanvragen van werkgevers via nestmundo.com/werkgevers, met status (gemaild, offerte verstuurd, klant) en een pushbericht bij een nieuwe aanvraag.
- **Aanbrengers**: partneraanmeldingen via nestmundo.com/partners goedkeuren (code en geheime link naar hun overzicht maken), commissie per partner (wacht, vrij, uitbetaald) en uitbetalingen vastleggen, gezinnen die anderen uitnodigen, gratis maanden die met de hand moeten, codes uitzetten en de instellingen (korting, commissie, wachttijd). Knop "Beloningen nu geven" roept de serverfunctie `aanbreng` aan.
- **Gezinnen**: lijst met zoeken op naam of e-mail.
- **Supporttickets**: vragen van ouders lezen, beantwoorden en sluiten.
- **Taalcoaches**: aanmeldingen screenen (identiteit, gesprek/proefles, VOG of Certificado met datum van afgifte; een jaar geldig),
  goedkeuren, pauzeren of afwijzen, en meldingen van gezinnen afhandelen (elke melding zet de coach meteen op pauze).
  Knop om uitbetalingen aan coaches en terugbetalingen aan gezinnen opnieuw te verwerken.

- **Taalcontrole**: moedertaalsprekers (taalcontroleurs) lopen per taal alle teksten uit de taalpakketten na, naast een
  vergelijkingstaal, met de opname van de stem (Nesto). Groen = goed; rood = niet goed, met een opmerking en eventueel de juiste
  tekst en/of hoe het moet klinken. Dan wordt meteen een nieuwe versie van de opname gemaakt; die staat daarna bovenaan bij
  "te doen" met versie 1 (en de opmerking) ernaast. Nieuwe of gewijzigde teksten (nieuwe lessen, spellen) staan vanzelf weer bij "te doen".
  Beheerders voegen controleurs toe (naam, e-mail, talen, uurprijs, tijdelijk wachtwoord), zien per taal wat er openstaat,
  de gewerkte uren en wat er nog betaald moet worden ("Uitbetaald" markeert de afgesloten uren).
  Een controleur logt hier in en ziet alleen het controlescherm, in de eigen taal (teksten uit de taalpakketten, `ui.taalcontrole.*`),
  zonder tweede stap en zonder gegevens van gezinnen. De klok loopt zolang de controleur bezig is en stopt na 10 minuten niets doen.

De database (tabellen, beveiliging en functies) staat in de repository `Nestmundo.com-app`, map `supabase/`.
De sessie blijft alleen in het geopende tabblad bewaard.

## Instellingen (Vercel)

| Naam | Waarde |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://pnudjevqmhnqdcarcuor.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | de publishable key (openbaar) |

## Beheerder maken

Een account wordt beheerder met dit commando in de SQL-editor van Supabase (vervang het e-mailadres):

```sql
update public.profiles set platform_role = 'admin'
where id = (select id from auth.users where email = 'jouw@email.nl');
```
