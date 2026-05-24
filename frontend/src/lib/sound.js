/**
 * Web Audio API helper that synthesizes a short two-tone "ding" without any
 * external asset. Returns a play function that gracefully no-ops if the
 * browser hasn't unlocked audio yet (autoplay policy).
 */
let _audioCtx = null;

function getCtx() {
    if (typeof window === "undefined") return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!_audioCtx) _audioCtx = new AC();
    return _audioCtx;
}

/**
 * Call once after a user interaction (button click) to unlock audio playback
 * in browsers that block it by default.
 */
export async function unlockAudio() {
    const ctx = getCtx();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
        try {
            await ctx.resume();
        } catch {
            return false;
        }
    }
    return ctx.state === "running";
}

/** Play a cheerful two-tone notification. */
export function playNotification() {
    const ctx = getCtx();
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.value = 0.18;
    master.connect(ctx.destination);

    const tones = [
        { freq: 880, start: 0, dur: 0.18 },   // A5
        { freq: 1318.5, start: 0.16, dur: 0.25 }, // E6
    ];
    for (const t of tones) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = t.freq;
        gain.gain.setValueAtTime(0.0001, now + t.start);
        gain.gain.exponentialRampToValueAtTime(1, now + t.start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + t.start + t.dur);
        osc.connect(gain).connect(master);
        osc.start(now + t.start);
        osc.stop(now + t.start + t.dur + 0.05);
    }
}
