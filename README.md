# PlanWerk — Slimme AI Schoolwerkplanner (100% Gratis)

Minimalistische web-app voor het plannen van schoolwerk met prioriteiten, een eigen zelflerend AI-model voor tijd/moeilijkheid/concentratie, Google Agenda sport-integratie, dagelijkse na-school check-in en een Studiehulp Chat gekoppeld aan je eigen PDF's en websites.

## Functies
- **Eigen account & 4-stappen eerste-login onboarding** (schooltijden, concentratieduur, vakken, sport/Google Agenda, hulpmiddelen)
- **Zelflerend AI-model** (`server/aiEngine.js`): schat studietijd & pauzes in op basis van grootte, moeilijkheid en geleerd vaktempo, en past zich automatisch aan via de live focus-timer
- **Minimalistische UI**: rustig design waarin uitsluitend prioriteiten (Hoog / Midden / Laag) kleur hebben
- **Na-school check-in**: vraagt elke middag na school of je huiswerk hebt → voor hoeveel vakken → opent precies zoveel invulvakjes → plant alles automatisch in
- **Einde-van-de-dag terugblik**: snel overzicht van wat je hebt gedaan, of je tempo goed was en wat de AI heeft geleerd
- **Sport & Google Agenda**: gratis synchronisatie via Google Agenda `.ics`-link of `.ics`-bestand + vaste sportmomenten met buffer
- **Studiehulp Chat & Hulpmiddelen**: upload PDF's en sla uitlegwebsites op per vak; zeg *"Ik snap Natuurkunde niet"* en de AI geeft direct jouw eigen PDF's en websites terug

## Lokaal starten
```bash
npm install
npm run build
npm start
```
Open daarna `http://localhost:3001` in je browser.

Voor ontwikkeling (hot-reload):
```bash
npm run dev
```

## Gratis online zetten (Render.com)
1. Ga naar [render.com](https://render.com) en log gratis in met GitHub.
2. Kies **New → Blueprint** en selecteer deze repository (`Jelmerrtjee/Plan-app`).
3. Render leest automatisch `render.yaml` en zet je app gratis online op een eigen webadres.
