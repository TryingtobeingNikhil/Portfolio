/* Banner-only atmosphere. The pond still uses the original day/night cycle.
   Both paper editions remain a night-sky illustration throughout the day. */
import { skyState } from './living-motion.js?v=4';

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const ease = n => { n = clamp(n, 0, 1); return n*n*(3-2*n); };

export function celestialState(hour, elapsed = 0) {
  const local = skyState(hour, elapsed);
  return {
    ...local,
    stars: .46 + local.stars * .54,
    moon: {
      x: clamp(local.moon.x + .035*Math.sin(elapsed*.022), .14, .86),
      y: clamp(local.moon.y + .035 + .025*Math.sin(elapsed*.018), .14, .44),
      alpha: .46 + local.moon.alpha*.54,
    },
  };
}

// First viewing gets a quiet aurora after a short wait. Subsequent visits to
// the ribbon are separated by longer, independently random resting periods.
export function scheduleAurora(time, random = Math.random, first = false) {
  return {
    start: time + (first ? 2 + random()*3 : 20 + random()*32),
    duration: 22 + random()*13,
    phase: random()*Math.PI*2,
  };
}

export function auroraAmount(time, schedule, daylight = 0) {
  const age = (time - schedule.start) / schedule.duration;
  if (age <= 0 || age >= 1) return 0;
  return ease(age/.26) * ease((1-age)/.35) * (1 - .45*daylight);
}

// The canvas fills its own layout dimensions rather than cropping a 3:1
// virtual scene. Give the moon a safe margin even on very narrow screens.
export function moonPlacement(state, width, height) {
  const radius = clamp(height*.066, 7, 20);
  const inset = radius*2.4;
  return { x: clamp(state.moon.x*width, inset, width-inset), y: clamp(state.moon.y*height, inset, height-inset), radius };
}

// A continuous, asymmetric auroral glow field. The two ribbons have
// different phases, smooth widths and an irregular drifting brightness
// envelope, so there are no regularly spaced rays or banding.
export function auroraRibbon(x, time, phase, ribbon = 0) {
  const u = clamp((x - .055) / .89, 0, 1);
  const drift = phase + time*.068 + ribbon*1.35;
  const edge = Math.sin(Math.PI*u) ** 1.6;
  const center = .58-ribbon*.145 + .053*Math.sin(u*8.2+drift) + .022*Math.sin(u*15.3-drift*.61);
  const upper = .125 + .078*(.5+.5*Math.sin(u*10.7+drift*.87));
  const lower = .034 + .031*(.5+.5*Math.sin(u*6.4-drift*.63));
  const intensity = edge*(.65+.35*(.5+.5*Math.sin(u*5.6+drift*.73)))*(ribbon?.60:1);
  return {center,upper,lower,intensity};
}

export function auroraDensity(y, ribbon) {
  const delta=y-ribbon.center;
  const distance=Math.abs(delta)/(delta<0?ribbon.upper:ribbon.lower);
  return distance>=1 ? 0 : ribbon.intensity*(1-ease(distance));
}

// An artistic sidereal time-lapse: the celestial plate and every live star
// share one gentle transform, while the engraved horizon remains stationary.
export function siderealDrift(elapsed) {
  const t=elapsed*.018;
  return {x:.037*Math.sin(t),y:.008*Math.sin(t*.73),angle:.024*Math.sin(t*.82),scale:1+.11*ease(elapsed/8)};
}
export function siderealPoint(x,y,width,height,drift) {
  const dx=(x-.5)*width*drift.scale,dy=(y-.5)*height*drift.scale;
  const c=Math.cos(drift.angle),s=Math.sin(drift.angle);
  return {x:width*(.5+drift.x)+dx*c-dy*s,y:height*(.5+drift.y)+dx*s+dy*c};
}

// Independent, gentle scintillation rather than simultaneous flashing.
export function starShimmer(time,phase,speed) {
  return .31+.57*(.5+.5*Math.sin(time*speed+phase))**1.8+.12*(.5+.5*Math.sin(time*speed*.47+phase*2.31));
}
