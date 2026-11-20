-- BizHawk (Mupen64Plus) test of the sprite version: loads the ROM named in out/bh_rom.txt, presses Start on the title,
-- takes screenshots along the way and logs the frame count to out/bh_log.txt; then exits.
local out = "G:/GitHub/Anaroch_N64_Sprite/out/"
local f = io.open(out .. "bh_rom.txt", "r"); local rom = f:read("*l"); f:close()
local log = io.open(out .. "bh_log.txt", "w")
if gameinfo.getromname() == "Null" or gameinfo.getromname() == "" then client.openrom(rom) end
log:write("rom=" .. tostring(gameinfo.getromname()) .. " sys=" .. tostring(emu.getsystemid()) .. "\n"); log:flush()
local function to(n, pad) while emu.framecount() < n do if pad then joypad.set(pad) end emu.frameadvance() end end
local shots = {60, 300, 600, 900, 1200, 1500, 1800}
for _, n in ipairs(shots) do
  to(n)
  client.screenshot(out .. "bh_f" .. n .. ".png")
  log:write("frame " .. emu.framecount() .. "\n"); log:flush()
end
log:close()
client.exit()
