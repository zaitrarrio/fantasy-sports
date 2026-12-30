"""Paint out the small maker's marks the video model likes to put on black kit: any small, light blob that sits alone in dark cloth.
unbrand.py IN.mp4 OUT.mp4 START SECONDS"""
import subprocess, sys
import cv2
import numpy as np

W, H = 1088, 1920
K = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))


def marks(im):
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV); lum = cv2.GaussianBlur(im.max(axis=2), (3, 3), 0)
    kit = ((hsv[..., 0] > 60) & (hsv[..., 0] < 90) & (hsv[..., 1] > 130) & (hsv[..., 2] > 40)).astype(np.uint8)  # the green sash and trim
    near = cv2.dilate(cv2.resize(cv2.morphologyEx(kit, cv2.MORPH_OPEN, K(5)), (W // 4, H // 4)), K(41)); near = cv2.resize(near, (W, H), interpolation=cv2.INTER_NEAREST)
    light = ((lum.astype(np.int16) - cv2.medianBlur(lum, 61).astype(np.int16) > 34) & (near > 0)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(light, connectivity=8); out = np.zeros((H, W), np.uint8)
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if not (12 <= a <= 750 and w <= 62 and h <= 62): continue
        x0, y0, x1, y1 = max(0, x - 16), max(0, y - 16), min(W, x + w + 16), min(H, y + h + 16); me = (lab[y0:y1, x0:x1] == i).astype(np.uint8)
        ring = (cv2.dilate(me, K(23)) > 0) & (cv2.dilate(me, K(9)) == 0); px = im[y0:y1, x0:x1][ring].astype(int)
        if len(px) and (px.max(axis=1) < 62).mean() > 0.6: out[y0:y1, x0:x1] |= cv2.dilate(me, K(9))
    return out


if __name__ == "__main__":
    src, dst, start, secs = sys.argv[1:5]; size = W * H * 3
    rd = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", start, "-t", secs, "-i", src, "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE)
    wr = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", "24", "-i", "-", "-ss", start, "-t", secs, "-i", src, "-map", "0:v", "-map", "1:a?",
                           "-vf", "scale=720:1270:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-maxrate", "5M", "-bufsize", "5M", "-g", "24", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-shortest", dst], stdin=subprocess.PIPE)
    n = 0
    while len(buf := rd.stdout.read(size)) == size:
        im = np.frombuffer(buf, np.uint8).reshape(H, W, 3); m = marks(im); wr.stdin.write(cv2.inpaint(im, m, 5, cv2.INPAINT_TELEA).tobytes() if m.any() else buf); n += 1
    wr.stdin.close(); wr.wait(); print(n, "frames")
