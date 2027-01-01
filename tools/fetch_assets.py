#!/usr/bin/env python3
"""Descarga recursos CC0 de Poly Haven. Uso: python3 tools/fetch_assets.py <carpeta-temporal>"""
import json,os,subprocess,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
TMP=sys.argv[1]; R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets')
TEX={'asphalt_track':'asphalt','clean_asphalt':'asphalt2','grass_ground':'grass','withered_grass':'dry','gravel_floor_02':'gravel','concrete_wall_008':'concrete','forest_ground_04':'forest','white_stucco':'stucco','clay_roof_tiles_02':'roof'}
SKY={'kloofendal_48d_partly_cloudy_puresky':'dia','kloofendal_43d_clear_puresky':'claro','belfast_sunset_puresky':'atardecer','kloppenheim_06_puresky':'nublado'}
MOD={'fir_sapling':'1k','island_tree_02':'1k','tree_small_02':'1k','shrub_04':'1k'}
def api(a): return json.load(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/'+a,headers={'User-Agent':'asset-fetch/1.0'})))
def get(u,o):
    os.makedirs(os.path.dirname(o),exist_ok=True)
    if not os.path.exists(o): subprocess.run(['curl','-sS','-f','-m','400',u,'-o',o+'.part'],check=True); os.rename(o+'.part',o)
jobs=[]
for a,n in TEX.items():
    f=api(a)
    for k,s,res in (('Diffuse','d','2k' if n in('asphalt','grass') else '1k'),('nor_gl','n','1k'),('arm','r','1k')): jobs.append((f[k][res]['jpg']['url'],f'{R}/tex/{n}_{s}.jpg'))
for a,n in SKY.items():
    f=api(a); jobs+= [(f['hdri']['1k']['hdr']['url'],f'{R}/sky/{n}.hdr'),(f['tonemapped']['url'],f'{TMP}/sky/{n}.jpg')]
for a,r in MOD.items():
    g=api(a)['gltf'][r]['gltf']; jobs.append((g['url'],f'{TMP}/trees/{a}/{a}.gltf')); jobs+=[(v['url'],f'{TMP}/trees/{a}/{k}') for k,v in g['include'].items()]
with ThreadPoolExecutor(8) as ex: list(ex.map(lambda j:get(*j),jobs))
for n in SKY.values(): subprocess.run(['sips','-z','2048','4096','-s','formatOptions','82',f'{TMP}/sky/{n}.jpg','--out',f'{R}/sky/{n}.jpg'],check=True,stdout=subprocess.DEVNULL)
