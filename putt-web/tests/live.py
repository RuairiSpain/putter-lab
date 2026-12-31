"""Feed synthetic putts to Chrome as a fake 60 fps camera and watch Live mode. Run from putt-web/."""
import functools, http.server, os, subprocess, sys, threading, time
src = open("tests/e2e.py").read().split("class Quiet")[0]
src = src.replace("0.3 + BACK", "1.2 + BACK").replace("t < 0.3:", "t < 1.2:").replace("t < 0.3 +", "t < 1.2 +").replace("(t - 0.3", "(t - 1.2")
exec(src.replace("FPS, PPM, HOME = 960, 540, 240,", "FPS, PPM, HOME = 960, 540, 60,")
     .replace("s, l, th, ball = state(i / FPS)", "s, l, th, ball = state(max(0, i / FPS - 2.5))")
     .replace("ONE + 1) - 1) * FPS)", "ONE + 1) + 2.5) * FPS)"))
from playwright.sync_api import sync_playwright
y4m = f"{tmp}/cam.y4m"
subprocess.run(["ffmpeg", "-loglevel", "error", "-i", clip, "-pix_fmt", "yuv420p", y4m], check=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=os.getcwd()))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
        f"--use-file-for-fake-video-capture={y4m}", "--autoplay-policy=no-user-gesture-required"])
    page = browser.new_page(viewport={"width": 844, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    page.click(f"[data-mode={MODE}]")
    page.click("#live")
    seen, shots, start = [], set(), time.time()
    while time.time() - start < PUTTS * (ONE + 1) + 3:
        s = page.inner_text("#status")
        if not seen or seen[-1] != s:
            seen.append(s)
        for key in ("Ready", "Forward", "Putt measured"):
            if s.startswith(key) and key not in shots:
                shots.add(key); page.locator("#stage").screenshot(path=f"{tmp}/{key.split()[0]}.png")
        page.wait_for_timeout(50)
    got = page.evaluate("JSON.parse(localStorage.getItem('putts')) || []")
    print("states:", " > ".join(seen))
    print(page.inner_text("#fpsnow"))
    for g in got:
        print({k: round(g[k], 2) for k in ("face", "path", "ballDir", "ballSpeed", "back", "down")})
    print("errors:", errors, "\nscreens:", tmp)
    browser.close()
server.shutdown()
