# Catan browser table

[Play in your browser](https://jaredham777.github.io/catan-browser/)

Choose two to four seats. Each can be a human sharing the device or a heuristic AI. Select Start game, then click a highlighted intersection and an adjoining road. The second placement round goes in reverse order. First to ten points wins.

The table runs entirely in your browser using Three.js and WebAssembly. Each tab has its own game. Refreshing resets the match. No account, download or game server is required. There is no network multiplayer.

The Pages workflow builds the C++ rules with Emscripten and publishes the static site on pushes to main. For a local build, follow the npm and build steps in [.github/workflows/pages.yml](../.github/workflows/pages.yml) on Linux with Docker and serve the resulting site directory over HTTP.

This is an unofficial fan project.
