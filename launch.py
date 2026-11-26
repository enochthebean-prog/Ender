import subprocess, sys, time, webbrowser
from urllib.request import urlopen
from pathlib import Path
url = 'http://localhost:8765'
def running():
    try:
        with urlopen(url + '/api/voices', timeout=1) as response:
            return response.status == 200
    except Exception: return False
if running():
    webbrowser.open(url)
    print('Ender is already running:', url)
else:
    process = subprocess.Popen([sys.executable, str(Path(__file__).with_name('server.py'))])
    try:
        for _ in range(40):
            if process.poll() is not None: raise RuntimeError('Ender server did not start.')
            if running(): break
            time.sleep(0.25)
        else: raise RuntimeError('Ender server took too long to start.')
        webbrowser.open(url)
        print('Open in Chrome or Edge for voice input. Close this terminal to stop Ender.')
        process.wait()
    except KeyboardInterrupt: pass
    finally:
        if process.poll() is None: process.terminate()
