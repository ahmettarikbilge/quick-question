"""Build from NLTK wordnet.zip, keeping pairs with a shared Turkish sense."""
import json,re,sys,zipfile
from pathlib import Path
vendor=Path('dist/client/vendor')
if not vendor.exists(): vendor=Path('dist/vendor')
z=zipfile.ZipFile(sys.argv[1])
(vendor/'LICENSE-wordnet.txt').write_bytes(z.read('wordnet/LICENSE'))
glosses={w:tr.replace('_',' ').split(', ')[:8] for w,tr in json.loads((vendor/'en-tr.json').read_text()).items()}
result={}
for pos in ['verb','noun','adj','adv']:
    for line in z.read('wordnet/data.'+pos).decode().splitlines():
        if not line or not line[0].isdigit():continue
        cols=line.split('|')[0].split()
        terms=[w.replace('_',' ') for w in cols[4:4+2*int(cols[3],16):2] if re.fullmatch('[a-z][a-z_-]{2,28}',w)]
        for w in terms:
            for other in terms:
                if w==other or other.replace('ise','ize')==w.replace('ise','ize'):continue
                for i,tr in enumerate(glosses.get(w,())):
                    if len(tr)<3 or tr not in glosses.get(other,()):continue
                    score=3*i+glosses[other].index(tr)+len(other)/10
                    if w not in result or score<result[w][0]:result[w]=(score,other,tr)
                    break
(vendor/'synonyms.json').write_text(json.dumps({k:v[1:] for k,v in result.items()},ensure_ascii=False,separators=(',',':')))
print(len(result))
