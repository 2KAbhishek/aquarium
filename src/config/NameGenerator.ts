/**
 * Centralized unique name allocator for all aquarium creatures.
 * Guarantees every active creature in the tank has a distinct, natural name.
 */
const NAME_POOL: readonly string[] = [
  // Oceanic & Coastal
  'Maris', 'Coral', 'Nori', 'Sol', 'Kai', 'Sora', 'Mina', 'Luma',
  'Indigo', 'Reef', 'Echo', 'Drift', 'Marina', 'Rio', 'Pip', 'Velvet',
  'Zephyr', 'Azure', 'Amber', 'Pearl', 'Onyx', 'Cleo', 'Breeze', 'Koi',
  'Saffron', 'Tide', 'Vela', 'Iris', 'Brio', 'Cove', 'Lago', 'Finn',
  'Brine', 'Kelp', 'Nacre', 'Opal', 'Dune', 'Misty', 'Sable', 'Caspian',
  'Koa', 'Tango', 'Aurelia', 'Siren', 'Bay', 'Shelly', 'Pebble', 'Rip',
  'Aqua', 'Calypso', 'Dorian', 'Elara', 'Fable', 'Gale', 'Harbor', 'Isla',
  'Juno', 'Kestrel', 'Lagoon', 'Mako', 'Nautilus', 'Orin', 'Pax', 'Quill',
  'Raya', 'Seaspray', 'Thalassa', 'Umber', 'Vega', 'Wren', 'Zora', 'Alba',
  'Beryl', 'Cedar', 'Delta', 'Ember', 'Fjord', 'Glimmer', 'Halo', 'Ione',
  'Jasper', 'Kiko', 'Linen', 'Moss', 'Nova', 'Ochre', 'Plume', 'Quartz',
  'Riff', 'Shale', 'Teal', 'Urchin', 'Vesper', 'Wave', 'Yarrow', 'Zest',
  'Arlo', 'Basil', 'Cinder', 'Dew', 'Eider', 'Flint', 'Grove', 'Haze',
  'Inlet', 'Jolly', 'Koiya', 'Lark', 'Mallow', 'Nimbus', 'Olive', 'Pine',
  'Reed', 'Sage', 'Terra', 'Vale', 'Willow', 'Xeno', 'Zinnia', 'Aster',
  'Birch', 'Clover', 'Dusk', 'Fern', 'Glint', 'Heath', 'Ivory', 'Juniper',
  'Kestrel', 'Lumen', 'Marlow', 'Nero', 'Orchid', 'Pippin', 'Rory', 'Sorrel',
  'Topaz', 'Vervain', 'Wisp', 'Zephyra', 'Brisa', 'Cael', 'Dori', 'Etta',
  'Mochi', 'Taro', 'Saffi', 'Kiri', 'Toby', 'Zuzu', 'Lotti', 'Milo',
  'Pebble', 'Remy', 'Sunny', 'Suki', 'Biscuit', 'Clementine', 'Ghibli', 'Mango',
  'Ollie', 'Pippy', 'Rosie', 'Sprig', 'Tinsel', 'Waffles', 'Yuzu', 'Koko'
];

// Deduplicate the pool once in case of repeats
const UNIQUE_POOL: string[] = Array.from(new Set(NAME_POOL));

class NameRegistry {
  private used = new Set<string>();
  private overflowCounter = 1;

  public reset(): void {
    this.used.clear();
    this.overflowCounter = 1;
  }

  public release(fullName: string): void {
    if (!fullName) return;
    this.used.delete(fullName);
    const base = fullName.split(' (')[0];
    this.used.delete(base);
  }

  public claim(preferred?: string, speciesLabel?: string): string {
    if (preferred && preferred.trim()) {
      const clean = preferred.trim();
      if (!this.used.has(clean)) {
        this.used.add(clean);
        return clean;
      }
      // Deduplicate user-entered name politely if already taken
      let n = 2;
      while (this.used.has(`${clean} ${n}`)) n++;
      const unique = `${clean} ${n}`;
      this.used.add(unique);
      return unique;
    }

    const suffix = speciesLabel ? ` (${speciesLabel.split(' ')[0]})` : '';
    const available = UNIQUE_POOL.filter((base) => !this.used.has(base));

    if (available.length > 0) {
      const pick = available[Math.floor(Math.random() * available.length)];
      this.used.add(pick);
      const formatted = `${pick}${suffix}`;
      this.used.add(formatted);
      return formatted;
    }

    // Graceful fallback if tank somehow exceeds 140+ simultaneous creatures
    while (true) {
      const base = UNIQUE_POOL[this.overflowCounter % UNIQUE_POOL.length];
      const candidate = `${base} ${Math.floor(this.overflowCounter / UNIQUE_POOL.length) + 2}`;
      this.overflowCounter++;
      if (!this.used.has(candidate)) {
        this.used.add(candidate);
        const formatted = `${candidate}${suffix}`;
        this.used.add(formatted);
        return formatted;
      }
    }
  }
}

export const nameRegistry = new NameRegistry();
