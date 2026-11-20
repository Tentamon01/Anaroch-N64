"""The last step of build_bizhawk.sh: python tools/bizhawk_rom.py <in.z64> <out.z64> <unstripped.elf>

libdragon asks whether the emulator has EMUX (its debugging extension) with special COP0 instructions. The console
ignores them; BizHawk's cores may not. They are made NOPs, so the answer is "no EMUX", as on the console. Only words
inside .text are touched (the segments hold data too, and floats of 32-256 can look like these instructions), which
needs the code uncompressed in the ROM: build_bizhawk.sh builds with N64_ROM_ELFCOMPRESS=0.
"""
import struct, sys

src, dst, elfpath = sys.argv[1:4]
rom = bytearray(open(src, 'rb').read())
elf = rom.find(b'\x7fELF', 0x1000, 0x40000)

# .text's addresses, from the unstripped ELF
E = open(elfpath, 'rb').read()
shoff = struct.unpack_from('>I', E, 0x20)[0]; shentsize, shnum, shstrndx = struct.unpack_from('>HHH', E, 0x2E)
strtab = struct.unpack_from('>10I', E, shoff + shstrndx * shentsize)[4]
text = []
for i in range(shnum):
    name, typ, flags, addr, off, size = struct.unpack_from('>6I', E, shoff + i * shentsize)
    nm = E[strtab + name:E.index(bytes(1), strtab + name)].decode()
    if nm == '.text' or nm.startswith('.text.'): text.append((addr, addr + size))
assert text, 'no .text in ' + elfpath

# the EMUX instructions: COP0 with CO set and a function 0x20-0x2C (no real COP0 operation)
phoff = struct.unpack_from('>I', rom, elf + 0x1C)[0]; phnum = struct.unpack_from('>H', rom, elf + 0x2C)[0]
nops = 0
for i in range(phnum):
    typ, off, va, pa, fsz, msz, flags, al = struct.unpack_from('>8I', rom, elf + phoff + i * 32)
    if typ != 1 or not flags & 1: continue                # (loadable, executable)
    for a in range(elf + off, elf + off + fsz - 3, 4):
        v = va + a - (elf + off)
        if not any(t0 <= v < t1 for t0, t1 in text): continue
        w = struct.unpack_from('>I', rom, a)[0]
        if w >> 25 == 0b0100001 and 0x20 <= (w & 0x3F) <= 0x2C:
            struct.pack_into('>I', rom, a, 0); nops += 1
assert nops, 'no EMUX instructions found: is the code compressed? (N64_ROM_ELFCOMPRESS=0)'
print(f'{nops} EMUX instructions made NOPs')
open(dst, 'wb').write(rom)
print(f'wrote {dst}')
