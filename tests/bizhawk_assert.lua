-- BizHawk (Mupen64Plus): catches a failed assertion as it is raised (an execute hook on libdragon's assert functions,
-- addresses passed in out/bh_assert.txt: one hex address per line) and logs its arguments as strings into
-- out/bh_assert_log.txt; then exits. (The inspector's screen may not show on that core.)
local out = "G:/GitHub/Anaroch_N64_Sprite/out/"
local f = io.open(out .. "bh_rom.txt", "r"); local rom = f:read("*l"); f:close()
local addrs = {}
for line in io.lines(out .. "bh_assert.txt") do addrs[#addrs + 1] = tonumber(line, 16) end
local log = io.open(out .. "bh_assert_log.txt", "w")
if gameinfo.getromname() == "Null" or gameinfo.getromname() == "" then client.openrom(rom) end
local function rd8(a)
  for _, dom in ipairs({"RDRAM", "System Bus"}) do
    local ok, v = pcall(memory.read_u8, a, dom)
    if ok then return v end
  end
  return 0
end
local function str(p)
  if p == nil or p == 0 then return "(null)" end
  local t = {}
  for _, base in ipairs({p % 0x20000000, p}) do
    t = {}
    for i = 0, 200 do
      local c = rd8(base + i)
      if c == 0 then break end
      t[#t + 1] = string.char(c)
    end
    if #t > 0 then break end
  end
  return table.concat(t)
end
local hit = 0
local function on_hit()
  hit = hit + 1
  if hit > 3 then return end
  local r = emu.getregisters()
  local function g(n) local v = r[n .. "_lo"] or r[n] or 0; return v % 4294967296 end
  log:write(string.format("hit pc=%08X ra=%08X a0=%08X a1=%08X a2=%08X a3=%08X\n", g("PC") , g("ra"), g("a0"), g("a1"), g("a2"), g("a3")))
  for _, n in ipairs({"a0", "a1", "a2", "a3"}) do log:write("  " .. n .. ": " .. str(g(n)) .. "\n") end
  log:flush()
end
for _, a in ipairs(addrs) do
  local ok, e = pcall(event.onmemoryexecute, on_hit, a)
  log:write("hook " .. string.format("%08X", a) .. " " .. tostring(ok) .. " " .. tostring(e) .. "\n")
end
log:write("domains: " .. table.concat(memory.getmemorydomainlist(), ", ") .. "\n"); log:flush()
while emu.framecount() < 300 and hit < 3 do emu.frameadvance() end
for i = 1, 5 do emu.frameadvance() end
log:write("end frame " .. emu.framecount() .. " hits " .. hit .. "\n")
log:close()
client.exit()
