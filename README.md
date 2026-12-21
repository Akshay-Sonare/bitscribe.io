# bitscribe.io

A small lab of playable experiments: physics simulations, generative art and odd tools.

Every page is plain HTML, CSS and JavaScript drawn on a `<canvas>`. There is no build step and nothing to install.

## Structure

```
index.html            Lab homepage
404.html              "Lost in space" page for missing links, with probes you can launch
physics/
  gravity.html        Gravity playground: an n-body simulation
  pendulum.html       Double pendulum: chaos with twin, triplet or swarm copies
  sand.html           Falling sand: a cellular automaton sandbox
  cloth.html          Cloth simulation: tearable Verlet cloth
  ink.html            Ink in water: an incompressible fluid solver
img/share/           Share-preview images (1200 × 630), one per page
favicon.svg           Tab icon, with favicon-32.png and apple-touch-icon.png as fallbacks
```

## Run it locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000.


## Physics tests

Every experiment has automated checks in `tests/`, one file per toy. They load the physics code straight out of each page (the part between its `/* SIM START */` and `/* SIM END */` markers), so they test exactly what runs in the browser. Run them all with:

```bash
npm test
```

They need Node 20 or newer and nothing else. They take about 20 seconds, and also run on GitHub on every push.

| File | What it checks |
|---|---|
| `gravity.test.js` | Energy held in every scene, Kepler's third law, circular tap-to-orbit, stable solar system, merges keep momentum |
| `pendulum.test.js` | Equations match an independent derivation, energy held, textbook swing times, friction only removes energy, chaos |
| `sand.test.js` | Nothing lost, pile slope, water levels out, oil floats, fire and lava, falling stone, Archimedes floating wood |
| `cloth.test.js` | Hanging rope matches the catenary, no tearing on normal grabs, big pulls rip, ball physics, nothing falls through |
| `ink.test.js` | Water can't be squashed or leak through walls, ink is kept, buoyancy, exact viscosity, river flow, vortex shedding |

## Gravity playground

- Newtonian gravity between every pair of bodies (F = G·m₁·m₂ / r²)
- Leapfrog (velocity Verlet) integration, about 4 substeps per frame
- Inelastic merges that conserve mass and momentum
- Scenes: solar system, binary stars, the three-body figure eight, lone star. The solar system's planets are light (at most 1/300 of the star) and spread out so it stays stable, with a moon circling the outer giant well inside its Hill sphere
- Tap-to-orbit sets the circular speed for the combined mass of both bodies, so tapping a star beside a star gives a true circle too
- Checked: the inner planet's orbit matches Kepler's third law within 0.2%; over 5 minutes energy holds within 0.0001% in every scene, with no crashes in the solar system; merges keep momentum exactly

Simplifications: 2D, arbitrary units (pixels, G = 100), 3 px gravitational softening, and body sizes chosen for looks.

## Double pendulum

- Exact equations of motion from the Lagrangian, integrated with 4th-order Runge-Kutta at up to 600 steps per second
- Copies start 0.001° to 1° apart in the lower arm to show sensitive dependence on initial conditions
- Checked: energy stays within 0.00001% over a chaotic minute, and small swings match the textbook normal-mode periods (2.621 s and 1.086 s for equal 1 m arms)

Simplifications: point masses on massless rigid rods, and friction is a simple drag on each arm's angular speed.

## Falling sand

- A grid of cells where each material follows simple local rules every step: sand falls and slides diagonally, liquids also spread sideways, gases rise, heavier materials sink through lighter ones (sand, then lava, water, oil)
- Fire spreads into wood, oil and plants and turns to smoke; water puts it out as steam; lava turns water to steam and cools into stone; plants grow into water
- Stone, wood and plants join into rigid pieces with the cells they touch. A piece that isn't resting on the floor, sand or something solid falls as one; wood (0.6 as dense as water) floats with about 60% of it under water (Archimedes), give or take a row as it bobs, and stone sinks. Burning wood still holds weight until it turns to smoke. A "Pin stone and wood in place" switch brings back fixed blocks for building
- Checked: grains are conserved, sand piles settle at about 36°, layers poured in the wrong order sort themselves (sand bottom, water, oil on top), steam and smoke rise, stone blocks fall in one piece and sink in water, wood floats part-submerged, cutting a trunk drops the tree onto its stump, and it runs about 700 steps a second on a 300 x 225 grid

