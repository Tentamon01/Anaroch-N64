-- BizHawk (Mupen64Plus): where the CPU is (program counter) every 60 frames for 600 frames, into out/bh_pc.txt; then exits.
-- (Finds a hang at boot: libdragon's IPL3 waits on the PI's DMA-busy bit, which old Mupen64Plus never cleared.)
local out = "G:/GitHub/Anaroch_N64_Sprite/out/"
local f = io.open(out .. "bh_rom.txt", "r"); local rom = f:read("*l"); f:close()
local log = io.open(out .. "bh_pc.txt", "w")
if gameinfo.getromname() == "Null" or gameinfo.getromname() == "" then client.openrom(rom) end
local function pc()
  local ok, r = pcall(emu.getregisters)
  if not ok or not r then return "?" end
  for k, v in pairs(r) do if string.lower(k) == "pc" then return string.format("%08X", v % 4294967296) end end
  local keys = {} for k in pairs(r) do keys[#keys + 1] = k end
  return "no pc; keys: " .. table.concat(keys, ",", 1, math.min(#keys, 12))
end
for n = 60, 600, 60 do
  while emu.framecount() < n do emu.frameadvance() end
  log:write("frame " .. n .. " pc " .. pc() .. "\n"); log:flush()
end
client.screenshot(out .. "bh_pc600.png")
log:close()
client.exit()
