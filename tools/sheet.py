import sys
from PIL import Image
n=sys.argv[2:];im=[Image.open(f'/tmp/s_{k}.png').convert('RGB').resize((896,504)) for k in n]
W=Image.new('RGB',(896*2,504*((len(im)+1)//2)))
for i,m in enumerate(im): W.paste(m,(896*(i%2),504*(i//2)))
W.save(sys.argv[1])
