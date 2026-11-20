# Anaroch 64. Build from an MSYS2 UCRT64 shell (see build.sh), N64_INST pointing at the toolchain.
BUILD_DIR = build
T3D_INST ?= $(realpath ../Anaroch_N64_SDK/tiny3d)

include $(N64_INST)/include/n64.mk
include $(T3D_INST)/t3d.mk

N64_CFLAGS += -std=gnu2x -O2 $(GAME_FLAGS)

PROJECT_NAME = anaroch64

src = src/main.c src/title.c src/splash.c src/hud.c src/items.c src/menu.c src/pause.c src/settings.c src/save.c src/icons.c src/skills.c src/particles.c
assets_glb = $(wildcard assets/*.glb)
assets_png = $(wildcard assets/*.png)
assets_icons = $(wildcard assets/icons/*.png)   # painted by tools/build_icons.mjs
assets_skills = $(wildcard assets/skills/*.png) # painted by tools/build_skill_icons.py
assets_mp3 = $(wildcard assets/music/*.mp3)
assets_sfx = $(wildcard assets/sfx/*.wav)
assets_mid = $(wildcard assets/music/*.mid)
assets_sf2 = $(wildcard assets/sf2/*.sf2)
assets_ttf = $(wildcard assets/*.ttf)
assets_ost = $(wildcard filesystem/ost_*.wav64)   # made by tools/build_ost.mjs (the sound test songs)
assets_grid = $(wildcard filesystem/*.grid)      # the places' collision grids (tools/build_acts.mjs)
assets_cs = $(wildcard assets/cs/cs_*)           # the cutscenes (tools/cutscene/encode.sh): copied as they are

assets_conv = $(addprefix filesystem/,$(notdir $(assets_glb:%.glb=%.t3dm))) \
              $(addprefix filesystem/,$(notdir $(assets_png:%.png=%.sprite))) \
              $(addprefix filesystem/,$(notdir $(assets_mp3:%.mp3=%.wav64))) \
              $(addprefix filesystem/,$(notdir $(assets_sfx:%.wav=%.wav64))) \
              $(addprefix filesystem/,$(notdir $(assets_mid:%.mid=%.mid64))) \
              $(addprefix filesystem/,$(notdir $(assets_sf2:%.sf2=%.sf64))) \
              $(addprefix filesystem/,$(notdir $(assets_ttf:%.ttf=%.font64))) \
              $(addprefix filesystem/icons/,$(notdir $(assets_icons:%.png=%.sprite))) \
              $(addprefix filesystem/skills/,$(notdir $(assets_skills:%.png=%.sprite))) \
              $(assets_ost) $(assets_grid) $(addprefix filesystem/,$(notdir $(assets_cs)))

filesystem/cs_%: assets/cs/cs_%
	@mkdir -p $(dir $@)
	cp "$<" "$@"

all: $(PROJECT_NAME).z64

filesystem/%.t3dm: assets/%.glb
	@mkdir -p $(dir $@)
	@echo "    [T3D-MODEL] $@"
	$(T3D_GLTF_TO_3D) "$<" $@
	$(N64_BINDIR)/mkasset -c 2 -o filesystem $@

# the painted pictures keep their full colour and soft edges
filesystem/icons/%.sprite: assets/icons/%.png
	@mkdir -p $(dir $@)
	@echo "    [ICON] $@"
	$(N64_BINDIR)/mksprite -f RGBA32 -c 1 -o $(dir $@) "$<"

filesystem/skills/%.sprite: assets/skills/%.png
	@mkdir -p $(dir $@)
	@echo "    [SKILL] $@"
	$(N64_BINDIR)/mksprite -f RGBA32 -c 1 -o $(dir $@) "$<"

# the trees' cards (tools/build_leaves.py): grey with a cut-out alpha (IA8: still 4 KB)
filesystem/tex_leaves.sprite filesystem/tex_pine.sprite: filesystem/tex_%.sprite: assets/tex_%.png
	@mkdir -p $(dir $@)
	@echo "    [TEXTURE] $@"
	$(N64_BINDIR)/mksprite -f IA8 -c 1 -o $(dir $@) "$<"

# the textures of the areas: grey detail (I8, 64x64 = the 4 KB of texture memory), multiplied by the vertex colours
filesystem/tex_%.sprite: assets/tex_%.png
	@mkdir -p $(dir $@)
	@echo "    [TEXTURE] $@"
	$(N64_BINDIR)/mksprite -f I8 -c 1 -o $(dir $@) "$<"

# a character's single atlas (convert_char.mjs --atlas, for the monsters): 256 colours, CI8 64x32 (2 KB + the palette)
filesystem/cha_%.sprite: assets/cha_%.png
	@mkdir -p $(dir $@)
	@echo "    [ATLAS] $@"
	$(N64_BINDIR)/mksprite -f CI8 -o $(dir $@) "$<"

# the characters' baked textures (tools/charbake.mjs): RGBA16, 64x32 = 4 KB, the N64's texture memory
filesystem/ch_%.sprite: assets/ch_%.png
	@mkdir -p $(dir $@)
	@echo "    [SKIN] $@"
	$(N64_BINDIR)/mksprite -f RGBA16 -o $(dir $@) "$<"

# the gear's textures (tools/build_gear_models.mjs): grey, multiplied by the vertex colours
filesystem/gear_%.sprite: assets/gear_%.png
	@mkdir -p $(dir $@)
	@echo "    [GEAR] $@"
	$(N64_BINDIR)/mksprite -f I8 -o $(dir $@) "$<"

# the characters' pictures (tools/build_sprites.mjs): 256 colours, sheets of frames
# the pictures between the acts (tools/cutscene/stills.sh): 256 colours, dithered, a little crusty on purpose
filesystem/st_%.sprite: assets/st_%.png
	@mkdir -p $(dir $@)
	@echo "    [STORY] $@"
	$(N64_BINDIR)/mksprite -f CI8 -D ORDERED -c 1 -o $(dir $@) "$<"

filesystem/spr_%.sprite: assets/spr_%.png
	@mkdir -p $(dir $@)
	@echo "    [CHARACTER] $@"
	$(N64_BINDIR)/mksprite -f CI8 -c 1 -o $(dir $@) "$<"

# the title's layers (tools/build_title.mjs): 256 colours each, hard edges (loaded on the title only)
filesystem/tl_%.sprite: assets/tl_%.png
	@mkdir -p $(dir $@)
	@echo "    [TITLE] $@"
	$(N64_BINDIR)/mksprite -f CI8 -c 1 -o $(dir $@) "$<"

# the splash's man (tools/build_splash.mjs): 256 colours, his frames in rows
filesystem/sg_%.sprite: assets/sg_%.png
	@mkdir -p $(dir $@)
	@echo "    [SPLASH] $@"
	$(N64_BINDIR)/mksprite -f CI8 -c 1 -o $(dir $@) "$<"

# the title's glows and its dither: grey, coloured in the game
filesystem/tg_%.sprite: assets/tg_%.png
	@mkdir -p $(dir $@)
	@echo "    [TITLE] $@"
	$(N64_BINDIR)/mksprite -f I8 -c 1 -o $(dir $@) "$<"

# the title's logo: full colour and soft edges (loaded on the title only)
filesystem/title_%.sprite: assets/title_%.png
	@mkdir -p $(dir $@)
	@echo "    [TITLE] $@"
	$(N64_BINDIR)/mksprite -f RGBA32 -c 1 -o $(dir $@) "$<"

# the auras on the ground (tools/build_auras.mjs): grey frames, coloured in the game
filesystem/aura_%.sprite: assets/aura_%.png
	@mkdir -p $(dir $@)
	@echo "    [AURA] $@"
	$(N64_BINDIR)/mksprite -f I8 -c 1 -o $(dir $@) "$<"

filesystem/fx_%.sprite: assets/fx_%.png
	@mkdir -p $(dir $@)
	@echo "    [FX] $@"
	$(N64_BINDIR)/mksprite -f I8 -o $(dir $@) "$<"

filesystem/hud_%.sprite: assets/hud_%.png
	@mkdir -p $(dir $@)
	@echo "    [HUD] $@"
	$(N64_BINDIR)/mksprite -f RGBA32 -c 1 -o $(dir $@) "$<"

filesystem/%.sprite: assets/%.png
	@mkdir -p $(dir $@)
	@echo "    [SPRITE] $@"
	$(N64_MKSPRITE) $(MKSPRITE_FLAGS) -o filesystem "$<"

filesystem/%.wav64: assets/music/%.mp3
	@mkdir -p $(dir $@)
	@echo "    [MUSIC] $@"
	$(N64_AUDIOCONV) --wav-resample 32000 --wav-compress opus --wav-loop true -o filesystem "$<"   # (Opus, as the other songs: a fifth of the size)

filesystem/%.wav64: assets/sfx/%.wav
	@mkdir -p $(dir $@)
	@echo "    [SFX] $@"
	$(N64_AUDIOCONV) --wav-compress 1 -o filesystem "$<"

filesystem/%.font64: assets/%.ttf
	@mkdir -p $(dir $@)
	@echo "    [FONT] $@"
	$(N64_MKFONT) -s 17 -o filesystem "$<"

filesystem/%.mid64: assets/music/%.mid
	@mkdir -p $(dir $@)
	@echo "    [MIDI] $@"
	$(N64_AUDIOCONV) -o filesystem "$<"

filesystem/%.sf64: assets/sf2/%.sf2
	@mkdir -p $(dir $@)
	@echo "    [SOUNDFONT] $@"
	$(N64_AUDIOCONV) -o filesystem "$<"

$(BUILD_DIR)/$(PROJECT_NAME).dfs: $(assets_conv)
$(BUILD_DIR)/$(PROJECT_NAME).elf: $(src:%.c=$(BUILD_DIR)/%.o)

$(PROJECT_NAME).z64: N64_ROM_TITLE = "Anaroch 64"
$(PROJECT_NAME).z64: N64_ROM_SAVETYPE = sram256k        # (the games and settings on the cartridge: src/save.c)
$(PROJECT_NAME).z64: N64_ROM_EXPANSIONPAK = required
$(PROJECT_NAME).z64: $(BUILD_DIR)/$(PROJECT_NAME).dfs

clean:
	rm -rf $(BUILD_DIR) *.z64
	find filesystem -type f ! -name "ost_*" -delete 2>/dev/null || true

-include $(wildcard $(BUILD_DIR)/*.d)

.PHONY: all clean
