# Omit optional LC_UUID to make room for the signing command on Intel.
import struct
b=bytearray(open('links/clock-x86_64','rb').read());i=32
count,size=struct.unpack_from('<II',b,16)
for _ in range(count):
 c,n=struct.unpack_from('<II',b,i)
 if c==0x1b:
  b[i:32+size]=b[i+n:32+size]+bytes(n)
  struct.pack_into('<II',b,16,count-1,size-n)
  break
 i+=n
open('links/intel','wb').write(b)
