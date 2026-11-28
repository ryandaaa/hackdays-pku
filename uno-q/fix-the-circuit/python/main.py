# Polls the Fix the Circuit! game server and hands the latest result to the sketch.
import json
import threading
import time
import urllib.request

from arduino.app_utils import *

# Tried in order; the first one that answers is used until it stops answering.
# 1. Wi-Fi: the laptop's IP on the same network (check with `ip -4 addr` on the laptop).
# 2. USB: needs `adb reverse tcp:3000 tcp:3000` on the laptop and usb_relay.py running on the board
#    (the app runs in a container, so it reaches the board's localhost through the docker host gateway).
SERVER_URLS = ["http://192.168.1.92:3000", "http://msgpack-rpc-router:3001"]
POLL_SECONDS = 0.5

latest = {"value": "idle:0:3"}


def fetch(url):
    with urllib.request.urlopen(url + "/api/last-result", timeout=1.5) as resp:
        data = json.load(resp)
    lives = max(0, min(3, int(data.get("lives", 3))))
    return f"{data.get('state', 'idle')}:{int(data.get('seq', 0))}:{lives}"


def poll_forever():
    current = None  # URL in use, None while offline
    while True:
        candidates = [current] + [u for u in SERVER_URLS if u != current] if current else SERVER_URLS
        found = None
        for url in candidates:
            try:
                latest["value"] = fetch(url)
                found = url
                break
            except Exception as exc:  # server down, wrong URL, bad JSON
                last_error = exc
        if found != current:
            print(f"game server: {found} online" if found else f"game server: offline ({last_error})", flush=True)
            current = found
        if not found:
            latest["value"] = "idle:0:3"
        time.sleep(POLL_SECONDS)


def get_state(_unused: int = 0) -> str:
    return latest["value"]


Bridge.provide("get_state", get_state)
threading.Thread(target=poll_forever, daemon=True).start()
App.run()
