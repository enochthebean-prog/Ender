"""Verify Piper files and recover interrupted downloads on either platform."""
import json, os, subprocess
from pathlib import Path
from piper import PiperVoice
root=Path(__file__).resolve().parent/'voices'
root.mkdir(exist_ok=True)
name='en_US-lessac-medium'
model=root/(name+'.onnx'); config=root/(name+'.onnx.json')
def valid():
    try:
        json.loads(config.read_text(encoding='utf-8'))
        if model.stat().st_size<5_000_000: return False
        PiperVoice.load(str(model))
        return True
    except Exception: return False
if not valid():
    print('Downloading or repairing the Piper voice…')
    base='https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium/'
    for target in (model,config):
        temporary=target.with_name(target.name+'.part')
        subprocess.run(['curl','-fL','--retry','2',base+target.name,'-o',str(temporary)],check=True)
        os.replace(temporary,target)
    if not valid(): raise RuntimeError('Piper voice verification failed. Run the launcher again.')
print('Piper voice verified.')
