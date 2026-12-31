"""Run Live mode over a real clip in Chrome and write an annotated video. Usage: python3 tests/annotate.py clip.mov out.mp4 [face|dots]"""
import base64, functools, http.server, os, shutil, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright

clip, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
mode = sys.argv[3] if len(sys.argv) > 3 else "face"
tmp = tempfile.mkdtemp()

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def translate_path(self, path):
        return clip if path == "/clip" else super().translate_path(path)

server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=os.getcwd()))
threading.Thread(target=server.serve_forever, daemon=True).start()

JS = """async mode => {
  const { demux, decode, canvasFor, draw } = await import('./track.js');
  const { Live } = await import('./live.js');
  const clip = await demux(await (await fetch('/clip')).blob());
  let ctx, show, live, n = 0, status = '', metrics = null;
  const log = [];
  await decode(clip, (frame, t) => {
    const vw = frame.displayWidth, vh = frame.displayHeight;
    if (!ctx) {
      ctx = canvasFor(vw, vh, clip.rotation);
      show = document.createElement('canvas'); show.width = ctx.canvas.width * 2; show.height = ctx.canvas.height * 2;
      live = new Live({ mode, hand: 'R', zeroAtAddress: false, onReady: () => log.push(['BEEP', n]), onPutt: m => metrics = m, onStatus: s => { status = s; log.push([s, n]); } });
    }
    draw(ctx, frame, vw, vh, clip.rotation);
    live.frame(ctx, n / 60);
    const g = show.getContext('2d');
    g.drawImage(ctx.canvas, 0, 0, show.width, show.height);
    live.draw(g, 2);
    g.font = 'bold 40px system-ui'; g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(0, 0, show.width, 64); g.fillStyle = '#fff'; g.fillText(status, 24, 45);
    window.save(n++, show.toDataURL('image/jpeg', 0.9));
  });
  return { log, n, metrics: metrics && { ...metrics, trace: undefined, ballTrack: undefined } };
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    def save(i, url):
        with open(f"{tmp}/{i:05d}.jpg", "wb") as f:
            f.write(base64.b64decode(url.split(",", 1)[1]))
    page.expose_function("save", save)
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    page.add_script_tag(path="vendor/mp4box.all.min.js")
    res = page.evaluate(JS, mode)
    for row in res["log"]:
        print(row)
    print(res["n"], "frames", {k: round(v, 2) for k, v in (res["metrics"] or {}).items() if isinstance(v, float)}, "errors:", errors)
    browser.close()
server.shutdown()
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-framerate", "60", "-i", f"{tmp}/%05d.jpg", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", out], check=True)
print("frames in", tmp)
