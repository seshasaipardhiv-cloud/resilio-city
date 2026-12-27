"""Offline pipeline checks. The controlled masks and test weights do not measure model accuracy."""
import base64
from io import BytesIO
import os
from pathlib import Path
import sys
import unittest
from types import SimpleNamespace
from PIL import Image, TiffImagePlugin
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend-ts"/"scripts"))
import road_vision as vision


def payload(image,**kwargs):
    output=BytesIO()
    image.save(output,**kwargs)
    return dict(image=base64.b64encode(output.getvalue()).decode())


class RoadVision(unittest.TestCase):
    def test_geographic_bounds(self):
        p=payload(Image.new("RGB",(200,200)),format="PNG")
        with self.assertRaises(ValueError):
            vision.load_image(p)
        image,locate=vision.load_image(dict(p,bounds=[71,22,73,24]))
        self.assertEqual(image.shape,(200,200,4))
        self.assertEqual(locate(99.5,99.5),[72,23])
        with self.assertRaises(ValueError):
            vision.load_image(dict(p,bounds=[73,22,71,24]))

    def test_geotiff(self):
        tags=TiffImagePlugin.ImageFileDirectory_v2()
        tags[33550]=(.001,.001,0.0)
        tags[33922]=(0.,0.,0.,72.,23.,0.)
        tags[34735]=(1,1,0,1,2048,0,1,4326)
        _,locate=vision.load_image(payload(Image.new("RGB",(200,200)),format="TIFF",tiffinfo=tags))
        self.assertAlmostEqual(locate(0,0)[1],22.9995)

    def test_gap_and_junctions(self):
        mask=np.zeros((128,128),bool)
        mask[20:25,10:50]=1
        mask[20:25,70:120]=1
        mask[60:65,10:120]=1
        mask[45:120,62:67]=1
        lines=vision.centre_lines(mask,lambda x,y:[x,y])
        self.assertEqual(len(lines),6)
        for line in lines:
            if line[0][1]<35:
                self.assertFalse(min(p[0] for p in line)<50 and max(p[0] for p in line)>70)

    def test_overlapping_inference(self):
        import torch
        torch.set_num_threads(3)
        def controlled(pixel_values):
            self.assertEqual(tuple(pixel_values.shape),(1,3,512,512))
            logits=torch.zeros(1,7,512,512)
            logits[:,2]=pixel_values[:,0]*6
            return SimpleNamespace(logits=logits)
        image=np.zeros((515,960,3),np.uint8)
        image[445:452,:,0]=255
        p=vision.infer(image,controlled,"cpu")
        self.assertEqual(tuple(p.shape),(515,960))
        self.assertTrue((p[445:452,:]>.99).all())
        self.assertTrue((p[:445,:]<.01).all())

    def test_segformer_tensor_contract(self):
        import torch
        from transformers import SegformerConfig,SegformerForSemanticSegmentation
        torch.set_num_threads(3)
        # Architecture only. Never registered as application weights.
        model=SegformerForSemanticSegmentation(SegformerConfig(num_labels=7)).eval()
        p=vision.infer(np.zeros((128,128,3),np.uint8),model,"cpu")
        self.assertTrue(np.isfinite(p).all())
        self.assertEqual(p.shape,(128,128))


if __name__=="__main__":unittest.main()
