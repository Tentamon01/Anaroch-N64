local out = "G:/GitHub/Anaroch_N64/out/"
local f = io.open(out .. "bh_rom.txt", "r"); local rom = f:read("*l"); f:close()
if gameinfo.getromname() == "Null" or gameinfo.getromname() == "" then client.openrom(rom) end
local log = io.open(out .. "bh_regs.txt", "w")
for _, n in ipairs({2, 10, 40, 80}) do
  while emu.framecount() < n do emu.frameadvance() end
  local ok, r = pcall(emu.getregisters)
  log:write("frame " .. emu.framecount() .. ": ")
  if ok and r then
    for _, k in ipairs({"PC", "pc", "ra_lo", "ra", "sp_lo", "t0_lo", "a0_lo"}) do if r[k] then log:write(k .. "=" .. string.format("%08X", r[k] % 4294967296) .. " ") end end
  else log:write("no regs " .. tostring(r)) end
  log:write("\n"); log:flush()
end
local ok, r = pcall(emu.getregisters)
if ok then local keys = {} for k, _ in pairs(r) do keys[#keys + 1] = k end table.sort(keys); log:write(table.concat(keys, ",") .. "\n") end
log:close()
client.exit()
