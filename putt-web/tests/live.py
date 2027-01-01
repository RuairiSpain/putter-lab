"""Fake 60 fps camera: ball alone, putter slides in, holds, strokes. Tap the ball and watch Live mode. Run from putt-web/."""
import functools, http.server, math, os, subprocess, sys, tempfile, threading, time
import cv2, numpy as np
from playwright.sync_api import sync_playwright

FACE, PATH, BALL_DIR, BACK, DOWN, BACK_MM, BALL_MS = -2.0, 1.5, -1.5, 0.75, 0.375, 200, 1.6
W, H, FPS, PPM, HOME = 960, 540, 60, 40 / 42.67, (480, 270)
SIDE = -1 if "left" in sys.argv else 1          # 1: putter right of the ball, play to the left
PORTRAIT = "portrait" in sys.argv               # upright picture
UPDOWN = PORTRAIT != ("cross" in sys.argv)      # stroke up and down the screen; "cross": against the long side
tmp = tempfile.mkdtemp()
rng = np.random.default_rng(1)
mat = np.clip(np.array((50, 90, 40)) + cv2.GaussianBlur(rng.normal(0, 18, (H, W, 3)), (0, 0), 1.2) * 2, 0, 255).astype(np.uint8)
for x in (250, 340, 620, 700):
    cv2.circle(mat, (x, 270), 7, (235, 235, 235), -1, cv2.LINE_AA)   # printed dots on the mat
cv2.line(mat, (0, 150), (W, 150), (200, 210, 200), 5)

def poly(img, pts, col):
    cv2.fillConvexPoly(img, (np.array(pts) * 16).round().astype(np.int32), col, cv2.LINE_AA, 4)

START, STRIKE = 6.0, 6.0 + BACK + DOWN

def frame(t):
    img = mat.copy()
    s = l = 0.0
    th = math.radians(FACE)
    if START <= t < START + BACK: s = -BACK_MM * (1 - math.cos(math.pi * (t - START) / BACK)) / 2
    elif START + BACK <= t < STRIKE: s = -BACK_MM * math.cos((t - START - BACK) / DOWN * math.pi / 2)
    elif t >= STRIKE: s = BACK_MM * 1.3 * math.sin(min(math.pi / 2, (t - STRIKE) * BACK_MM * math.pi / (2 * DOWN) / (BACK_MM * 1.3)))
    if START <= t:
        l = s * math.tan(math.radians(PATH))
        th = math.radians(FACE + s / BACK_MM * (5 if s < 0 else 3))
    slide = 250 * min(1, max(0, (3.5 - t) / 1.5)) if t < 3.5 else 0   # enters between 2 and 3.5 s
    d = max(0, t - STRIKE) * BALL_MS * 1000
    ball = (HOME[0] + SIDE * -d * math.cos(math.radians(BALL_DIR)) * PPM, HOME[1] + SIDE * -d * math.sin(math.radians(BALL_DIR)) * PPM)
    if t >= 2:
        fx = HOME[0] + SIDE * (20 + 4 - s * PPM + slide)
        fy = HOME[1] - SIDE * l * PPM
        n = (math.cos(th), math.sin(th))
        def at(u, v):   # u along face (mm), v behind face (mm)
            return (fx + SIDE * (n[0] * v - n[1] * u) * PPM, fy + SIDE * (n[1] * v + n[0] * u) * PPM)
        poly(img, [at(-52, 0), at(52, 0), at(52, 28), at(-52, 28)], (175, 172, 168))
        poly(img, [at(-30, 28), at(30, 28), at(18, 55), at(-18, 55)], (60, 60, 65))
        poly(img, [at(-2, 4), at(2, 4), at(2, 50), at(-2, 50)], (235, 235, 235))
        poly(img, [at(52, 2), at(230, 2), at(230, 12), at(52, 12)], (150, 150, 155))   # shaft in line with the face
    cv2.circle(img, (int(ball[0] * 16), int(ball[1] * 16)), 320, (245, 245, 245), -1, cv2.LINE_AA, 4)
    return img

for i in range(int(12 * FPS)):
    f = frame(i / FPS)
    if UPDOWN: f = cv2.rotate(f, cv2.ROTATE_90_COUNTERCLOCKWISE)
    h, w = (960, 540) if PORTRAIT else (540, 960)
    if f.shape[:2] != (h, w):                    # trim and pad around the centre, where the ball is
        side = f[f.shape[0] // 2 - 270:f.shape[0] // 2 + 270, f.shape[1] // 2 - 270:f.shape[1] // 2 + 270]
        f = np.full((h, w, 3), (50, 90, 40), np.uint8)
        f[h // 2 - 270:h // 2 + 270, w // 2 - 270:w // 2 + 270] = side
    cv2.imwrite(f"{tmp}/{i:05d}.png", f)
y4m = f"{tmp}/cam.y4m"
subprocess.run(["ffmpeg", "-loglevel", "error", "-framerate", str(FPS), "-i", f"{tmp}/%05d.png", "-pix_fmt", "yuv420p", y4m], check=True)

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
    if "frozen" in sys.argv:     # a camera whose mediaTime never changes
        page.add_init_script("""const f = HTMLVideoElement.prototype.requestVideoFrameCallback;
            HTMLVideoElement.prototype.requestVideoFrameCallback = function (cb) { return f.call(this, (n, m) => cb(n, { mediaTime: 0 })); };""")
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    if "opencv" in sys.argv:
        page.click("[data-engine=opencv]")
    page.click("#live")
    page.wait_for_selector("#stage.live", timeout=30000)
    page.wait_for_timeout(700)
    box = page.locator("#overlay").bounding_box()
    page.locator("#overlay").click(position={"x": box["width"] / 2 + 3, "y": box["height"] / 2 - 2})
    seen, shots, start = [], set(), time.time()
    while time.time() - start < 12:
        s = page.inner_text("#status")
        if not seen or seen[-1] != s:
            seen.append(s)
        for key in ("Bring", "Ready", "Forward", "Putt measured"):
            if s.startswith(key) and key not in shots:
                shots.add(key); page.locator("#stage").screenshot(path=f"{tmp}/{key.split()[0]}.png")
        page.wait_for_timeout(40)
    got = page.evaluate("JSON.parse(localStorage.getItem('putts')) || []")
    print("states:", " > ".join(seen))
    print(page.inner_text("#fpsnow"))
    for g in got:
        print({k: round(g[k], 2) for k in ("face", "path", "ballDir", "ballSpeed", "back", "down")})
    print("errors:", errors, "\nscreens:", tmp)
    browser.close()
server.shutdown()
