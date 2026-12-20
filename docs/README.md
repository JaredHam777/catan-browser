# Catan browser table

[Play in your browser](https://jaredham777.github.io/catan-browser/)

## Set up a match

Pick two to four seats. Open each player's dropdown to select Human, Heuristic, Neural 1M, Neural 10M or Harbor. Select a color to swap it with another seat. Fast shortens computer turns. The two-player variant uses the same board and costs.

Shuffle map changes the preview. Changing players keeps that layout. Peak measures production at the best junction in pips per 36 rolls. Draft gap compares the strongest and weakest two-site totals in a simulated draft.

## Play

Highest opening roll goes first. Only tied leaders reroll. Place a settlement and an adjoining road, then repeat in reverse order. The second settlement produces starting resources. First to ten points on your own turn wins.

- Click the dice in the sidebar to roll. Choose a piece under Build to highlight legal sites. The ring marks the turn owner's tray, even when someone else is answering a trade.
- Bank shows your exchange rates. Trade asks the other seats for an exchange. Choose an accepted offer, review the terms and confirm. You can pass on the remaining offers from an AI for that turn.
- Hover over development cards for their effects and availability. Select a playable card to use it. Victory points count automatically.
- Right-drag to orbit, scroll to zoom and double-click open water to reset. The view selector switches between illustrated tiles and 3D terrain.
- Escape pauses or resumes. End match returns to setup after confirmation. Close the browser tab to quit. Each tab holds its own match in memory. Refreshing discards it.

Humans share one device and see the current hand. This is local multiplayer, without online matchmaking.

## Neural players

The public game runs the C++ rules and the trained policies in the browser. It fetches ONNX Runtime Web and the selected inference files on first use. The approximate model sizes are 5 MB for 1M, 41 MB for 10M and 36 MB for Harbor. A worker runs the models on the CPU. The models are fixed exports and do not track subsequent training automatically. Human and heuristic matches do not require the neural downloads.

The Pages workflow builds the engine with Emscripten on pushes to main. See [the build steps](../.github/workflows/pages.yml) to build and serve the static site locally. With Chrome installed, run `node Web/ai-test.mjs https://jaredham777.github.io/catan-browser/` after installing Web dependencies to test all three neural seats and a complete mixed match.

This is an unofficial fan project.
