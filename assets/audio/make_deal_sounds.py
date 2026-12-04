# -*- coding: utf-8 -*-
"""生成更接近真实纸牌的发牌音效（44.1kHz 单声道 WAV）。

- deal-1.wav ~ deal-3.wav：牌离手时的纸片摩擦 / 轻弹声
- land-1.wav ~ land-3.wav：牌落到桌面的轻拍声

运行：python make_deal_sounds.py
之后可直接用同名文件替换，无需改代码。
"""
import math
import os
import random
import struct
import wave

RATE = 44100
OUT = os.path.dirname(os.path.abspath(__file__))


def noise(n, seed):
    rng = random.Random(seed)
    return [rng.uniform(-1.0, 1.0) for _ in range(n)]


def bandpass(sig, f0, q):
    """二阶带通（双二阶滤波器），用来做出纸片的高频摩擦质感。"""
    w0 = 2.0 * math.pi * f0 / RATE
    alpha = math.sin(w0) / (2.0 * q)
    b0 = alpha
    b2 = -alpha
    a0 = 1.0 + alpha
    a1 = -2.0 * math.cos(w0)
    a2 = 1.0 - alpha
    x1 = x2 = y1 = y2 = 0.0
    out = []
    for x in sig:
        y = (b0 / a0) * x + (b2 / a0) * x2 - (a1 / a0) * y1 - (a2 / a0) * y2
        x2, x1 = x1, x
        y2, y1 = y1, y
        out.append(y)
    return out


def lowpass_one(sig, a):
    y = []
    prev = 0.0
    for x in sig:
        prev += a * (x - prev)
        y.append(prev)
    return y


def env(n, decay, attack=0.003):
    """指数衰减包络，带短促淡入。"""
    out = []
    a = max(1, int(RATE * attack))
    for i in range(n):
        t = i / RATE
        gain = math.exp(-t * decay)
        if i < a:
            gain *= i / a
        out.append(gain)
    return out


def normalize(sig, peak=0.8):
    m = max(1e-6, max(abs(x) for x in sig))
    return [max(-1.0, min(1.0, x * (peak / m))) for x in sig]


def fade_out(sig, seconds=0.012):
    n = len(sig)
    f = min(n, int(RATE * seconds))
    for i in range(f):
        sig[n - 1 - i] *= i / f
    return sig


def make_flick(variant):
    """牌从牌堆/手中弹出的短促纸片声。"""
    duration = 0.085 + variant * 0.012
    n = int(RATE * duration)
    center = {1: 2400.0, 2: 3300.0, 3: 1900.0}[variant]
    decay = {1: 70.0, 2: 85.0, 3: 60.0}[variant]
    e = env(n, decay, attack=0.002)

    hiss = bandpass(noise(n, 100 + variant), center, 0.85)
    body = lowpass_one(noise(n, 200 + variant), 0.045)
    sig = [hiss[i] * e[i] * 0.9 + body[i] * e[i] * 0.12 for i in range(n)]

    # 卡片边缘的极短“哒”声
    click_n = min(n, int(RATE * 0.005))
    click_f = {1: 3000.0, 2: 3600.0, 3: 2600.0}[variant]
    for i in range(click_n):
        t = i / RATE
        sig[i] += math.sin(2.0 * math.pi * click_f * t) * math.exp(-t * 260.0) * 0.18

    return fade_out(normalize(sig, 0.72))


def make_land(variant):
    """牌落在桌面上的软轻拍声。"""
    n = int(RATE * 0.18)
    tap_f = {1: 185.0, 2: 225.0, 3: 165.0}[variant]
    sig = [0.0] * n

    # 低频闷响
    for i in range(n):
        t = i / RATE
        sig[i] += math.sin(2.0 * math.pi * tap_f * t) * math.exp(-t * 30.0) * 0.55

    # 桌面 / 绒布的短促摩擦
    felt = lowpass_one(noise(n, 300 + variant), 0.11)
    fe = env(n, 38.0, attack=0.001)
    for i in range(n):
        sig[i] += felt[i] * fe[i] * 0.38

    # 纸面轻拍的高频细节
    slap = bandpass(noise(n, 400 + variant), 1500.0, 1.1)
    se = env(n, 75.0, attack=0.001)
    for i in range(n):
        sig[i] += slap[i] * se[i] * 0.16

    return fade_out(normalize(sig, 0.66))


def write_wav(path, samples):
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(s * 32767)) for s in samples))


for v in (1, 2, 3):
    write_wav(os.path.join(OUT, 'deal-%d.wav' % v), make_flick(v))
    write_wav(os.path.join(OUT, 'land-%d.wav' % v), make_land(v))

print('generated deal-1..3.wav and land-1..3.wav')
