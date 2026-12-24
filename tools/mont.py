import sys
from PIL import Image
o=sys.argv[1];a=[Image.open(f'/tmp/s_{n}.png').convert('RGB') for n in sys.argv[2:]];w=a[0].width;h=a[0].height;W=Image.new('RGB',(w,h*len(a)))
for k,i in enumerate(a): W.paste(i,(0,h*k))
W.save(o)
