# Anaroch 64: to-do list

Written 2026-11-13. What the N64 version needs, in order of priority, compared with the original browser game
(`G:\GitHub\Anaroch_Engine`), and what cannot be ported.

## The machine we have to fit

- 4 MB RAM (8 MB with the Expansion Pak, which the default 640x480 mode needs), 4 KB of texture memory, 30 FPS target.
- Cartridge: 64 MB. Now 40 MB used, 26 MB of it the sound test's songs (Opus at about 27 kbps). Room for the world and story.
- No network, no keyboard, no mouse: one controller (stick, A, B, Z, L, R, C buttons, D-pad, Start).
- Saves: a cartridge save chip only. The game is set to a 512-byte EEPROM, which is too small; it must change.

## To do, in order

### 1. The next sessions (biggest gain for the effort)
1. **Textures.** Tiled ground (grass, dirt, stone) and re-mapped textures for the hero and ghouls, baked from the original models. The biggest visual jump, and the real fix for "blurry".
2. **Saving.** Done: one slot on a 16 kbit EEPROM from the pause menu. Later: more slots, saving at shrines.
3. **Pause menu and inventory.** Done: equipment, bag, stats. Still to add: options (music and effects volume).
4. **Items and loot.** Done (the original's tiers, families, affixes and qualities; ground models; B to pick up; classic levels
   with 2 stat points per level and Tomes). Still to add: potions of several strengths, selling, a stash.
5. **Skills.** Done: three trees (melee, ranged, spells), 18 skills, mana. Later: better effects (glow, particles), more skills.
6. **More enemies.** Port the NES enemy behaviours: lunging ghoul, archer, spitter (3-way), hound (dash), necromancer (homing orb, nova, blink). Models are recolours and variants of the existing characters.

### 2. The game around it
7. **A second area and travel.** Gates between areas with a fade. Rebuild the NES biomes in 3D one at a time: Hollowgate (town), Ashen Hollow, Cinder Flats, Drowned Marsh, Bone Cathedral, Bleeding Mines, Pale Throne.
8. **Towns, NPCs and a shop.** Dialogue boxes, a pedlar who sells potions, a shrine that saves.
9. **Quests and story.** Reuse the NES quest data (14 quests, rewards of XP, gold, items, skills, a companion). The intro screens and the Pale King ending.
10. **Area music.** Each area plays its own song from the finished set, and calm/combat switching where a song has both parts (the songs mark bar ranges for them).
11. **Companion.** Done: a mercenary guard hired in town (see the README). Later: other kinds (an archer, a caster), his own gear, the hound from the NES quest.
12. **Bosses.** The Pale King (large model from joined parts, as in the NES version), a dungeon boss or two.

18. **Sprite version.** `G:/GitHub/Anaroch_N64_Sprite` draws the characters as pre-rendered pictures (30 FPS with 20 ghouls,
   where the 3D characters dip under 24 with 10). If it is kept: the world as pictures too (pre-rendered tiles), the sheets
   loaded per area to save memory, and more monsters' pictures.

### 3. Polish and proof
13. **Effects.** Done: particle skill effects, weather (fog, rain, storms). Later: day and night through ambient colour and fog.
14. **Status effects.** Bleed, burn, freeze, stun as small timers on actors.
15. **Map and HUD.** Minimap, enemy health bars, better title screen.
16. **Hardware checks.** Test `-DLOWRES` on a plain 4 MB setup, test on a flash cart, measure memory and frame time per area, add Rumble Pak support.
17. **Local co-op (optional, late).** Two to four players on one screen, using the four controller ports. This is the N64's answer to the online game.

## Possible, but smaller than the original

| Original | In the N64 version |
|---|---|
| Skills with 50 ranks, forks and synergies | About 10 ranks, no forks |
| 100+ monster types (Diablo II, III, IV families, see `bestiary.md`) | About 15 types, with recolours |
| Dozens of zones from the map generators | A handful of hand-built areas of one RAM-sized map each (the TypeScript generators can export a few, built at build time) |
| Many enemies on screen | About 6 to 8 at once |
| Rigged townsfolk (34 characters, 50k-polygon models) | 600 to 1,300 triangles each, colours baked in, textured later |
| Crafting, runewords, potions with recipes | Simple crafting at most, a few runewords at most |
| Day/night, weather, shadows | Ambient colour and fog changes; blob shadows |
| Effekseer particle effects | Billboards and a few particles |
| Text-heavy windows (skill window, market) | Short controller menus |
| 3-minute songs with calm and combat parts | Same recordings, streamed; no live mixing of layers |

## Not possible to port

- **Online play:** accounts, login, the server, world sharing, market, guilds, leaderboards, chat, friends. The N64 has no network. Local co-op is the substitute.
- **The admin and editing tools:** MIDI maker, map editor, content editor, Spellmaker (player-made spells needs a keyboard and a large screen). They stay on the PC; the N64 gets only their exported results.
- **Persistent open world:** one shared world and thousands of cells do not fit in 4 to 8 MB of RAM.
- **Browser rendering:** MToon shading, real-time shadow maps, post effects, high-resolution textures (the 1.2 GB `Models` folder), pixel-identical pictures with the web game.
- **OpenStreetMap towns** (the real-world Quebak maps): far too large; towns are small hand-built stand-ins.
- **GPU particle effects** as in Effekseer, at their original number and detail.
- **Live updates and patches**, cloud saves, in-game web links.
