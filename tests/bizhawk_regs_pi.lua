-- BizHawk (Mupen64Plus): after 120 frames, the memory domains and the PI's registers (the cartridge DMA) into
-- out/bh_pi.txt; then exits. (Why libdragon's IPL3 waits forever on the PI's DMA-busy bit.)
local out = "G:/GitHub/Anaroch_N64_Sprite/out/"
local f = io.open(out .. "bh_rom.txt", "r"); local rom = f:read("*l"); f:close()
local log = io.open(out .. "bh_pi.txt", "w")
if gameinfo.getromname() == "Null" or gameinfo.getromname() == "" then client.openrom(rom) end
while emu.framecount() < 120 do emu.frameadvance() end
log:write("domains: " .. table.concat(memory.getmemorydomainlist(), ", ") .. "\n")
local function rd(dom, a)
  local ok, v = pcall(function() return memory.read_u32_be(a, dom) end)
  return ok and string.format("%08X", v) or ("err " .. tostring(v))
end
for _, dom in ipairs({"System Bus"}) do
  for _, r in ipairs({{"PI_DRAM_ADDR", 0x04600000}, {"PI_CART_ADDR", 0x04600004}, {"PI_RD_LEN", 0x04600008}, {"PI_WR_LEN", 0x0460000C}, {"PI_STATUS", 0x04600010},
                      {"MI_INTR", 0x04300008}, {"RI_MODE", 0x04700000}, {"RI_SELECT", 0x0470000C}}) do
    log:write(dom .. " " .. r[1] .. " = " .. rd(dom, r[2]) .. "\n")
  end
end
local ok, regs = pcall(emu.getregisters)
if ok and regs then
  local keys = {} for k, v in pairs(regs) do keys[#keys + 1] = k end
  table.sort(keys)
  for _, k in ipairs(keys) do log:write(k .. "=" .. string.format("%X", regs[k] % 4294967296) .. " ") end
  log:write("\n")
end
log:close()
client.exit()
