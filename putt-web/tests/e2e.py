"""Render a synthetic 240 fps putt, load it in Chrome, tap, and compare the numbers. Run from putt-web/."""
import functools, http.server, math, os, subprocess, tempfile, threading
import cv2, numpy as np
from playwright.sync_api import sync_playwright

FACE, PATH, BALL_DIR, BACK, DOWN, BACK_MM, BALL_MS = -2.0, 1.5, -1.5, 0.75, 0.375, 200, 1.6
W, H, FPS, PPM, HOME = 960, 540, 240, 40 / 42.67, (480, 270)
tmp = tempfile.mkdtemp()

def state(t):
    ti = 0.3 + BACK + DOWN
    peak = BACK_MM * math.pi / (2 * DOWN)
    if t < 0.3: s = 0
    elif t < 0.3 + BACK: s = -BACK_MM * (1 - math.cos(math.pi * (t - 0.3) / BACK)) / 2
    elif t < ti: s = -BACK_MM * math.cos((t - 0.3 - BACK) / DOWN * math.pi / 2)
    else: s = BACK_MM * 1.3 * math.sin(min(math.pi / 2, (t - ti) * peak / (BACK_MM * 1.3)))
    l = s * math.tan(math.radians(PATH))
    th = math.radians(FACE + s / BACK_MM * (5 if s < 0 else 3))
    d = max(0, t - ti) * BALL_MS * 1000
    return s, l, th, (HOME[0] + d * math.cos(math.radians(BALL_DIR)) * PPM, HOME[1] + d * math.sin(math.radians(BALL_DIR)) * PPM)

def circle(img, p, r, col):
    cv2.circle(img, (int(round(p[0] * 16)), int(round(p[1] * 16))), int(r * 16), col, -1, cv2.LINE_AA, 4)

marks = []
for i in range(int((0.3 + BACK + DOWN + 0.6) * FPS)):
    s, l, th, ball = state(i / FPS)
    img = np.full((H, W, 3), (50, 90, 40), np.uint8)
    c = (HOME[0] + (s - 32) * PPM, HOME[1] + l * PPM)
    pts = [(c[0] - math.sin(th) * k * PPM, c[1] + math.cos(th) * k * PPM) for k in (40, -40)]
    for p, col in zip(pts, [(200, 40, 220), (0, 140, 255)]):
        circle(img, p, 9, col)
    circle(img, ball, 20, (245, 245, 245))
    if i == 0: marks = [HOME, pts[0], pts[1]]
    cv2.imwrite(f"{tmp}/{i:05d}.png", img)
clip = f"{tmp}/putt.mp4"
subprocess.run(["ffmpeg", "-loglevel", "error", "-framerate", str(FPS), "-i", f"{tmp}/%05d.png",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", clip], check=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=os.getcwd()))
threading.Thread(target=server.serve_forever, daemon=True).start()

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    page.set_input_files("#file", clip)
    page.wait_for_function("document.getElementById('status').textContent.includes('Tap the ball')", timeout=20000)
    for x, y in marks:
        box = page.locator("#overlay").bounding_box()
        page.locator("#overlay").click(position={"x": x / W * box["width"], "y": y / H * box["height"]})
    page.wait_for_function("/Done|lost|not|No /.test(document.getElementById('status').textContent)", timeout=90000)
    print(page.inner_text("#status"))
    got = page.evaluate("JSON.parse(localStorage.getItem('putts'))")
    if got:
        g = got[-1]
        for k, want in dict(face=FACE, path=PATH, ballDir=BALL_DIR, ballSpeed=BALL_MS, back=BACK, down=DOWN, backMM=BACK_MM).items():
            print(f"{k:10} got {g[k]:8.3f}  want {want}")
    page.evaluate("document.getElementById('video').currentTime = %f" % (0.3 + BACK + DOWN + 0.05))
    page.wait_for_timeout(500)
    page.screenshot(path=f"{tmp}/practice.png")
    page.click("#demo"); page.click("nav button[data-tab=report]")
    page.screenshot(path=f"{tmp}/report.png", full_page=True)
    print("errors:", errors, "\nscreens:", tmp)
    browser.close()
server.shutdown()
