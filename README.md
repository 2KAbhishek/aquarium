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

</div>

**aquarium** is a vibrant, interactive underwater simulation built with TypeScript, modern Canvas 2D, and synthesized Web Audio. It brings colorful aquatic life to your browser with realistic multi-segment spine kinematics, schooling boids physics, feeding behaviors, water caustics, and full tank care.

## ✨ Features

- 🐟 **Lifelike Swimming & 3D Turning Physics**:
  - **Fluid Swimming Mechanics**: Damped momentum and facing hysteresis eliminate erratic twitching, resulting in graceful curvilinear glides.
  - **Upright biological posture**: Dorsal fins stay upright; gentle banking pitch ($\pm 20^\circ$) prevents upside-down disorientation.
  - **3D Turning Transitions**: Fish smoothly turn towards or away from the camera when changing swim direction.
  - **Burst-and-Coast (Kick-and-Glide)**: Natural biological stroke cycles—accelerating with tail kicks and coasting with stabilizing pectoral fins.
  - **Dynamic Sand Bed Shadows**: Every swimming creature casts a soft, height-responsive shadow onto the dunes below.
  - **Clownfish Symbiosis**: Clownfishes naturally seek out and snuggle within the swaying tentacles of living Sea Anemones.
- 🎨 **20 Colorful & Distinct Marine Creatures**:
  - **Ocellaris Clownfish**: Iconic orange with white bars and playful waddles.
  - **Pacific Blue Tang**: Royal blue body with bold palette curve and neon yellow tail.
  - **Yellow Tang**: Sun-yellow disc body with tall dorsal fin and tail scalpel.
  - **Royal Gramma**: Electric magenta-purple transitioning into golden yellow.
  - **Queen Angelfish**: Royal turquoise fin rims, cobalt crown, and trailing streamers.
  - **Neon Tetra**: Iridescent cyan glow stripe, crimson belly, and synchronized schooling.
  - **Veiltail Betta**: Billowing, gossamer multi-layered veil fins waving in water currents.
  - **Turquoise Discus**: Amazonian disc silhouette with labyrinth turquoise ribbons.
  - **Mandarin Dragonet**: Psychedelic swirls of emerald green, orange, and sapphire blue.
  - **Moorish Idol**: Iconic reef icon with dramatic triangular silhouette, long dorsal pennant streamer, and yellow/black/white mask.
  - **Porcupine Pufferfish**: Interactive inflation! Balloons into a spiky defensive sphere when startled or inspected, gently deflating over time.
  - **Red Lionfish**: Regal predator with dramatic flared zebra spines, fan-like pectorals, and floating venomous majesty.
  - **Flamboyant Cuttlefish**: Mesmerizing undulating skirt fin, dynamic chromatophore color-shifting waves, and siphon jet pulses.
  - **Banded Coral Shrimp**: Crimson-banded translucent shell, ten delicate legs, long sweeping white antennae, and sand scavenging.
  - **Blacktip Reef Shark**: Streamlined apex cruiser with iconic black-tipped dorsal fin and gill slits.
  - **Green Sea Turtle**: Patterned carapace shell, paddling fore-flippers, and periodic surfacing for air.
  - **Spotted Eagle Ray**: Broad diamond pectoral wings flying through water with a trailing whip tail.
  - **Pacific Pygmy Seahorse**: Upright posture, curled prehensile tail, and rapid 20Hz fluttering dorsal fin.
  - **Halloween Hermit Crab**: Bottom-dweller with a spiral conch shell scuttling across sand dunes and eating fallen food.
  - **Moon Jellyfish**: Translucent pulsating dome bell, horseshoe gonads, and trailing tentacles.
- 🍲 **Tactile Interactions**:
  - **Feeding**: Click or drag to drop food flakes and pellets; hungry fish detect and rush to nibble them, producing floating crumb particles.
  - **Glass Tapping & Poking**: Tap the aquarium glass to send shockwave ripples; startle fishes and watch pufferfishes inflate their defensive spiky spheres!
  - **Hand / Pet**: Hover and play with friendly fishes or tickle them to trigger floating happiness hearts.
  - **Inspector HUD**: Click any creature to inspect mood, hunger level, temperament, species fun facts, pet them, poke puffers, give treats, or rename them.
- 🌅 **Dynamic Lighting Modes**:
  - ☀️ **Tropical Noon**: Crisp Caribbean blue with bright water caustics.
  - 🌅 **Sunset Glow**: Warm romantic amber and coral hues.
  - 🌊 **Deep Twilight**: Moody oceanic indigo.
  - 🌌 **Neon Bioluminescence**: Midnight oceanic darkness where tetras, jellyfish bells, and fluorescent patterns glow!
- 🫧 **Living Environment**:
  - **High-Performance 60 FPS Water Caustics**: GPU-accelerated harmonic vector wave ribbons without CPU tiling bottlenecks or stutter.
  - **Living Vegetation & Corals**: 4 diverse botanical varieties (Vallisneria, Amazon Swords, Red Rotala, giant Kelp) plus swaying Sea Anemones with clownfish symbiosis.
  - **Reef Sculptures**: Mangrove driftwood overgrown with Java moss, sea stars, and decorative sea shells resting on undulating sand dunes.
  - **Volumetric God Rays & Aeration**: Dynamic light beams slicing through water depths and multi-tier bubble airstones with surface pop sounds.
- 🔊 **Synthesized Web Audio**: Zero external audio dependencies—procedural underwater rumble, bubble pops, glass taps, and eating crunch sounds.
- ✨ **Zen Screensaver Mode**: Auto-hides all controls for an ambient, relaxing aquarium screensaver.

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
