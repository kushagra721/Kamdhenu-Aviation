/**
 * ============================================================================
 *  CONFIRMATION FEEDBACK — the sound a punch makes
 * ============================================================================
 *
 * Attendance is marked at arm's length: the worker is looking at the camera,
 * not at the screen, and the result panel appears a moment after they have
 * already started lowering the phone. A tone is what tells them it landed.
 *
 * SYNTHESISED, NOT A BUNDLED FILE. Two reasons, and the second is the one that
 * matters: an mp3 has to be fetched and decoded before it can play, which on a
 * cold start is exactly the moment this needs to be instant — and it would ship
 * an asset for something a dozen lines of Web Audio produce identically. It
 * also works with no network at all, which a site frequently has.
 *
 * IN AND OUT SOUND DIFFERENT — rising for in, falling for out. A supervisor
 * running a gate hears which way somebody was marked without looking, and the
 * pair is the whole reason the direction is passed in rather than playing one
 * generic beep.
 *
 * EVERYTHING HERE IS BEST EFFORT. A device with the media volume down, an
 * unsupported context, a browser that refuses to resume — none of that is a
 * reason for a punch to fail, so every path is swallowed.
 */

/** One context for the app. Creating one per beep leaks: browsers cap the
 *  number of live AudioContexts and stop honouring new ones. */
let ctx = null;

const context = () => {
  if (ctx) return ctx;
  const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
};

/**
 * Creates and unlocks the audio context from inside a user gesture.
 *
 * Autoplay policy only lets audio start after an interaction, and by the time a
 * punch succeeds the chain has been through a full-screen camera activity and a
 * network round trip — far too late to count. Calling this in the tap handler
 * is what makes the tone at the end actually audible.
 */
export const primeAudio = () => {
  const audio = context();
  if (audio && audio.state === 'suspended') audio.resume().catch(() => {});
};

/**
 * One note. `at` is an offset from now, so a caller sequences a pair without
 * timers — Web Audio's own clock is sample-accurate where `setTimeout` is not,
 * and two notes a hair apart is the difference between a chime and a stutter.
 *
 * The gain envelope is not decoration: starting or stopping a sine at full
 * amplitude produces an audible click, which on a confirmation tone sounds like
 * a fault.
 */
const note = (audio, freq, at, duration = 0.12, peak = 0.22) => {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, audio.currentTime + at);

  const start = audio.currentTime + at;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain).connect(audio.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
};

/**
 * The confirmation for a completed punch.
 *
 * 'IN'  — two rising notes, the "accepted" shape a turnstile or a card reader
 *         makes.
 * 'OUT' — the same pair falling, so the two are told apart by ear alone.
 */
export const playPunchTone = async (direction) => {
  const audio = context();
  if (!audio) return;
  try {
    // The camera activity backgrounds the WebView, which suspends the context;
    // without this the tone is scheduled onto a clock that is not running and
    // is simply never heard.
    if (audio.state === 'suspended') await audio.resume();
    if (direction === 'OUT') {
      note(audio, 1174.66, 0);      // D6
      note(audio, 880, 0.13);       // A5
    } else {
      note(audio, 880, 0);          // A5
      note(audio, 1174.66, 0.13);   // D6
    }
  } catch {
    // Muted, blocked, or unsupported — the punch already succeeded.
  }
};

/**
 * The counterpart for a punch that did NOT happen.
 *
 * Without it, adding a success tone makes silence ambiguous: a worker who hears
 * nothing cannot tell "not recognised" from "the sound is off", and at arm's
 * length that is the moment they walk away assuming they clocked in. A low
 * double tone is deliberately unlike the rising pair.
 */
export const playErrorTone = async () => {
  const audio = context();
  if (!audio) return;
  try {
    if (audio.state === 'suspended') await audio.resume();
    note(audio, 320, 0, 0.16, 0.2);
    note(audio, 240, 0.17, 0.22, 0.2);
  } catch {
    // As above.
  }
};
