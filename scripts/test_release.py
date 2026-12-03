import json,pathlib,collections,hashlib,xml.etree.ElementTree as ET,asyncio,math
from playwright.async_api import async_playwright
P=pathlib.Path(__file__).resolve().parents[1]
def load(f):return json.load(open(P/f))
o=load('data/observations.json');v=load('data/visuals.json');c=load('data/countries.json');r=load('data/learning/country-routes.json');ids={x['id'] for x in o};vi={x['id']:x for x in v};src={s['id'] for s in load('data/sources.json')}
assert len(ids)==1000 and len(c)==50 and all(n==20 for n in collections.Counter(x['country_code'] for x in o).values())
assert len(vi)==len(v)
for x in o:
 assert x['visual_ids'] and all(i in vi for i in x['visual_ids'])
 assert all(s in src for s in x['source_ids'])
 assert (P/x['image']).exists()
for x in v:
 f=P/x['file'];assert f.exists();assert hashlib.sha256(f.read_bytes()).hexdigest()==x['sha256']
 if f.suffix=='.svg':ET.parse(f)
for x in r:
 assert set(x['all_clue_ids'])=={y['id'] for y in o if y['country_code']==x['country_code']}
 assert any(len(s.get('clue_ids',[]))>=3 for s in x['steps'] if s['stage']=='regional')
async def main():
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(headless=True,args=['--no-sandbox']);page=await browser.new_page(viewport={'width':1440,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  await page.goto((P/'index.html').as_uri());await page.wait_for_timeout(500)
  assert await page.locator('#countrycards .card').count()==50
  for cc in [x['code'] for x in c]:
   await page.evaluate('(cc)=>showCountry(cc)',cc)
   assert await page.locator('article.clue').count()==20,cc
   await page.locator('article.clue img').evaluate_all('(es)=>{es.forEach(e=>e.loading="eager");return Promise.all(es.map(e=>e.decode()))}')
   assert await page.locator('article.clue img').evaluate_all('(es)=>es.every(e=>e.naturalWidth>0)'),cc
  await page.evaluate("showCountry('CO')");await page.screenshot(path=str(P/'docs/country-view.png'),full_page=False)
  await page.evaluate("compare('JP','TW')");assert await page.locator('article.clue').count()==40
  for tab in ['solar','method','groups','quiz','progress','countries']:
   await page.evaluate('(k)=>tab(k)',tab)
  result=await page.evaluate("solar(80,0,'',false,'unknown')");assert abs(result[0][0]+33.44)<1e-6
  result=await page.evaluate("solar(90,0,'',false,'unknown')");assert abs(result[0][1]-23.44)<1e-6
  assert await page.evaluate("JSON.stringify(solar(30,0,'',false,'north'))===JSON.stringify(solar(30,0,'',false,'south'))")
  await page.evaluate("tab('quiz');answer('s1',1)");assert 'Doğru' in await page.locator('#ans-s1').inner_text()
  await page.set_viewport_size({'width':390,'height':844});await page.evaluate("showCountry('TR')");assert await page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1')
  assert not errors,errors
  await browser.close()
 return {'structural_tests':'passed','browser_tests':'passed','countries_opened':50,'observation_cards_checked':1000,'all_rendered_images_decoded':True,'solar_boundary_tests':'passed','mobile_overflow_test':'passed','javascript_errors':errors,'note_tr':'Teknik testler olgusal bağımsız doğrulama anlamına gelmez.'}
res=asyncio.run(main());(P/'docs/test-report.json').write_text(json.dumps(res,ensure_ascii=False,indent=2));print(res)
