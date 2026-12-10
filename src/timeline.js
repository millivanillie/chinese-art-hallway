// timeline.js: the bar along the bottom of the screen, with one stop per era.
// It's built from the `sections` list (which comes from periods.js), so if
// you add or remove an era, the timeline updates by itself.
//
// This file only handles the PAGE (HTML) side: making the buttons and
// highlighting the current era. main.js decides what a jump actually does,
// by passing in an `onPick` function. (Passing a function to be called later
// is called a CALLBACK.)

export function buildTimeline(sections, onPick) {
  const bar = document.getElementById('timeline');
  const stops = new Map(); // era id -> its button, so we can highlight it later

  sections.forEach((section, index) => {
    const { period } = section;
    const stop = document.createElement('button');
    stop.className = 'stop';
    // The dot, then the name underneath. textContent keeps it plain text.
    const dot = document.createElement('span');
    dot.className = 'dot';
    const label = document.createElement('span');
    label.className = 'label';
    label.textContent = period.name;
    stop.append(dot, label);
    stop.title = `${period.name} · ${period.years}`; // the tooltip when you hover
    stop.addEventListener('click', (event) => {
      event.stopPropagation(); // don't let the click "fall through" to the start screen
      onPick(index);
    });
    bar.append(stop);
    stops.set(period.id, stop);
  });

  // main.js calls this whenever you walk into a new era.
  return function highlight(periodId) {
    for (const [id, stop] of stops) stop.classList.toggle('current', id === periodId);
  };
}
