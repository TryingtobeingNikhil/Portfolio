/* Pure, local-only schedules shared by the living illustrations. No clocks
   leave the browser, and visible elapsed time is supplied by each animation. */
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const smooth = n => { n = clamp(n, 0, 1); return n*n*(3-2*n); };

export function skyState(localHour, elapsed = 0) {
  const hour = ((localHour % 24) + 24) % 24;
  const daylight = smooth((hour - 5.5) / 2) * (1 - smooth((hour - 17) / 2.5));
  const dawn = Math.max(0, 1 - Math.abs(hour - 6.5) / 2);
  const dusk = Math.max(0, 1 - Math.abs(hour - 18.25) / 2.25);
  // The engraving keeps its moon in daylight. Let it drift back across
  // the paper during the day so it is already in place at dusk.
  const angle = (hour - 18.5) * Math.PI / 12;
  const dayArc = clamp((hour - 5.5) / 13.5, 0, 1);
  return {
    phase: hour >= 5.5 && hour < 8 ? 'dawn' : hour >= 8 && hour < 17 ? 'day' : hour >= 17 && hour < 19.5 ? 'dusk' : 'night',
    daylight, warmth: Math.max(dawn,dusk), stars: 1 - daylight*.93,
    sun: {
      x: .28 + .44*dayArc + .006*Math.sin(elapsed*.025),
      y: .34 - .19*Math.sin(Math.PI*dayArc),
      alpha: daylight*.82,
    },
    moon: {
      x: .5 - .18*Math.cos(angle) + .009*Math.sin(elapsed*.037),
      y: .29 - .17*Math.max(0,Math.sin(angle))**2 + .008*Math.cos(elapsed*.028),
      alpha: (1-daylight) * .87,
    },
  };
}

export function scheduleMeteor(time, random = Math.random) {
  return {
    start: time + 5 + random()*19,
    duration: 1.0 + random()*.65,
    x: .32 + random()*.54, y: .045 + random()*.12,
    dx: -( .13 + random()*.12 ), dy: .16 + random()*.12,
  };
}

export const TOSS_WINDUP = .35;
export const TOSS_FLIGHT = .68;
export function scheduleToss(time, random = Math.random, first = false) {
  return {
    start: time + (first ? 3 + random()*2 : 9 + random()*7),
    kind: random() < .78 ? 'food' : 'pebble',
    targetX: .42 + random()*.25, targetY: (random()-.5)*.75,
  };
}

// Each pose is a held drawing. The hat lags the head and the boots and
// rod hand stay planted. The open paw coincides with the ballistic release.
export function tossPose(age) {
  if (age < 0) return 'rest';
  if (age < .12) return 'look';
  if (age < .27) return 'reach';
  if (age < TOSS_WINDUP) return 'windup';
  if (age < TOSS_WINDUP + .11) return 'release';
  if (age < TOSS_WINDUP + .27) return 'follow';
  const landed = age - TOSS_WINDUP - TOSS_FLIGHT;
  if (landed < .38) return 'lean';
  if (landed < .66) return 'look';
  return 'rest';
}

// A projected ballistic arc, from the reaching paw to the water surface.
// One normalized trajectory is sampled for both desktop and phone ponds.
export function tossPosition(age, from, to, height) {
  const p = clamp((age - TOSS_WINDUP) / TOSS_FLIGHT, 0, 1);
  return {
    x: from.x + (to.x - from.x)*p,
    y: from.y + (to.y - from.y)*p - 4*height*p*(1-p),
    progress: p,
  };
}

// The mascot watches a harmless floating bobber. No hook, catches, or
// influence on the koi steering; the feed/pebble routine uses its other paw.
export function fishingPose(time,grip,span,surface,still=false){
 const t=still?0:time;
 const breathe=Math.sin(t*.88),reel=Math.sin(t*.39+1.4)**4;
 const tip={x:grip.x-span*(1.58+.07*breathe),y:grip.y-span*(.53+.12*breathe+.10*reel)};
 const float={x:tip.x-span*.12+Math.sin(t*1.27)*span*.055,y:surface+Math.sin(t*1.9)*span*.021};
 return {tip,float,flex:span*(.06+.045*reel),ripple:still?0:((t*.48)%1+1)%1};
}
