if gameinfo.getromname() == "Null" or gameinfo.getromname() == "" then client.openrom("G:/GitHub/Anaroch_N64/anaroch64.z64") end
-- BizHawk smoke test: boot, title, start, walk north, attack; screenshots into out/.
local out = "G:/GitHub/Anaroch_N64/out/"
local function run(n, pad, analog)
  for i = 1, n do
    if pad then joypad.set(pad) end
    if analog then joypad.setanalog(analog) end
    emu.frameadvance()
  end
end
run(240)
client.screenshot(out .. "bh_title.png")
run(4, {["P1 Start"] = true}); run(60)
client.screenshot(out .. "bh_start.png")
run(70, nil, {["P1 X Axis"] = 0, ["P1 Y Axis"] = 100})
client.screenshot(out .. "bh_walk.png")
run(30, nil, {["P1 X Axis"] = 0, ["P1 Y Axis"] = 0})
run(3, {["P1 A"] = true}); run(20)
client.screenshot(out .. "bh_attack.png")
run(200)
client.screenshot(out .. "bh_later.png")
client.exit()
