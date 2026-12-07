# PlanWerk V2 — Luxe AI Studie-OS (100% Gratis)

Een minimalistisch, luxe studieplatform waarin **uitsluitend prioriteiten kleur hebben** (Hoog / Midden / Laag), met Light & Obsidian Dark Mode, `Cmd+K` Command Palette, een zelflerend AI-model, Toetsweek Planner, Schoolrooster, Vakanties en Afleiding-Blokker.

## Nieuw in V2
- **Obsidian Dark Mode & Light Mode** + **`⌘K` / `Ctrl+K` Command Palette** voor razendsnelle navigatie
- **Toetsweek Planner (AI Spaced Repetition)**: voeg toetsen met weging en leertijd toe en genereer met 1 klik gespreide leerblokken (samenvatten, oefenen, zwakke punten, proeftoets) met gereedheidsmeter
- **Schoolrooster (Ma–Vr)**: volledig lesrooster met lokalen en tijden; de AI ziet per dag exact hoe laat je laatste lesuur eindigt
- **Zelf tijden opgeven voor alles**: eigen studietijden per weekdag (Ma–Zo), eigen avondeten-blok, eigen korte/lange pauzeduur, sportbuffer en vastgepinde taken op een exact tijdstip
- **Vakanties & Vrije Dagen**: volledig vrij (0 min) of lichte vakantiemodus (max X min/dag)
- **Afleiding-Blokker, Focus Soundscapes & Inzichten**: log je afleidingspunten met tegenmaatregelen (ook live tijdens de Focus Timer), schakel gratis ingebouwde **Bruine Ruis / Zachte Regen / 40Hz Binaural** in, gebruik de **Brain Dump**, en volg je **Studie-streak**, **Focus-Score** en **7-daagse weekgrafiek**

## Kernfuncties (V1 + V2)
- Eigen account & 4-stappen eerste-login AI-instelling
- Zelflerend AI-model (`server/aiEngine.js`) voor taakduur, pauzes en concentratieduur
- Dagelijks *"Vandaag sowieso doen"* AI-overzicht + Einde-van-de-dag tempo-analyse
- Automatische na-school check-in (*"Heb je nog huiswerk?" → aantal vakken → N invulvakjes → automatisch inplannen*)
- Sport & Google Agenda (`.ics` link of bestand)
- Studiehulp Chat gekoppeld aan je eigen PDF-uploads en websites + volledig vakkenbeheer

## Lokaal starten
```bash
npm install
npm run build
npm start
```
Open daarna `http://localhost:3001`.

## Gratis online zetten (Render.com)
1. Ga naar [render.com](https://render.com) en log gratis in met GitHub.
2. Kies **New → Blueprint** en selecteer `Jelmerrtjee/Plan-app`.
3. Render leest `render.yaml` en zet PlanWerk V2 gratis online.
