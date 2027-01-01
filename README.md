# Trazada

Simulador de carreras que se juega en el navegador, en computadora, tablet y teléfono. Cinco autos, cinco circuitos reales, modificación completa y rivales controlados por la máquina.

Es un juego original: los autos, sus marcas y los patrocinadores son ficticios. No está afiliado ni respaldado por ningún fabricante, circuito, campeonato ni otro videojuego. Los nombres de los circuitos solo indican el lugar que recrean.

## Qué incluye

- **Autos:** Lince 1.6T (compacto, tracción delantera), Áurea GT (clásico, trasera), Brontes V8 (muscle, trasera), Vanta S (superdeportivo, total) y Ciclón C1 (carreras GT, trasera).
- **Circuitos:** Mónaco, Nürburgring GP, Laguna Seca, Monza y Suzuka, con trazado y desniveles tomados de datos geográficos.
- **Modificación:** motor, turbo, peso, neumáticos, frenos, caja, nueve ajustes finos, aerodinámica, pintura y ruedas. Cada cambio recalcula aceleración, frenada, agarre y equilibrio con la misma física de la pista, y estima la vuelta. Cada circuito tiene su altura y dureza ideales.
- **Modos:** carrera contra hasta siete rivales en cuatro niveles, con puesto de salida a elegir, y contrarreloj con fantasma. Salirse anula la vuelta como récord, y acortar en carrera suma una penalización de tiempo.
- **Ayudas:** ABS, control de tracción, estabilidad, dirección asistida, frenada automática, cambio automático y trazada en el asfalto.
- **Cámaras:** lejana, cercana, capó e interior con retrovisor.
- **Controles:** teclado, mando (PlayStation, Xbox, Switch Pro), botones táctiles, volante táctil e inclinación.

## Cómo ejecutarlo

No hay paso de compilación. Sirve la carpeta con cualquier servidor estático y abre la página:

```bash
python3 -m http.server 8000
```

Después entra en `http://localhost:8000`. Abrir `index.html` directamente como archivo no funciona, porque los navegadores bloquean los módulos en ese caso.

## Cómo está hecho

| Archivo | Contenido |
| --- | --- |
| `js/main.js` | Arranque, estado guardado y bucle principal |
| `js/ui.js`, `js/hud.js` | Pantallas y marcador en carrera |
| `js/garage.js` | Taller 3D |
| `js/race.js` | Sesión en pista: salida, cámaras, vueltas, resultados |
| `js/physics.js` | Dinámica del vehículo a 240 Hz, neumáticos, motor y ayudas |
| `js/ai.js` | Pilotos rivales, con la misma física que el jugador |
| `js/trackdata.js`, `js/world.js` | Geometría del circuito y mundo visible |
| `js/scenery.js` | Hierba, montañas, palmeras, banderas y puestos de comisarios |
| `js/cars.js`, `js/carmodel.js` | Datos de los autos y su modelo 3D |
| `js/engine.js` | Render, cielo, sombras, reflejos y resolución automática |
| `js/input.js`, `js/audio.js` | Controles y sonido sintetizado |
| `tools/` | Generadores de circuitos y autos, descarga de recursos y prueba de física |
| `dev/` | Visores para revisar autos y circuitos |

Para comprobar la física y los rivales sin abrir el navegador (necesita Node):

```bash
node tools/test_sim.mjs monza      # vueltas de los cinco autos
node tools/test_race.mjs suzuka 90 2  # carrera: 90 segundos, nivel 2
node tools/test_rules.mjs          # mediciones, hierba y auto parado
```

## Qué no incluye

Daños, desgaste de neumáticos, combustible, lluvia, clasificación ni campeonato.

## Licencias de los recursos

| Recurso | Autoría | Licencia |
| --- | --- | --- |
| Motor 3D [three.js](https://threejs.org) | Autores de three.js | MIT (`vendor/three/LICENSE`) |
| Base de los cinco autos: [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) | © DGG, Eric Chadwick y Unity Fan | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modificado: carrocerías deformadas, logotipos y matrícula retirados, materiales y piezas nuevos |
| Trazados de Mónaco, Nürburgring, Monza y Suzuka: [f1-circuits](https://github.com/bacinger/f1-circuits) | Tomislav Bacinger | MIT |
| Trazado de Laguna Seca | © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright) | ODbL 1.0 (también se aplica a `assets/tracks/laguna.json`) |
| Alturas, mediante [OpenTopoData](https://www.opentopodata.org) | EU-DEM (Copernicus), NED (USGS), SRTM (NASA) | Uso libre con mención |
| Cielos, texturas y árboles: [Poly Haven](https://polyhaven.com) | Autores de Poly Haven | CC0 |
| Tipografías Sofia Sans | Lettersoup | SIL OFL 1.1 |
