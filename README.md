<div align = "center">

<h1><a href="https://github.com/2kabhishek/aquarium">aquarium</a></h1>

<a href="https://github.com/2KAbhishek/aquarium/blob/main/LICENSE">
<img alt="License" src="https://img.shields.io/github/license/2kabhishek/aquarium?style=flat&color=eee&label="> </a>

<a href="https://github.com/2KAbhishek/aquarium/graphs/contributors">
<img alt="People" src="https://img.shields.io/github/contributors/2kabhishek/aquarium?style=flat&color=ffaaf2&label=People"> </a>

<a href="https://github.com/2KAbhishek/aquarium/stargazers">
<img alt="Stars" src="https://img.shields.io/github/stars/2kabhishek/aquarium?style=flat&color=98c379&label=Stars"></a>

<a href="https://github.com/2KAbhishek/aquarium/network/members">
<img alt="Forks" src="https://img.shields.io/github/forks/2kabhishek/aquarium?style=flat&color=66a8e0&label=Forks"> </a>

<a href="https://github.com/2KAbhishek/aquarium/watchers">
<img alt="Watches" src="https://img.shields.io/github/watchers/2kabhishek/aquarium?style=flat&color=f5d08b&label=Watches"> </a>

<a href="https://github.com/2KAbhishek/aquarium/pulse">
<img alt="Last Updated" src="https://img.shields.io/github/last-commit/2kabhishek/aquarium?style=flat&color=e06c75&label="> </a>

<h3>A fun, realistic, and colorful interactive 2D canvas aquarium 🐠🌊</h3>

<img alt="Aquarium showcase screenshot" src="docs/images/screenshot.png" width="100%">

</div>

**aquarium** is a vibrant, interactive underwater simulation built with TypeScript, modern Canvas 2D, and synthesized Web Audio. It brings colorful aquatic life to your browser with realistic multi-segment spine kinematics, schooling boids physics, feeding behaviors, water caustics, and full tank care.

## ✨ Features

- 🐟 **Lifelike Swimming, 3D Turning & Vegetation Physics**:
  - **Damped 3D Yaw Turning**: Fish bank and yaw smoothly with curvature-coupled C-bend spine kinematics and gentle burst-and-coast glide cycles.
  - **Frame-Rate-Independent Simulation**: Time-normalized motion, steering, and drag keep swimming calm and consistent across 60Hz and high-refresh displays.
  - **Spring-Damper Vegetation Wake**: Swimmers softly part plants and sea anemones as they pass, with natural damped recovery.
  - **Dynamic Sand Bed Shadows**: Height-responsive shadows projected onto the contoured sand dunes.
- 🎨 **44 Distinct Aquatic Species**:
  - Includes schooling tetras, tangs, angelfish, bettas, discus, dragonets, lionfish, puffers, seahorses, reef sharks, sea turtles, spotted eagle rays, octopuses, moray & ribbon eels, squid, cuttlefish, moon jellyfish, hermit crabs, coral shrimp, and sea stars.
  - Filterable by category in the **Add New Aquatic Life** modal with live animated creature previews.
- 🍲 **Tactile Interactions & Inspector**:
  - **Feed**: Click or drag to drop pellets/flakes; hungry creatures seek and nibble food with floating crumb particles.
  - **Play / Tap / Inspect**: Startle puffers into inflating, send glass-tap ripples, pet creatures for hearts, or open the Inspector card to rename, treat, or release them.
- 🌅 **6 Top-Lit Lighting Themes & 3 Aquascapes**:
  - **Lighting Themes**: Nature Planted, Tropical Reef, Golden Hour, Moonlight, Deep Ocean, and Bioluminescent (plus optional auto day/night cycling).
  - **Aquascapes**: River (mangrove driftwood & river stones), Reef (coral plates & anemones), and Zen (minimalist Iwagumi stones).
- 🎛️ **Customisable Tank Settings Drawer & Floating Pill Dock**:
  - Frosted-glass 3-tab settings drawer (Lighting, Environment, Creatures & Audio) with live sliders for brightness, god rays, caustics, water clarity, surface ripples, current, bubbles, marine snow, plant density, creature scale, swim pace, and audio volume.
  - Press `S` to toggle Settings and `Esc` to close modals/inspector or exit Zen Mode.
- 🫧 **Living Environment**:
  - Precomputed tileable Voronoi water caustics projected onto both the upper water column and contoured sand bed, feathered volumetric god rays, offscreen-cached sloping grained sand, and layered marine snow.
- 🔊 **Synthesized Web Audio**: Zero external audio dependencies—procedural underwater rumble, bubble pops, glass taps, and eating sounds.
- ✨ **Zen View Mode**: Auto-hides all controls for an ambient, relaxing screensaver.

## ⚡ Setup

### ⚙️ Requirements

- [Node.js](https://nodejs.org/) >= 18.0.0
- npm >= 9.0.0 (or bun / pnpm)

### 💻 Installation

```bash
git clone https://github.com/2kabhishek/aquarium
cd aquarium
npm install
```

## 🚀 Usage

### Development Server

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### Production Build

```bash
npm run build
npm run preview
```

The optimized static files are emitted into the `dist/` directory, ready for deployment to GitHub Pages or any static host.

## 🧑‍💻 Behind The Code

### 🌈 Inspiration

Inspired by the serene beauty of tropical coral reefs, childhood desktop screensavers, and biological flocking simulations (Craig Reynolds' Boids algorithm combined with vertebral spine inverse kinematics).

### 💡 Challenges/Learnings

- Creating natural, fluid fish swimming without heavy 3D assets by using multi-joint spine IK and traveling sine waves.
- Synthesizing ambient underwater acoustics completely within the Web Audio API using lowpass filtered noise and oscillator sweeps.
- Balancing boids flocking forces (separation, alignment, cohesion, boundaries, and food attraction) for lifelike ecosystem dynamics.

### 🧰 Tooling

- [dots2k](https://github.com/2kabhishek/dots2k) — Dev Environment
- [nvim2k](https://github.com/2kabhishek/nvim2k) — Personalized Editor
- [Vite](https://vitejs.dev/) — Next Generation Frontend Tooling
- [TypeScript](https://www.typescriptlang.org/) — Type-Safe Application Logic

<hr>

<div align="center">

<strong>⭐ hit the star button if you found this useful ⭐</strong><br>

<a href="https://github.com/2KAbhishek/aquarium">Source</a>
| <a href="https://2kabhishek.github.io/blog" target="_blank">Blog </a>
| <a href="https://twitter.com/2kabhishek" target="_blank">Twitter </a>
| <a href="https://linkedin.com/in/2kabhishek" target="_blank">LinkedIn </a>
| <a href="https://2kabhishek.github.io/links" target="_blank">More Links </a>
| <a href="https://2kabhishek.github.io/projects" target="_blank">Other Projects </a>

</div>
