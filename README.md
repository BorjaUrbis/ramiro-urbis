# Ramiro

App Android con un filtro de cámara que deforma la cara en directo: ojos separados y caídos, nariz corta y boca pegada a la nariz. Hace fotos y vídeos, y funciona sin conexión.

- `app/src/main/assets/warp.js`: la deformación. Los valores de fábrica están en `DEFAULTS`.
- `app/src/main/assets/app.js`: cámara, grabación y controles.
- Cada push a `main` compila el APK, lo prueba en un emulador (`ci/prueba.py`) y, si pasa, lo publica como release.

Usa [MediaPipe Face Mesh](https://www.npmjs.com/package/@mediapipe/face_mesh) (Apache 2.0) para detectar la cara.
