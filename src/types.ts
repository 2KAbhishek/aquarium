export type LightingMode =
  | 'planted'
  | 'reef'
  | 'sunset'
  | 'moonlight'
  | 'deep'
  | 'bioluminescent';

export type AquascapeStyle = 'river' | 'reef' | 'zen';

export type ToolMode = 'feed' | 'tap' | 'inspect' | 'hand';

export type FishSpeciesId =
  | 'clownfish'
  | 'blue-tang'
  | 'yellow-tang'
  | 'royal-gramma'
  | 'queen-angelfish'
  | 'neon-tetra'
  | 'betta'
  | 'discus'
  | 'mandarin'
  | 'moon-jellyfish'
  | 'sea-turtle'
  | 'reef-shark'
  | 'spotted-eagle-ray'
  | 'seahorse'
  | 'hermit-crab'
  | 'moorish-idol'
  | 'pufferfish'
  | 'lionfish'
  | 'cuttlefish'
  | 'coral-shrimp'
  // 22 New Realistic Species
  | 'emperor-angelfish'
  | 'copperband-butterfly'
  | 'bannerfish'
  | 'cardinal-tetra'
  | 'rummy-nose-tetra'
  | 'harlequin-rasbora'
  | 'cherry-barb'
  | 'pearl-gourami'
  | 'kohaku-koi'
  | 'foxface'
  | 'powder-blue-tang'
  | 'lyretail-anthias'
  | 'harlequin-tuskfish'
  | 'firefish-goby'
  | 'banggai-cardinal'
  | 'yellow-boxfish'
  | 'reef-octopus'
  | 'blue-ring-octopus'
  | 'ribbon-eel'
  | 'moray-eel'
  | 'reef-squid'
  | 'blue-sea-star'
  | 'choc-chip-star'
  | 'golden-jellyfish'
  // Unique Invertebrates, Crabs, Rays & Sea Dragons
  | 'manta-ray'
  | 'peacock-mantis-shrimp'
  | 'blue-crab'
  | 'pom-pom-crab'
  | 'red-reef-crab'
  | 'chambered-nautilus'
  | 'leafy-sea-dragon'
  | 'blue-nudibranch'
  | 'spanish-dancer'
  | 'cleaner-shrimp'
  | 'dumbo-octopus'
  // Iconic Real Aquarium & Pop-Culture Species
  | 'axolotl'
  | 'blue-spotted-ray'
  | 'red-knobbed-star'
  | 'three-stripe-damsel'
  | 'clown-triggerfish'
  | 'longhorn-cowfish'
  | 'regal-angelfish'
  | 'flame-angelfish'
  | 'pajama-cardinal'
  | 'clown-loach'
  | 'purple-tang'
  | 'goldfish'
  | 'glass-catfish';

export type BodyShape =
  | 'torpedo'
  | 'disc'
  | 'oval'
  | 'slender'
  | 'flowing'
  | 'jellyfish'
  | 'turtle'
  | 'ray'
  | 'shark'
  | 'seahorse'
  | 'crab'
  | 'puffer'
  | 'cuttlefish'
  | 'shrimp'
  | 'spiny'
  | 'box'
  | 'octopus'
  | 'eel'
  | 'squid'
  | 'starfish'
  | 'mantis-shrimp'
  | 'true-crab'
  | 'nautilus'
  | 'seadragon'
  | 'nudibranch'
  | 'axolotl';

export type FinType =
  | 'rounded'
  | 'forked'
  | 'flowing'
  | 'triangular'
  | 'veil'
  | 'flipper'
  | 'heterocercal'
  | 'spiny'
  | 'feathered';

export type PatternType =
  | 'none'
  | 'clown-stripes'
  | 'tang-palette'
  | 'gramma-split'
  | 'angel-stripes'
  | 'tetra-glow'
  | 'discus-bands'
  | 'mandarin-swirls'
  | 'turtle-scutes'
  | 'ray-spots'
  | 'shark-blacktip'
  | 'moorish-bands'
  | 'puffer-dots'
  | 'lionfish-stripes'
  | 'cuttlefish-ripples'
  | 'shrimp-candy'
  | 'emperor-mask'
  | 'copperband-stripes'
  | 'bannerfish-bands'
  | 'cardinal-glow'
  | 'rummy-nose'
  | 'rasbora-wedge'
  | 'pearl-spots'
  | 'koi-patches'
  | 'foxface-mask'
  | 'powder-tang'
  | 'anthias-fade'
  | 'tuskfish-bars'
  | 'firefish-fade'
  | 'banggai-bars'
  | 'boxfish-dots'
  | 'three-stripe'
  | 'trigger-clown'
  | 'cowfish-dots'
  | 'regal-angel'
  | 'flame-angel'
  | 'pajama-dots'
  | 'clown-loach'
  | 'purple-tang'
  | 'goldfish-calico'
  | 'glass-cat';

