# Festival Run: The Lost Lights 🪔

A small browser-based 3D adventure game inspired by the atmosphere of an Indian village during Diwali. Explore the village, collect ten lost diyas, solve the rangoli memory puzzle, and restore the festival.

## Built with
- HTML5
- CSS3
- JavaScript ES modules
- [Three.js](https://threejs.org/)

## Run the game

The project uses a browser ES module and an import map. Run it through a local development server rather than opening `index.html` directly.

### Option 1: Visual Studio Code
1. Install [Visual Studio Code](https://code.visualstudio.com/).
2. Open the `festival-run` folder.
3. Install the **Live Server** extension.
4. Right-click `index.html` and choose **Open with Live Server**.

### Option 2: Python
If Python is installed, open a terminal in this folder and run:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

An internet connection is required to load Three.js from jsDelivr and the optional Google Fonts.

## Controls
- **W / A / S / D** or arrow keys: move
- **Mouse**: look around (click the game to capture the mouse)
- **Space**: jump
- **E**: interact
- **Shift**: run
- **Esc**: pause / resume

## How to play
1. Find all 10 glowing diyas around the village.
2. Return to the central rangoli.
3. Press **E** to begin the symbol-memory puzzle.
4. Memorize the sequence and click the matching symbols.
5. Approach the central lamp and press **E** to complete the game before time runs out.

## Project structure

```text
festival-run/
├── index.html
├── README.md
├── styles/
│   └── style.css
└── src/
    └── main.js
```

## Current scope
This is a playable prototype built with procedural geometry, so no external 3D model downloads are required. The next improvements could include a more detailed animated character, richer house decorations, spatial audio, touch controls, and a saved leaderboard.

## Developer
Created as an individual 12-hour Game Jam project.
