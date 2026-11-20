-- BizHawk: emulation speed in play (an AUTOPLAY build: it goes through the title and fights by itself). Logs the
-- emulated frames per real second over the stretches into out/bh_speed.txt, a picture at the end; then exits.
local out = "G:/GitHub/Anaroch_N64_Sprite/out/"
local f = io.open(out .. "bh_rom.txt", "r"); local rom = f:read("*l"); f:close()
local log = io.open(out .. "bh_speed.txt", "w")
if gameinfo.getromname() == "Null" or gameinfo.getromname() == "" then client.openrom(rom) end
pcall(client.speedmode, 6400)
local function stretch(name, n)
  local t0 = os.clock()
  for i = 1, n do emu.frameadvance() end
  local dt = os.clock() - t0
  log:write(string.format("%s: %d frames in %.1f s = %.1f fps\n", name, n, dt, n / math.max(dt, 0.001))); log:flush()
end
stretch("to the game", 1500)
client.screenshot(out .. "bh_play1.png")
stretch("play", 1200)
client.screenshot(out .. "bh_play2.png")
stretch("play more", 1200)
client.screenshot(out .. "bh_play3.png")
log:close()
client.exit()
