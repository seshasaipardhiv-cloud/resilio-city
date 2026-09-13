"""
Download and prepare official LGD datasets for India Administrative Place Index.
"""
import urllib.request
import zipfile
import io
import os
import sys

DEST_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '../data/source_lgd'))
os.makedirs(DEST_DIR, exist_ok=True)

SOURCES = {
    '1-state.csv': 'https://raw.githubusercontent.com/planemad/india-local-government-directory/master/administrative/1-state.csv',
    '2-district.csv': 'https://raw.githubusercontent.com/planemad/india-local-government-directory/master/administrative/2-district.csv',
    '3-subdistrict.csv': 'https://raw.githubusercontent.com/planemad/india-local-government-directory/master/administrative/3-subdistrict.csv',
    'urban-local-body.csv': 'https://raw.githubusercontent.com/planemad/india-local-government-directory/master/municipal/urban-local-body.csv',
    'municipal-directory.csv': 'https://raw.githubusercontent.com/planemad/india-local-government-directory/master/municipal-directory.csv',
    '4-village.csv.zip': 'https://raw.githubusercontent.com/planemad/india-local-government-directory/master/administrative/4-village.csv.zip',
    'cities.json': 'https://raw.githubusercontent.com/lutangar/cities.json/master/cities.json'
}

print(f"Target directory: {DEST_DIR}")

for fname, url in SOURCES.items():
    dest_path = os.path.join(DEST_DIR, fname)
    if os.path.exists(dest_path) and os.path.getsize(dest_path) > 0:
        print(f"[Exists] {fname} ({os.path.getsize(dest_path)} bytes)")
    else:
        print(f"[Downloading] {fname} from {url}...")
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = resp.read()
            with open(dest_path, 'wb') as out_f:
                out_f.write(data)
        print(f"[Saved] {fname} ({len(data)} bytes)")

# Unpack 4-village.csv if needed
village_csv_path = os.path.join(DEST_DIR, '4-village.csv')
village_zip_path = os.path.join(DEST_DIR, '4-village.csv.zip')

if not os.path.exists(village_csv_path) or os.path.getsize(village_csv_path) == 0:
    print(f"[Extracting] 4-village.csv from {village_zip_path}...")
    with zipfile.ZipFile(village_zip_path, 'r') as zf:
        zf.extract('4-village.csv', DEST_DIR)
    print(f"[Extracted] 4-village.csv ({os.path.getsize(village_csv_path)} bytes)")
else:
    print(f"[Exists] 4-village.csv ({os.path.getsize(village_csv_path)} bytes)")

print("All sources successfully prepared in:", DEST_DIR)
