# Drittanbieter-Hinweise

Gym Tracker selbst steht unter der [MIT-Lizenz](LICENSE). Folgende Bestandteile
stammen von Dritten und stehen unter ihren eigenen Lizenzen.

## Chart.js

`vendor/chart.umd.min.js` – [Chart.js](https://www.chartjs.org/) v4.4.1.
Die minifizierte Datei enthält keinen Lizenzkopf mehr, deshalb steht der
Hinweis hier:

```
The MIT License (MIT)

Copyright (c) 2014-2022 Chart.js Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## MuscleMap (Körper-Umrisse der Muskel-Karte)

Die Pfaddaten in `src/bodypaths.js` stammen aus
[MuscleMap](https://github.com/melihcolpan/MuscleMap) von Melih Colpan.
MuscleMap liefert sie als Swift-Quelltext. Für die Web-App wurden sie
unverändert als SVG-Pfade übernommen, linke und rechte Körperhälfte
zusammengefasst und Untergruppen weggelassen, die die App nicht nutzt. An der
Grafik selbst wurde nichts verändert.

```
MIT License

Copyright (c) 2026 Melih Colpan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Die Zuordnung von Übungen zu Muskeln (`src/muscles.js`) ist eine eigene Arbeit
dieses Projekts und stammt nicht aus MuscleMap oder anderen Apps.
