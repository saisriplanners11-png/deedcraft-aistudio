from pathlib import Path
from pypdf import PdfReader
from pdf2image import convert_from_path
from PIL import Image, ImageDraw
import json
root=Path(json.loads(Path('notes/staged-template-migration/stage-2/validation.json').read_text())['outputDirectory'])/'visual'
poppler=r'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt\dependencies\native\poppler\Library\bin'
report=[]
for pdf in sorted(root.glob('*.pdf')):
    reader=PdfReader(pdf)
    tiles=[]
    for i,page in enumerate(reader.pages):
        text=page.extract_text()
        assert text.strip(), f'{pdf.name}: blank page {i+1}'
        assert 'CURRENT TEMPLATE REVIEW' not in text
        img=convert_from_path(pdf,dpi=110,first_page=i+1,last_page=i+1,poppler_path=poppler)[0]
        img.save(root/f'{pdf.stem}-page-{i+1}.png')
        img.thumbnail((340,490))
        tile=Image.new('RGB',(360,515),'white');tile.paste(img,(10,20));ImageDraw.Draw(tile).text((10,3),f'{pdf.stem} / {i+1}',fill='black');tiles.append(tile)
    for start in range(0,len(tiles),6):
        batch=tiles[start:start+6];sheet=Image.new('RGB',(1080,515*((len(batch)+2)//3)),'#ddd')
        for j,tile in enumerate(batch):sheet.paste(tile,((j%3)*360,(j//3)*515))
        sheet.save(root/f'{pdf.stem}-contact-{start//6}.png')
    report.append({'file':pdf.name,'pages':len(reader.pages),'blankPages':0})
    print(pdf.name,len(reader.pages),flush=True)
(root/'page-report.json').write_text(json.dumps(report,indent=2))
