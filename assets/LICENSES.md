# What is in this folder, and whose it is

## Models, all of them run on the PC

| File | What it does | From | Licence |
| --- | --- | --- | --- |
| `hey-ears.onnx`, `hey-pair.onnx`, `hey-join.onnx` | Hear “Hey Bob” while Bob rests: encoder, decoder and joiner of a small streaming zipformer transducer, 3.3 M weights, 8 bit | `sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01` in the [releases of sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx/releases/tag/kws-models), by the k2-fsa project (author pkufool). The files `encoder-`, `decoder-` and `joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx`, renamed and otherwise unchanged. Trained with icefall on GigaSpeech XL | Apache License 2.0, as stated in the README of that archive. Full text: `apache-2.0.txt` |
| `silero_vad.onnx` | Tells speech from silence | [Silero VAD](https://github.com/snakers4/silero-vad) | MIT, below |

The code that weighs what the first one hears (`src/renderer/wake-spotter.js`) is Bob's own. It follows the feature settings of kaldi-native-fbank, and takes no code from it.

SHA-256, to check against the originals:

```
1e721676515bcd42a186979733981213c66c80db680e1cc582dfedf3be76e678  hey-ears.onnx
eae9da0c7e1e6c6a3f4cc42d167899c388f6c6701b94cb96320e4f55df79624c  hey-join.onnx
e40ff43297abe815e8898494c17e71bba2152d9d40fa3eb803f75d0f7533329a  hey-pair.onnx
2623a2953f6ff3d2c1e61740c6cdb7168133479b267dfef114a4a3cc5bdd788f  silero_vad.onnx
```

## Typefaces

| File | From | Licence |
| --- | --- | --- |
| `onest.woff2`, `onest-ext.woff2` | [Onest](https://github.com/simpals/onest) | SIL Open Font License 1.1 |
| `nunito.woff2` | [Nunito](https://github.com/googlefonts/nunito) | SIL Open Font License 1.1 |
| `caveat.woff2` | [Caveat](https://github.com/googlefonts/caveat), Copyright 2014 The Caveat Project Authors | SIL Open Font License 1.1 |
| `fraunces.woff2` | [Fraunces](https://github.com/undercasetype/Fraunces), Copyright 2020 The Fraunces Project Authors | SIL Open Font License 1.1 |
| `jetbrains-mono.woff2` | [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), Copyright 2020 The JetBrains Mono Project Authors | SIL Open Font License 1.1 |
| `lexend.woff2` | [Lexend](https://github.com/googlefonts/lexend), Copyright 2019 The Lexend Project Authors | SIL Open Font License 1.1 |
| `oswald.woff2` | [Oswald](https://github.com/googlefonts/OswaldFont), Copyright 2016 The Oswald Project Authors | SIL Open Font License 1.1 |
| `hyperlegible.woff2`, `hyperlegible-ext.woff2` | [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors | SIL Open Font License 1.1 |
| `special-elite.woff2` | [Special Elite](https://fonts.google.com/specimen/Special+Elite) by Astigmatic | Apache License 2.0 |
| `permanent-marker.woff2` | [Permanent Marker](https://fonts.google.com/specimen/Permanent+Marker) by Font Diner | Apache License 2.0 |
| `design/anton.woff2` | [Anton](https://github.com/googlefonts/AntonFont), Copyright 2020 The Anton Project Authors | SIL Open Font License 1.1 |
| `design/archivo.woff2` | [Archivo](https://github.com/Omnibus-Type/Archivo), Copyright 2020 The Archivo Project Authors | SIL Open Font License 1.1 |
| `design/bodoni-moda.woff2` | [Bodoni Moda](https://github.com/indestructible-type/Bodoni), Copyright 2020 The Bodoni Moda Project Authors | SIL Open Font License 1.1 |
| `design/bricolage-grotesque.woff2` | [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), Copyright 2022 The Bricolage Grotesque Project Authors | SIL Open Font License 1.1 |
| `design/fraunces-italic.woff2` | [Fraunces Italic](https://github.com/undercasetype/Fraunces), Copyright 2020 The Fraunces Project Authors | SIL Open Font License 1.1 |
| `design/instrument-serif.woff2`, `design/instrument-serif-italic.woff2` | [Instrument Serif](https://github.com/Instrument/instrument-serif), Copyright 2022 The Instrument Serif Project Authors | SIL Open Font License 1.1 |
| `design/pacifico.woff2` | [Pacifico](https://github.com/googlefonts/Pacifico), Copyright 2018 The Pacifico Project Authors | SIL Open Font License 1.1 |
| `design/space-grotesk.woff2` | [Space Grotesk](https://github.com/floriankarsten/space-grotesk), Copyright 2020 The Space Grotesk Project Authors | SIL Open Font License 1.1 |
| `design/unbounded.woff2` | [Unbounded](https://github.com/googlefonts/unbounded), Copyright 2022 The Unbounded Project Authors | SIL Open Font License 1.1 |

The five files in `film/` are made from `instrument-serif`, `anton`, `caveat` and `onest` by `scripts/make-film-fonts.py`, for the titles of films: other names (Bob Serif, Loud, Hand, Clean, Text), one weight, their own line height. The SIL Open Font License 1.1 holds for them as well.

The words of both licences are in `ofl-1.1.txt` and `apache-2.0.txt`. The files hold the Latin letters of each typeface.

## Dictionaries, in `dictionaries`

| File | From | Licence |
| --- | --- | --- |
| `en.tgz`, `en-gb.tgz` | The packages `dictionary-en` 4.0.0 and `dictionary-en-gb` 3.0.0 from [npm](https://www.npmjs.com/package/dictionary-en), unchanged: Hunspell dictionaries made from SCOWL by Kevin Atkinson and others, packed by Titus Wormer | MIT and BSD; the texts are inside each file, as `package/license` |
| `en-words.txt.gz` | The 38,000 words that people use most, taken by `scripts/make-word-list.js` from `en_50k.txt` (2018) of [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave, made from OpenSubtitles | CC BY-SA 4.0, and so is this file |

Other languages are fetched from the same two places when somebody asks for them (`src/main/proof/dictionaries.js` names each one's licence).

The pictures and the icon are Bob's own.

## MIT licence of Silero VAD

Copyright (c) 2020-present Silero Team

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Three.js

Draws the holograms. [three.js](https://github.com/mrdoob/three.js), version 0.180.0, unchanged, from npm.

```
The MIT License

Copyright © 2010-2025 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## The towns of the world

`places.gz` says which town a position belongs to, for “photos from Italy” and “near Siena”. It is made by `scripts/make-places.js` out of the data of [GeoNames](https://www.geonames.org/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), shortened and packed, by way of the npm packages `cities.json` 1.1.67 and `all-the-cities` 3.1.0.

## What photo search fetches

None of this is in the installer. Bob fetches it from where it was published, once the user has said yes, and checks it against the fingerprints in `src/main/photos/model.js`.

| What | From | Licence |
| --- | --- | --- |
| TinyCLIP ViT-45M/32 Text-18M | [Microsoft, TinyCLIP](https://github.com/wkcn/TinyCLIP-model-zoo) | MIT |
| The list of pieces of words | [OpenAI, CLIP](https://github.com/openai/CLIP) | MIT |
| YuNet, finds faces | [OpenCV Zoo](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet), Shiqi Yu | MIT |
| SFace, tells faces apart | [OpenCV Zoo](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) | Apache License 2.0 |
