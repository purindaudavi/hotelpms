let audio: AudioContext | null = null;
let lastPlayed = 0;

export async function unlockNotificationSound() {
  if (typeof window === "undefined" || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") await audio.resume();
  } catch { /* Sound may be unavailable until the browser accepts a user gesture. */ }
}

export function playNotificationSound() {
  if (!audio || audio.state !== "running" || Date.now() - lastPlayed < 1000) return;
  try {
    lastPlayed = Date.now();
    const start = audio.currentTime;
    for (const [offset, frequency] of [[0, 880], [0.12, 1174.66]]) {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.type = "sine";
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.0001, start + offset);
      volume.gain.exponentialRampToValueAtTime(0.045, start + offset + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.28);
      tone.connect(volume); volume.connect(audio.destination);
      tone.onended = () => { tone.disconnect(); volume.disconnect(); };
      tone.start(start + offset); tone.stop(start + offset + 0.3);
    }
  } catch { /* A sound failure must not stop the visible notification. */ }
}
