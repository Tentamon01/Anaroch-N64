-- BizHawk: emulation speed. Boots the ROM in out/bh_rom.txt, presses Start at the title, and logs the emulated frames per
-- real second over a few stretches into out/bh_speed.txt; then exits. Run unthrottled (the client's speed limit off).
local out = "G:/GitHub/Anaroch_N64_Sprite/out/"
local f = io.open(out .. "bh_rom.txt", "r"); local rom = f:read("*l"); f:close()
local log = io.open(out .. "bh_speed.txt", "w")
if gameinfo.getromname() == "Null" or gameinfo.getromname() == "" then client.openrom(rom) end
pcall(client.speedmode, 6400)
pcall(client.unpause)
local function stretch(name, n, pad)
  local t0 = os.clock(); local w0 = os.time()
  for i = 1, n do if pad then joypad.set(pad) end emu.frameadvance() end
  local dt = os.clock() - t0
  log:write(string.format("%s: %d frames in %.1f s cpu (%d s wall) = %.1f fps\n", name, n, dt, os.time() - w0, n / math.max(dt, 0.001))); log:flush()
end
stretch("boot+warning", 300)
stretch("splash", 600)
stretch("title", 300)
client.screenshot(out .. "bh_speed.png")
log:close()
client.exit()
