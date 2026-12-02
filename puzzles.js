// Lijst met de puzzels die je in de app kunt kiezen.
//
// name – naam die in de keuzelijst staat
// file – GLB-bestand (relatief aan index.html)
//
// Elk onderdeel (direct kind van het object in het GLB) wordt een puzzelstukje.
// De positie van het onderdeel in het bestand is de juiste plek in het object.

export const puzzles = [
  // Schoolgebouw Avans Tilburg: ruimtelijk in 6 stukken gesneden
  { name: 'Avans Tilburg (school) – 6 stukken', file: './models/avans-tilburg-6.glb' },

  // Kerken: ruimtelijk in 4, 6 of 8 stukken gesneden
  { name: 'Sint Petruskerk Uden – 4 stukken',   file: './models/sint-petrus-4.glb' },
  { name: 'Sint Petruskerk Uden – 6 stukken',   file: './models/sint-petrus-6.glb' },
  { name: 'Sint Petruskerk Uden – 8 stukken',   file: './models/sint-petrus-8.glb' },
  { name: 'Notre-Dame (AI) – 4 stukken',        file: './models/notre-dame-4.glb' },
  { name: 'Notre-Dame (AI) – 6 stukken',        file: './models/notre-dame-6.glb' },
  { name: 'Notre-Dame (AI) – 8 stukken',        file: './models/notre-dame-8.glb' },

  // Bouwplaatsobjecten: het object zelf bestaat uit 4 tot 8 onderdelen
  { name: 'Hoogwerker (cherry-picker)',          file: './models/cherry-picker.glb' },
  { name: 'Minigraver (mini-excavator)',         file: './models/mini-excavator.glb' },
  { name: 'Compressor (air-compressor)',         file: './models/air-compressor.glb' },
  { name: 'Verkeerslicht (temp. traffic light)', file: './models/temporary-traffic-light.glb' },
  { name: 'Gereedschapskist (tool-chest)',       file: './models/tool-chest.glb' },
  { name: 'Trilwals (road-roller)',              file: './models/road-roller.glb' },
  { name: 'Lichttoren (lighting-tower)',         file: './models/lighting-tower.glb' },
  { name: 'Pijlbord (arrow-board)',              file: './models/arrow-board.glb' }
];
