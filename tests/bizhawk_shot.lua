-- Generic: load ROM named in out/bh_rom.txt, take screenshots at a few frame counts, log to out/bh_log.txt
local out = "G:/GitHub/Anaroch_N64/out/"
local f = io.open(out .. "bh_rom.txt", "r"); local rom = f:read("*l"); f:close()
local log = io.open(out .. "bh_log.txt", "w")
log:write("start rom=" .. tostring(gameinfo.getromname()) .. "\n"); log:flush()
if gameinfo.getromname() == "Null" or gameinfo.getromname() == "" then client.openrom(rom) end
log:write("after open rom=" .. tostring(gameinfo.getromname()) .. " sys=" .. tostring(emu.getsystemid()) .. "\n"); log:flush()
for _, n in ipairs({30, 120, 300, 600}) do
  while emu.framecount() < n do emu.frameadvance() end
  client.screenshot(out .. "bh_f" .. n .. ".png")
  log:write("frame " .. emu.framecount() .. "\n"); log:flush()
end
log:close()
client.exit()
