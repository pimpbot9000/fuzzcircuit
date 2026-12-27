# FuzzCircuit

Virtapiirien piirto- ja simulointityökalu fysiikan opetukseen: piirrä kytkentäkaavio, ja se toimii.

- **Komponentit:** paristo, vaihtojännite, vastus, säätövastus, lamppu, kytkin, virta- ja jännitemittari, diodi, LED, kondensaattori ja käämi.
- **Piirtäminen:** vedä komponentti paletista tai klikkaa sitä ja sitten piirtoaluetta. Johdin alkaa klikkaamalla komponentin päätä
  (tai Johdin-työkalulla mitä tahansa kohtaa) ja kulkee klikattujen pisteiden kautta. Se on valmis, kun se osuu komponenttiin tai johtimeen,
  tai Enterillä. Esc peruu ja askelpalautin poistaa viimeisen pisteen. Johtimen päälle pudotettu komponentti kytkeytyy siihen, ja johtimet seuraavat siirrettävää komponenttia.
  Risteävät johtimet ovat yhteydessä vain, jos risteyksessä on piste.
- **Pyyhekumi** poistaa komponentin tai johtimen klikkaamalla tai useita vetämällä niiden yli.
- **Nimet ja arvot:** komponentin nimen ja arvon näkymisen kaaviossa voi valita komponentti-ikkunasta, myös usealle kerralla.
- **Käynnistys ja pysäytys:** pysäytetyssä piirissä ei ole virtaa, ja käynnistys aloittaa alusta. Tauko jäädyttää hetken.
- **Mittaaminen:** **Kirjaa mittaus** tallentaa mittareiden lukemat taulukkoon, jonka voi kopioida tai avata [FuzzPlotissa](https://fuzzplot.app).
- **Oskilloskooppi:** valitse komponentti ja rastita jännite tai virta. Valinta näkyy, kun piirissä on kondensaattori, käämi tai vaihtojännite.
- **Vaihtovirta:** mittarit näyttävät tehollisarvoja. Aikaa voi hidastaa, jolloin virran suunnan vaihtelun näkee.
- **Jakaminen:** kuva leikepöydälle, PNG tai SVG. Linkki sisältää koko piirin #-osassaan, joten se ei mene palvelimelle.

| Näppäin | Toiminto |
|---|---|
| R / F | Käännä / vaihda navat |
| W / E / V / Esc | Johdin / pyyhekumi / valinta / peruuta |
| Delete, Ctrl+Z, Ctrl+Y, Ctrl+D, Ctrl+A | Poista, kumoa, tee uudelleen, monista, valitse kaikki |
| Nuolet, välilyönti | Siirrä valittuja, käynnistä tai pysäytä aika |
| Välilyönti + veto, rulla | Siirrä ja suurenna näkymää |

## Näin se toimii

Pelkkiä staattisia tiedostoja: ei palvelinkoodia, käännösvaihetta eikä kirjastoja.

| Tiedosto | Tehtävä |
|---|---|
| `public/solver.js` | Laskenta: solmupistemenetelmä, epälineaariset komponentit ja aika (TR-BDF2) |
| `public/model.js` | Kaavio: komponentit, johtimet, liitokset, johtimien reititys |
| `public/symbols.js` | Piirrosmerkit SVG:nä |
| `public/editor.js` | Hiiri, kosketus ja näkymän siirto |
| `public/panel.js` | Komponentin arvot ja mittaustaulukko |
| `public/scope.js` | Oskilloskooppi |
| `public/examples.js` | Valmiit esimerkkipiirit |
| `public/fuzzplot.js` | Linkki FuzzPlotiin (sama muoto kuin FuzzMotionissa) |
| `public/i18n.js`, `format.js` | Tekstit suomeksi ja englanniksi, lukujen esitys |
| `public/app.js` | Yhdistää osat: historia, tallennus, animaatio, jakaminen |

## Kehitys ja julkaisu

```bash
npm test
```

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run deploy
```

Julkaisu tarvitsee Cloudflare-tilin. Oma osoite (fuzzcircuit.app) liitetään Workeriin Cloudflaren asetuksista.
