// The accelerated clock and pickup thresholds reproduce the approved walkthrough.
export const example = {
  balance:42, level:4, xp:90, nextLevel:120, expedition:5, target:6,
  duration:504, kilometres:0.61, pickups:[132,348], tick:200, step:12,
  checkpoint:'Park Gate', distance:350,
  members:['L','A','J']
};

export function metrics(seconds:number) {
  const distance = seconds * example.kilometres / example.duration;
  const pace = Math.round(example.duration / example.kilometres);
  const pad = (n:number) => String(n).padStart(2,'0');
  return {
    timer: pad(Math.floor(seconds/60)) + ':' + pad(seconds%60),
    distance:distance.toFixed(2),
    pace:distance > .02 ? Math.floor(pace/60) + "'" + pad(pace%60) + '"' : '—',
    coins:example.pickups.filter(at => seconds >= at).length,
    fraction:seconds / example.duration
  };
}
