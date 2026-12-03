import ast,json,pathlib,base64,re
P=pathlib.Path(__file__).resolve().parents[1]
def load(s):return json.loads((P/s).read_text())
# Reuse the already-tested solar/route interface without running historical non-idempotent generators.
H=(P/'scripts/viewer-template.html').read_text()
paths=[]
for f in load('data/geography/natural-earth-world.geojson')['features']:
 p=f['properties'];polys=f['geometry']['coordinates'] if f['geometry']['type']=='MultiPolygon' else [f['geometry']['coordinates']]
 segments=['M'+'L'.join(f'{(a+180)*2:.2f},{(90-b)*2:.2f}' for a,b,*_ in ring)+'Z' for poly in polys for ring in poly]
 paths.append({'code':p.get('ISO_A2_EH'),'name':p['ADMIN'],'path':''.join(segments)})
D={k:load(v) for k,v in {'countries':'data/countries.json','observations':'data/observations.json','sources':'data/sources.json','categories':'data/categories.json','geography':'data/geography/country-latitudes.json','routes':'data/learning/country-routes.json','clusters':'data/learning/clusters.json','solar_rules':'data/learning/solar-rules.json','exercises':'data/learning/exercises.json','comparisons':'data/relations/comparisons.json','confusions':'data/relations/confusion-neighbours.json','progress':'data/progress.json','visuals':'data/visuals.json'}.items()};D['map_paths']=paths
for v in D['visuals']:
 f=P/v['file'];ext=f.suffix.lower();mime='image/svg+xml' if ext=='.svg' else 'image/png' if ext=='.png' else 'image/jpeg';v['data_uri']='data:'+mime+';base64,'+base64.b64encode(f.read_bytes()).decode()
