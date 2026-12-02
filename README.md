# Suprise – bouwplaats- en kerkenpuzzel (WebVR)

Een WebXR-puzzel: je legt losse onderdelen van een object terug op hun plek.
Werkt in de desktopbrowser en in de Meta Quest 3-browser. Geen build-stap nodig:
plain HTML + JavaScript met Three.js vanaf een CDN.

## Bestanden

| Bestand | Inhoud |
|---|---|
| `index.html` | Pagina, importmap voor Three.js, keuzelijst, status en reset-knop |
| `app.js` | Scène, tafel, laden van GLB's, drag & drop (muis én VR-controllers), snappen, eindcontrole |
| `puzzles.js` | Lijst met de puzzels in de keuzelijst (naam + GLB-bestand) |
| `models/` | De GLB-modellen voor de puzzels |

## Puzzels

- **Sint Petruskerk Uden** en **Notre-Dame (AI)**: elk in 4, 6 of 8 ruimtelijke stukken.
  De stukken zijn groepen van losse blokjes uit het oorspronkelijke model (k-means op de positie van de blokjes).
- **Bouwplaatsobjecten** (hoogwerker, minigraver, compressor, enz.): elk onderdeel van het object is een stukje.

## Lokaal draaien (desktop)

ES-modules werken niet via `file://`, dus start een lokale server in deze map:

```bash
python3 -m http.server 8000
```

Open daarna `http://localhost:8000` in Chrome of Edge. Kies een puzzel in de keuzelijst.
Sleep een stukje met de muis naar de juiste plek (de witte omtrek). Vlakbij = vastklikken.

## Bediening

- **Stuk pakken en leggen:** klik op een stuk en sleep (desktop), of trigger ingedrukt houden (VR).
- **Stuk draaien:** scrollwiel of Q/E terwijl je het vasthoudt of erover zweeft (desktop); joystick terwijl je het vasthoudt (VR).
- **Puzzel draaien:** sleep over de achtergrond of gebruik de pijltjestoetsen (desktop); joystick zonder stuk in de hand (VR). Zo bekijk je de puzzel van alle kanten.

## Testen op de Quest 3

WebXR vereist een veilige verbinding. Zet de map op een HTTPS-host (bijv. GitHub Pages of Netlify) en open de URL in de Quest-browser. Klik daarna op **Enter VR**.
In VR: richt met een controller op een stukje, houd de trigger ingedrukt om het te pakken en laat los om het te plaatsen.
In VR wordt de eerste puzzel in de lijst geladen. De keuzelijst en status zijn alleen op het scherm zichtbaar, niet in VR.

## Nieuwe puzzel toevoegen

1. Zet het GLB in `models/`.
2. Voeg een regel toe aan `puzzles.js`.

Een GLB werkt als puzzel als het object één root-node heeft met als directe kinderen de stukjes.
Het middelpunt van elk stuk (`translation`) is de juiste plek in het samengestelde object.

## Bekende beperkingen

- Stukjes kunnen niet gedraaid worden.
- Stukjes kunnen niet op elkaar gestapeld worden (geen fysica).
- "Opnieuw schudden" werkt alleen op desktop; in VR is er nog geen reset.
- De kerkstukken zijn ruimtelijke clusters, dus een stuk kan uit losse delen bestaan die niet direct aan elkaar zitten.
- Nog niet getest in een echte browser of op de Quest (zie hieronder).
