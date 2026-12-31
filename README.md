# FuzzCircuit

Virtapiirien piirto- ja simulointityökalu fysiikan opetukseen: piirrä kytkentäkaavio, ja se toimii.

- **Komponentit:** paristo, jännitelähde (säädettävä), vaihtojännite, vastus, säätövastus, lamppu, kytkin, sulake, virta- ja jännitemittari, diodi, LED, kondensaattori, käämi, NPN-transistori, rele, käyttöjännite ja GND.
- **Piirtäminen:** vedä komponentti paletista tai klikkaa sitä ja sitten piirtoaluetta. Johdin alkaa klikkaamalla komponentin päätä
  (tai Johdin-työkalulla mitä tahansa kohtaa) ja kulkee klikattujen pisteiden kautta. Se on valmis, kun se osuu komponenttiin tai johtimeen,
  tai Enterillä. Esc peruu ja askelpalautin poistaa viimeisen pisteen. Johtimen päälle pudotettu komponentti kytkeytyy siihen, ja johtimet seuraavat siirrettävää komponenttia. Myös johtimien liitoskohtia, päitä ja kulmia voi raahata.
  Risteävät johtimet ovat yhteydessä vain, jos risteyksessä on piste.
- **Pyyhekumi** poistaa komponentin tai johtimen klikkaamalla tai useita vetämällä niiden yli.
- **Mittapää** mittaa johtimen pisteen potentiaalin ja virran vaikuttamatta piiriin. Potentiaali on 0 V jännitelähteen miinusnavassa, ja 0 V -merkin voi raahata muualle piiriin. Kuvaaja aukeaa alas ja toimii myös paristopiireissä.
- **Näkymä-napit** oikean paneelin yläreunassa: lukemat, nimet, arvot, komponenttien navat (plusmerkit) ja virta. Nimet ja arvot vaihtuvat kaikille komponenteille ja koskevat myös uusia.
  Yksittäisen komponentin nimen ja arvon voi valita komponentti-ikkunasta.
- **Käynnistys ja pysäytys:** pysäytetyssä piirissä ei ole virtaa, ja käynnistys aloittaa alusta. Tauko jäädyttää hetken.
- **Oskilloskooppi:** valitse komponentti ja rastita jännite tai virta. Valinta näkyy, kun piirissä on kondensaattori, käämi tai vaihtojännite.
  Alareunan palkki näyttää ja piilottaa oskilloskoopin, ja valitut käyrät säilyvät. Korkeutta säädetään vetämällä kahvasta kaavion ja oskilloskoopin välissä, ja kaksoisklikkaus palauttaa sen.
- **Demo** piilottaa kaiken muun paitsi kytkentäkaavion, oskilloskoopin sekä tauko- ja pysäytysnapin. Leveällä näytöllä oskilloskooppi on kaavion vieressä. Rasti tai Esc lopettaa.
- **Liukusäädin kaaviossa:** kun jännitelähteen tai säätövastuksen valitsee, sen alle tulee säädin.
- **NPN-transistori:** Ebersin ja Mollin malli, virtavahvistus β on säädettävissä. Paneeli näyttää U_BE:n, U_CE:n, I_B:n ja I_C:n. Transistori ei pala.
- **Käyttöjännite ja GND:** yksinapaisia symboleja. Kaikki GND-symbolit ovat samaa pistettä, jonka potentiaali on 0 V, ja käyttöjännite on ideaalinen jännitelähde sen ja oman napansa välissä.
- **Rele:** käämissä on 100 Ω ja 0,1 H, ja vaihtokosketin vaihtaa asentoa säädettävällä vetovirralla noin 5 ms:n viiveellä. Se palaa lepoasentoon vasta, kun virta on alle puolet vetovirrasta.
- **Sulake:** palaa, kun virta on yli nimellisvirran (1 A), ja katkaisee piirin. Suuri ylivirta polttaa sen heti, pieni vasta hetken päästä. Uuden saa samoin kuin LEDin.
- **LED:** värin mukaan eri kynnysjännite. Liian suuri virta polttaa LEDin, ja sen voi vaihtaa uuteen. Pysäytä-nappi korjaa kaikki palaneet. Suurin virta (30 mA) ja palaminen ovat nimellisarvoissa.
- **Virtamittarin yksikkö:** automaattinen, mA tai A. Valitse mittari ja sitten yksikkö paneelista.
- **Vaihtovirta:** mittarit näyttävät tehollisarvoja. Nopeassa vaihtovirrassa virran pallerot värähtelevät paikallaan. Aikaa voi hidastaa, jolloin virran suunnan vaihtelun näkee.
- **Jakaminen:** kuva leikepöydälle, PNG tai SVG. Linkki sisältää koko piirin #-osassaan, joten se ei mene palvelimelle.

| Näppäin | Toiminto |
|---|---|
| R / F | Käännä / vaihda navat |
| W / E / V / H / Esc | Johdin / pyyhekumi / valinta / näkymän siirto (käsi) / peruuta |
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
| `public/panel.js` | Komponentin arvot ja lukemat |
| `public/scope.js`, `axis.js` | Oskilloskooppi ja sen pystyasteikko |
| `public/examples.js` | Valmiit esimerkkipiirit |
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

Cloudflare julkaisee jokaisen `main`-haaraan viedyn muutoksen osoitteeseen fuzzcircuit.app. Komentoa `npm run deploy` tarvitaan vain, jos haluaa julkaista käsin.
