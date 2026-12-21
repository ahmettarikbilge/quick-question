"""Rebuild the optional local part-of-speech index from TURKZEN dictionary.json.
Use python3 scripts/lexicon.py path/to/dictionary.json from the project root.
The original MIT notice is in dist/vendor/LICENSE-en-tr.
"""
import collections, json, re, sys
from pathlib import Path

roles={'n.':'n','v.':'v','adj.':'j','adv.':'r','prep.':'p','conj.':'c'}
words=collections.defaultdict(dict)
for entry in json.loads(Path(sys.argv[1]).read_text()):
    if entry.get('category') not in {'Common Usage','General'}:continue
    word=entry['word'].strip().lower()
    pos=roles.get(entry.get('type'))
    tr=entry['tr'].strip().replace('_',' ')
    if not pos or not re.fullmatch('[a-z]{2,25}',word) or not tr or len(tr)>40:continue
    if pos not in words[word]:words[word][pos]=tr
# For single-role entries the existing bilingual dictionary already contains the gloss.
output={w:next(iter(roles)) if len(roles)==1 else roles for w,roles in words.items()}
Path('dist/vendor/en-roles.json').write_text(json.dumps(output,ensure_ascii=False,separators=(',',':'),sort_keys=True))
print(len(output))
