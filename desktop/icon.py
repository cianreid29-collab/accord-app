"""Generate Accord's macOS icon with Pillow."""
from PIL import Image,ImageDraw
im=Image.new("RGBA",(1024,1024))
d=ImageDraw.Draw(im)
d.rounded_rectangle((94,94,930,930),192,fill="#0b1120",outline="#475568",width=5)
mask=Image.new("L",im.size)
pen=ImageDraw.Draw(mask)
for x,y,end in [(240,535,694),(376,406,604),(512,274,712),(648,384,534),(784,471,671)]:
 pen.rounded_rectangle((x-46,y-46,x+46,end+46),46,fill=255)
gradient=Image.new("RGB",(1,1024))
for y in range(1024):
 t=min(1,max(0,(y-205)/560))
 gradient.putpixel((0,y),(int(210-160*t),int(255-40*t),int(248-56*t)))
im.paste(gradient.resize(im.size),mask=mask)
im.save("Accord.icns")
