# bitscribe.io

A small lab of playable experiments: physics simulations, generative art and odd tools.

Every page is plain HTML, CSS and JavaScript drawn on a `<canvas>`. There is no build step and nothing to install.

## Structure

```
index.html            Lab homepage
physics/
  gravity.html        Gravity playground: an n-body simulation
```

## Run it locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000.

## Gravity playground

- Newtonian gravity between every pair of bodies (F = G·m₁·m₂ / r²)
- Leapfrog (velocity Verlet) integration, about 4 substeps per frame
- Inelastic merges that conserve mass and momentum
- Scenes: solar system, binary stars, the three-body figure eight, lone star

Simplifications: 2D, arbitrary units (pixels, G = 100), 3 px gravitational softening, and body sizes chosen for looks.

## Deploying

Any static host works, for example GitHub Pages, Netlify or Cloudflare Pages. Point the bitscribe.io domain at it.