export type CreatureCategory =
  | 'fish'
  | 'jellyfish'
  | 'turtle'
  | 'ray'
  | 'shark'
  | 'seahorse'
  | 'crab'
  | 'cuttlefish'
  | 'shrimp'
  | 'puffer'
  | 'octopus'
  | 'eel'
  | 'squid'
  | 'starfish'
  | 'mantis-shrimp'
  | 'true-crab'
  | 'nautilus'
  | 'seadragon'
  | 'nudibranch'
  | 'axolotl';

export type PreferredDepth = 'top' | 'middle' | 'bottom' | 'all' | 'sand';

export type FishMood = 'happy' | 'hungry' | 'curious' | 'startled' | 'resting';

export interface FishSpeciesDefinition {
  id: FishSpeciesId;
  name: string;
  scientificName: string;
  description: string;
  funFact: string;
  category: CreatureCategory;
  baseLength: number; // in pixels
  aspectRatio: number; // height / length
  bodyShape: BodyShape;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  glowColor?: string;
  finType: FinType;
  pattern: PatternType;
  schooling: boolean;
  swimSpeed: {
    min: number;
    max: number;
    burst: number;
  };
  preferredDepth: PreferredDepth;
  temperament: 'peaceful' | 'curious' | 'shy' | 'active';
  isJellyfish?: boolean;
}

export interface FishPersonality {
  bravery: number; // 0 (skittish) to 1 (bold)
  curiosity: number; // 0 to 1
  greed: number; // food appetite
}

export interface FoodPellet {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  eaten: boolean;
  type: 'flake' | 'pellet';
  wobblePhase: number;
}

export interface FoodCrumbParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
}

export interface BubbleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  wobbleSpeed: number;
  wobblePhase: number;
  alpha: number;
  popped: boolean;
  layer: number; // 0 back, 1 front
}

export interface WaterRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  amplitude: number;
  decay: number;
  alpha: number;
}

export interface AmbientFloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  hue: number;
  depth: number; // 0.3 to 1.0
  twinklePhase: number;
}

export interface TankThemeConfig {
  id: LightingMode;
  name: string;
  subtitle: string;
  bgGradient: [string, string, string, string]; // surface -> upper-mid -> lower-mid -> bottom
  surfaceGlow: string;
  surfaceAirTop: string;
  surfaceAirBottom: string;
  surfaceLine: string;
  rayColor: [number, number, number];
  causticColor: [number, number, number];
  causticAlpha: number;
  godRayAlpha: number;
  hazeColor: [number, number, number];
  hazeAlpha: number;
  sandTopColor: string;
  sandMidColor: string;
  sandDarkColor: string;
  sandBackColor: string;
  rockLight: string;
  rockMid: string;
  rockDark: string;
  woodLight: string;
  woodDark: string;
  mossLight: string;
  mossDark: string;
  glowStrength: number;
  accentHex: string;
}

export interface AquariumSettings {
  lightingMode: LightingMode;
  aquascape: AquascapeStyle;
  autoDayNight: boolean;
  brightness: number; // 0.6 to 1.35
  godRayIntensity: number; // 0 to 1.5
  causticIntensity: number; // 0 to 1.5
  waterClarity: number; // 0 (murky/atmospheric) to 1 (crystal clear)
  surfaceRipples: number; // 0 to 1.8
  currentStrength: number; // 0 to 2.0
  bubbleDensity: number; // 0 to 2.0
  particleDensity: number; // 0 to 2.0
  plantDensity: number; // 0.3 to 1.6
  creatureScale: number; // 0.65 to 1.35
  swimPace: number; // 0.4 to 1.8
  showGlassFrame: boolean;
  showReflections: boolean;
  showShadows: boolean;
  showHudStats: boolean;
  autoHideUI: boolean;
  ambientVolume: number; // 0 to 1
  sfxEnabled: boolean;
  soundMode: SoundMode;
  presetStock: 'balanced' | 'reef' | 'planted' | 'serene';
}

export type SoundMode = 'off' | 'ambient' | 'music';

export const DEFAULT_SETTINGS: AquariumSettings = {
  lightingMode: 'planted',
  aquascape: 'river',
  autoDayNight: false,
  brightness: 1.0,
  godRayIntensity: 0.9,
  causticIntensity: 0.95,
  waterClarity: 0.72,
  surfaceRipples: 1.0,
  currentStrength: 0.85,
  bubbleDensity: 0.8,
  particleDensity: 0.85,
  plantDensity: 1.0,
  creatureScale: 1.0,
  swimPace: 0.82,
  showGlassFrame: true,
  showReflections: true,
  showShadows: true,
  showHudStats: false,
  autoHideUI: true,
  ambientVolume: 0.42,
  sfxEnabled: true,
  soundMode: 'music',
  presetStock: 'balanced'
};
