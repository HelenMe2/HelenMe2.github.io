# Aixin DENG (HelenMe) — Personal Website

A clean, editorial personal portfolio built with plain HTML, CSS, and JavaScript.

## Project Structure

```text
helenme-site/
├── index.html                           # Main portfolio & about page
├── styles.css                           # Editorial design system & responsive layout
├── script.js                            # Copy-email button & subtle scroll interactions
└── projects/
    └── museum-of-2026/
        ├── museum-of-2026.html          # Heart — The Museum of 2026
        └── assets/museum/               # Watercolor drawings & 3D exhibits script
```

## Quick Customization

1. **Update your 2026 museum:** Edit `projects/museum-of-2026/museum-of-2026.html` directly (or copy an updated version over it).
2. **Add more projects later:** Open `index.html`, find `<article class="project-card">`, duplicate it, and update the text and link.
3. **Adjust colors or fonts:** Edit the CSS variables inside `:root` at the top of `styles.css`.

## Preview Locally

Run a simple local server from this folder:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Publish for Free on GitHub Pages

1. Create a public GitHub repository named `HelenMe2.github.io` under `https://github.com/HelenMe2`.
2. Push this folder's files to the `main` branch.
3. Go to **Settings → Pages**, set **Source** to `Deploy from a branch` (`main` / `/ (root)`), and save.
4. Your site will be live at **https://helenme2.github.io**.
