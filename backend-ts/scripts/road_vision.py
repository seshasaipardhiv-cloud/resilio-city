"""Local-only SegFormer B0 inference for north-up imagery. No remote code or pickle."""
import base64
import io
import json
import math
import os
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from skimage.morphology import skeletonize, remove_small_objects
from skimage.measure import approximate_polygon

ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / ".cache" / "vision"
Image.MAX_IMAGE_PIXELS = 4096 ** 2


def load_image(payload):
    image = Image.open(io.BytesIO(base64.b64decode(payload["image"], validate=True)), formats=("PNG", "JPEG", "TIFF", "WEBP"))
    w, h = image.size
    if min(w,h)<128 or max(w,h)>4096 or image.getexif().get(274,1)!=1:
        raise ValueError("Use north-up RGB imagery between 128 and 4096 pixels per side.")
    if image.mode not in ("RGB","RGBA"):
        raise ValueError("Use an RGB image.")
    bounds = payload.get("bounds")
    mercator = False
    if not bounds:
        tags = getattr(image,"tag_v2",{})
        tie,scale,keys = tags.get(33922),tags.get(33550),tags.get(34735)
        if not tie or not scale or not keys or tags.get(34264):
            raise ValueError("Provide geographic bounds or a north-up GeoTIFF.")
        epsg = {keys[i]:keys[i+3] for i in range(4,len(keys),4) if keys[i+1]==0}
        code=epsg.get(3072,epsg.get(2048))
        if code not in (4326,3857) or epsg.get(1025,1)!=1:
            raise ValueError("Use a pixel-area GeoTIFF in EPSG 4326 or 3857.")
        left,top=tie[3]-tie[0]*scale[0],tie[4]+tie[1]*scale[1]
        bounds=[left,top-h*scale[1],left+w*scale[0],top]
        mercator=code==3857
    west,south,east,north=map(float,bounds)
    if not all(map(math.isfinite,(west,south,east,north))) or west>=east or south>=north:
        raise ValueError("Invalid image extent.")
    def project(x,y):
        a,b=west+(x+.5)*(east-west)/w,north-(y+.5)*(north-south)/h
        if mercator:
            a,b=math.degrees(a/6378137),math.degrees(math.atan(math.sinh(b/6378137)))
        return [a,b]
    for lng,lat in (project(0,0),project(w-1,h-1)):
        if abs(lng)>180 or abs(lat)>85:
            raise ValueError("Invalid image coordinates.")
    return np.asarray(image.convert("RGBA")),project


def infer(rgb,model,device):
    import torch
    from torch.nn import functional as F
    h,w=rgb.shape[:2]
    # Reflect at image boundaries and discard 32 px of context around every tile.
    step=448
    rw,rh=(-w)%step,(-h)%step
    padded=np.pad(rgb,((32,32+rh),(32,32+rw),(0,0)),mode="reflect")
    prob=np.zeros((h,w),np.float32)
    mean=torch.tensor([.485,.456,.406],device=device)[:,None,None]
    std=torch.tensor([.229,.224,.225],device=device)[:,None,None]
    with torch.inference_mode():
        for y in range(0,h,step):
            for x in range(0,w,step):
                tile=torch.from_numpy(padded[y:y+512,x:x+512].copy()).to(device).permute(2,0,1)
                logits=model(pixel_values=((tile/255.-mean)/std).unsqueeze(0)).logits
                scores=F.interpolate(logits,(512,512),mode="bilinear",align_corners=False).softmax(1)[0,2]
                prob[y:y+step,x:x+step]=scores[32:32+min(step,h-y),32:32+min(step,w-x)].cpu().numpy()
    return prob


def centre_lines(mask,project):
    # Preserve branches and closed loops without connecting across the background.
    sk=skeletonize(remove_small_objects(mask,max_size=35,connectivity=2))
    if sk.sum()>250000:
        raise ValueError("Too many candidates. Choose a smaller crop.")
    points=set(zip(*np.nonzero(sk)))
    def adjacent(p):
        y,x=p
        for dy,dx in ((0,1),(1,0),(-1,0),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1)):
            q=(y+dy,x+dx)
            if q not in points: continue
            if dx and dy and ((y,x+dx) in points or (y+dy,x) in points):continue
            yield q
    arcs={p:list(adjacent(p)) for p in points}
    junctions={p for p,v in arcs.items() if len(v)!=2}
    lines=[]
    for p in sorted(points,key=lambda t:(len(arcs[t])==2,t)):
        while arcs[p]:
            line=[p]
            q=p
            while arcs[q]:
                r=arcs[q].pop()
                arcs[r].remove(q)
                line.append(r)
                q=r
                if q in junctions or q==p:break
            if len(line)>=6:
                lines.append([project(float(x),float(y)) for y,x in approximate_polygon(np.array(line),tolerance=1.1)])
    return lines


def main():
    image,project=load_image(json.load(sys.stdin))
    import torch
    from transformers import SegformerForSemanticSegmentation
    torch.set_num_threads(min(6,os.cpu_count() or 1))
    device="cuda" if torch.cuda.is_available() else "cpu"
    model,details=SegformerForSemanticSegmentation.from_pretrained(
        str(MODEL),local_files_only=True,use_safetensors=True,output_loading_info=True)
    if any(details.get(k) for k in ("missing_keys","mismatched_keys","unexpected_keys")) or model.config.id2label.get(2)!="road":
        raise ValueError("Incompatible road model. No results generated.")
    prob=infer(image[:,:,:3],model.to(device).eval(),device)
    lines=centre_lines((prob>=.60)&(image[:,:,3]==255),project)
    print(json.dumps({"lines":lines,"threshold":.60,"device":device}))


if __name__=="__main__":
    try: main()
    except ValueError as exc:
        print(json.dumps({"error":str(exc)[:150]}))