H=H.replace('ÖĞRENME 0.3','ÖĞRENME 0.4').replace('346 ülke gözlemi','1.000 görselli gözlem').replace('Araştırma sürümü. Ülke başına 20 kayıt hedefi henüz tamamlanmadı. Ortak dersler bu hedefe kopyalanıp sayılmıyor. Kesin ülke eleme ve konum olasılığı üretilmiyor.','50 ülke × 20 gözlem. Her gözlemde açıklayıcı şema; 18 kayıtta ayrıca lisanslı fotoğraf vardır. Şema, gerçek sahne kanıtı değildir. Kaynaklar çoğunlukla tek yayıncıdır; kesin ülke eleme ve olasılık üretilmez.')
H=H.replace("let active='solar'","let active='countries'")
start=H.index('function obsCard(');end=H.index('function showCountry(',start)
H=H[:start]+'''function visualFigure(v){return `<figure class="visual"><img loading="lazy" src="${v.data_uri}" alt="${E(v.title_tr||v.title||'İlgili gözlem için açıklayıcı şema')}"/><figcaption><b>${v.type.includes('photograph')?'Lisanslı fotoğraf':v.type==='licensed_sign_illustration'?'Lisanslı levha çizimi':'Açıklayıcı şema · fotoğraf değil'}</b><br>${E(v.review_note_tr||v.depiction_note_tr||v.limitations_tr||'Şekli öğretir; ülkeye özgülük veya sıklık kanıtı değildir.')}<details><summary>Görsel kaynağı / lisans</summary>${E(v.author||v.creator)} · ${E(v.license)} ${v.source_page?`<a target="_blank" rel="noopener" href="${E(v.source_page)}">Kaynak ↗</a>`:''}<br>${E(v.modifications||'Bu proje için özgün çizim.')}<br>${v.license_url?`<a href="${E(v.license_url)}" target="_blank" rel="noopener">Lisans şartları ↗</a>`:''}</details></figcaption></figure>`}
function obsCard(x){let vs=x.visual_ids.map(id=>D.visuals.find(v=>v.id===id));return `<article class="clue" id="${x.id}"><div class="id">${E(x.id)} / ${E(D.categories[x.category])}</div><div class="clue-layout"><div>${vs.map(visualFigure).join('')}</div><div><p><b>${E(x.observation_tr)}</b></p><span class="tag">${E(x.strength)}</span><span class="tag">${x.scope==='region'?'Ülke içi: '+E(x.region_tr):'Ülke tanıma'}</span><p class="muted">${E(x.caveat_tr)}</p><details><summary>Kaynak ve kullanım koşulları</summary><p class="muted">${E((x.prerequisites_tr||[]).join(' '))}<br>Kaynak durumu: ${E(x.review_status)} · ${x.source_item_id?'Kaynak madde: '+E(x.source_item_id):'Önceki çekirdekten; madde düzeyi yeniden doğrulama yok.'}</p>${sourceLinks(x)}</details></div></div></article>`}
''' +H[end:]
H=H.replace('${r.current_country_observations}/20 ülke gözlemi. Hedefe kalan ${r.missing_to_target}; tamamlanmış profil değil.','${r.current_country_observations}/20 görselli gözlem · ${c.available_categories.length} kategori. Bölgesel kapsam dengeli sayıda, fakat bağımsız doğrulama tamamlanmış değildir.')
H=H.replace('Eksikleri ve rotayı aç','Görselleri ve rotayı aç').replace('D.progress.new_country_observations}','D.progress.new_country_observations_this_release}')
H=H.replace('<h3>${E(r.title_tr)}</h3><p>${E(r.explanation_tr)}</p>','<h3>${E(r.title_tr)}</h3>${r.visual_ids.map(id=>visualFigure(D.visuals.find(v=>v.id===id))).join(\'\')}<p>${E(r.explanation_tr)}</p>')
H=H.replace("o=D.observations.filter(x=>x.country_code===code&&x.scope==='country')","o=D.observations.filter(x=>x.country_code===code).sort((x,y)=>x.category.localeCompare(y.category))")
H=H.replace('Şema, gerçek sahne kanıtı değildir.','Şema, gerçek sahne kanıtı değildir; fotoğraf kapsamı %1,8’dir.')
H=H.replace('</style>','''.visual{margin:8px 0 14px}.visual img{display:block;width:100%;height:auto;background:#f7f5ed;border:1px solid var(--line);border-radius:6px}.visual figcaption{font-size:11px;line-height:1.5;color:var(--muted);padding:8px 2px}.clue-layout{display:grid;grid-template-columns:minmax(220px,1fr) minmax(200px,1fr);gap:20px}.two{grid-template-columns:minmax(240px,290px) 1fr}.clue{scroll-margin-top:20px} .visual details{margin-top:4px}@media(max-width:1150px){.clue-layout{grid-template-columns:1fr}}@media(max-width:850px){.two{grid-template-columns:minmax(0,1fr)}.card{min-width:0;overflow-wrap:anywhere}.grid{grid-template-columns:minmax(0,1fr)}}@media(min-width:1500px){main{max-width:1700px}} </style>''')
# Shared exercises show their supporting visual instead of text-only disconnected questions.
H=H.replace('<h3>${E(q.prompt_tr)}</h3><div class="rows">','<h3>${E(q.prompt_tr)}</h3>${visualFigure(D.visuals.find(v=>v.clue_id===q.evidence_id||v.rule_id===q.evidence_id))}<div class="rows">')
# Make route IDs actionable, not merely printed labels.
H=H.replace("E(s.clue_ids.join(', '))","s.clue_ids.map(id=>`<a href=\"#${id}\">${E(id)}</a>`).join(', ')")
H=H.replace("showCountry('CO')", "showCountry(&quot;CO&quot;)")
(P/'OGRENME.html').write_text(H.replace('__DATA__',json.dumps(D,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')))
(P/'index.html').write_text((P/'OGRENME.html').read_text())
print('Built self-contained viewer:',(P/'index.html').stat().st_size)
