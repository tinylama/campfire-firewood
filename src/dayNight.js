/**
 * Clock-driven day → dusk → night → dawn cycle from the viewer's local time.
 * Returns a continuous phase in [0,1] where 0 is deep night and 1 is full day.
 */

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Local decimal hour (0–24). */
export function localDecimalHour(date = new Date()) {
  return (
    date.getHours() +
    date.getMinutes() / 60 +
    date.getSeconds() / 3600 +
    date.getMilliseconds() / 3600000
  );
}

/**
 * Day amount: 1 = full day, 0 = full night.
 * Transition windows (local time):
 *   night → dawn: 5:00–7:00
 *   day:          7:00–17:30
 *   dusk → night: 17:30–20:00
 *   night:        20:00–5:00
 */
export function dayAmountFromHour(hour) {
  if (hour >= 7 && hour < 17.5) return 1;
  if (hour >= 20 || hour < 5) return 0;
  if (hour >= 5 && hour < 7) return smoothstep(5, 7, hour);
  // 17.5 → 20 dusk
  return 1 - smoothstep(17.5, 20, hour);
}

export function getDayNightState(date = new Date()) {
  const hour = localDecimalHour(date);
  const day = dayAmountFromHour(hour);
  const night = 1 - day;
  // dusk/dawn peak near mid-transition
  let twilight = 0;
  if (hour >= 5 && hour < 7) twilight = 1 - Math.abs(hour - 6) / 1;
  else if (hour >= 17.5 && hour < 20) twilight = 1 - Math.abs(hour - 18.75) / 1.25;
  twilight = Math.max(0, Math.min(1, twilight));

  return {
    hour,
    day,
    night,
    twilight,
    isNight: night > 0.55,
    needsHeadlamp: night > 0.35,
  };
}

const DAY_SKY = { r: 0.55, g: 0.72, b: 0.92 };
const DUSK_SKY = { r: 0.72, g: 0.38, b: 0.22 };
const NIGHT_SKY = { r: 0.02, g: 0.03, b: 0.07 };

const DAY_SUN = { r: 1.0, g: 0.95, b: 0.8 };
const DUSK_SUN = { r: 1.0, g: 0.55, b: 0.28 };
const NIGHT_SUN = { r: 0.25, g: 0.32, b: 0.55 };

const DAY_AMB = { r: 0.73, g: 0.85, b: 1.0 };
const DUSK_AMB = { r: 0.55, g: 0.35, b: 0.28 };
const NIGHT_AMB = { r: 0.08, g: 0.1, b: 0.18 };

function mix3(a, b, t) {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  };
}

function mixSky(day, twilight) {
  // Blend day↔night, then pull toward dusk tones by twilight.
  const base = mix3(NIGHT_SKY, DAY_SKY, day);
  return mix3(base, DUSK_SKY, twilight * (1 - Math.abs(day - 0.5) * 0.4));
}

function mixSun(day, twilight) {
  const base = mix3(NIGHT_SUN, DAY_SUN, day);
  return mix3(base, DUSK_SUN, twilight * 0.85);
}

function mixAmb(day, twilight) {
  const base = mix3(NIGHT_AMB, DAY_AMB, day);
  return mix3(base, DUSK_AMB, twilight * 0.7);
}

export function lightingFromState(state) {
  const { day, night, twilight } = state;
  const sky = mixSky(day, twilight);
  const sun = mixSun(day, twilight);
  const amb = mixAmb(day, twilight);

  // Sun elevation: high in day, low at dusk, below horizon at night.
  const elevationDeg = -8 + day * 38 + twilight * 6;
  const azDeg = 120 + (1 - day) * 40;

  return {
    sky,
    sunColor: sun,
    ambientColor: amb,
    sunIntensity: 0.15 + day * 3.85 + twilight * 0.6,
    ambientIntensity: 0.25 + day * 1.75,
    exposure: 0.75 + day * 0.35,
    fogDensity: 0.018 + night * 0.035,
    elevationDeg,
    azDeg,
    groundTint: {
      r: 0.15 + day * 0.55 + twilight * 0.2,
      g: 0.18 + day * 0.55 + twilight * 0.05,
      b: 0.12 + day * 0.35,
    },
  };
}