This one is a toy, not a physics simulation: the rules are chosen to look right, not derived from real fluid or granular physics. Everything falls at a steady one cell per step instead of speeding up, pieces never tip over or rotate, and water has no pressure: it levels out in an open box, but poured into one side of a U-tube it doesn't climb back up the other side.

## Deploying

Any static host works, for example GitHub Pages, Netlify or Cloudflare Pages. Point the bitscribe.io domain at it.

## Cloth simulation

`physics/cloth.html`. Grab, stretch, rip and snip a sheet of fabric, pin it in new places, and drop heavy balls onto it.

- Scenes: a curtain, a flag in the wind, a hammock and a rope bridge
- Each point of the cloth uses Verlet integration: it remembers where it was a moment ago, so its speed is just the difference. Threads between neighbouring points are distance constraints, solved several times per step (the Stiffness setting). A thread snaps when it is still stretched past its limit after solving
- Grabbing holds a small patch of cloth with a springy grip that chases the pointer at a capped speed, so the pull spreads over many threads. Normal drags and quick flicks of a few hundred pixels don't tear it; pulling it about 400 px or more out of shape does
- Balls are about 50 times heavier than a point of cloth, so they sag the fabric and can break the bridge (anywhere from 1 to 6 balls on the Normal setting, depending on where they land)
- Balls bounce off each other with momentum shared by size (bounce 0.8), bounce off the floor (0.55, so about 30% of the drop height), roll along it with a little friction, and fall within 1% of the textbook time; a glancing hit sends both balls off at angles with momentum conserved apart from a light air drag
- Checked: a hanging rope settles into a catenary within 0.2% of the textbook sag; the curtain hangs with about 0.7% stretch and doesn't tear on its own or from 300 px drags; setting tearing to Never stops all rips; it runs about 1,100 steps a second, where the page needs 120
- Simplified: there is no air resistance beyond simple damping, the cloth can pass through itself, wind pushes every point the same way rather than flowing around the fabric, balls collide with the points of the cloth, not the gaps between them, and they slide on cloth rather than rolling with friction

## Ink in water

`physics/ink.html`. Swirl coloured ink through a tank of water, drop heavy ink that sinks, and build walls for the water to flow around.

- Tools: Ink (stir and add ink), Stir (move the water only), Drop (a blob of ink) and Wall (draw solid walls; right-drag or start on a wall to erase)
- Scenes: still water, ink drops sinking from the top, a river flowing past a rock, and a whirlpool that winds rainbow ink into spirals
- It solves the incompressible Euler equations on a staggered (MAC) grid, the method from Stam's stable fluids and Müller's ten-minute fluid: forces, then viscosity (implicit diffusion), then a pressure projection with 30 passes of over-relaxed Gauss-Seidel, then semi-Lagrangian advection of the water and the ink
- Ink weight uses the Boussinesq approximation: ink is slightly denser (or lighter) than water, so each face of the grid is pushed down (or up) by the ink next to it. Swirliness is vorticity confinement, which puts back small swirls the grid would smear out
- The pressure from the last step is reused as the solver's starting point (a warm start), so steady pushes such as heavy ink resting on the floor are cancelled at once. Swirliness fades out for very weak spin, so it can't inflate tiny rounding ripples
- Checked: after the projection the water is incompressible to within 0.7% of its top speed at the worst cell (0.02% on average); no water flows through walls; ink is conserved in a closed tank; heavy ink sinks, light ink rises and neutral ink stays put; heavy ink settled on the floor leaves the water still (under 4 px/s); thickness slows a shear flow within 2% of the exact answer; the river lets out what it takes in to within 3% and sheds vortices from the rock with a Strouhal number of 0.21, close to real flow past a cylinder (about 0.2); the whirlpool stays centred (within 30 px in 5 s); it runs about 220 steps a second on a desktop-sized grid, where the page needs 60
- Simplified: it is 2D; the grid smooths the flow, so a whirlpool loses about a quarter of its energy in 5 seconds even with no thickness; ink spreads a little more than real ink because the grid blurs it; the closed tank puts back the small amount of ink the blurring rounds away by scaling the rest; the river's open right-hand edge lets water and ink leave freely
