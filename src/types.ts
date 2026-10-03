export type LightingMode = 'day' | 'sunset' | 'twilight' | 'bioluminescent';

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
  | 'coral-shrimp';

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
  | 'spiny';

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
  | 'shrimp-candy';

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
  | 'puffer';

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
}

export interface TankThemeConfig {
  name: string;
  bgGradient: [string, string, string];
  ambientLight: string;
  causticAlpha: number;
  godRayAlpha: number;
  sandColor: string;
  sandDarkColor: string;
  glowStrength: number;
}
