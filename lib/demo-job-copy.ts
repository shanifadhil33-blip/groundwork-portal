import { demoRoundTwoTranslations } from './demo-round-two-copy';

// Exact case 3 / Ridgeline fixture text; never broaden this to arbitrary job data.
export const DEMO_JOB_TITLES = [
  'Replace lobby light fixture',
  'Service rooftop ventilation',
  'Repair entry door closer',
  'Inspect emergency lighting',
  'Seal loading bay threshold',
  'Replace washroom tap',
  'Adjust meeting room cooling',
  'Repair stairwell handrail',
  'Clear courtyard drainage',
  'Test access control reader',
  'Replace corridor ceiling tile',
  'Service water pump',
] as const;
/** Older sandboxes may still hold this numbered text; it stays translated. */
export const DEMO_JOB_DESCRIPTION_TEMPLATE = 'Routine facilities request {number}; coordinate access with the site manager.';
/** What the client wrote, one per job title, so each sample job reads like a real request. */
export const DEMO_JOB_DESCRIPTIONS: Record<string, string> = {
  "Replace lobby light fixture": "The main lobby light flickers and then goes out.",
  "Service rooftop ventilation": "The rooftop fan is noisy and the air upstairs feels stale.",
  "Repair entry door closer": "The front door slams shut instead of closing slowly.",
  "Inspect emergency lighting": "Two exit signs stay dark when the power is cut.",
  "Seal loading bay threshold": "Rain comes in under the loading bay door.",
  "Replace washroom tap": "The washroom tap will not turn off fully.",
  "Adjust meeting room cooling": "The meeting room is too cold in the morning and warm after lunch.",
  "Repair stairwell handrail": "The handrail on the second floor stairs is loose.",
  "Clear courtyard drainage": "Water stays in the courtyard after cleaning.",
  "Test access control reader": "The card reader at the side door does not always open it.",
  "Replace corridor ceiling tile": "A ceiling tile in the corridor is stained and sagging.",
  "Service water pump": "The water pump runs all night and the pressure is low.",
  'Fix the leaking pantry tap': 'The pantry tap drips all day.',
};
/**
 * Dec 7 live check: the sample company repeated a dozen titles five times each. These extra sample jobs give every
 * job its own title (no title more than twice), with what the client wrote and what the technician did.
 * Home jobs are for Faisal's villa. Exact fixture copy, shipped in every language like the titles above.
 */
export const DEMO_EXTRA_JOBS: readonly { title: string; description: string; fix: string; trade: string; home?: true; followUp?: true }[] = [
  // The seal jobs in fixture-follow-ups.ts: two waiting for the part, their follow ups, and one fixed.
  { title: 'Fix the dripping basin tap', description: 'The basin tap in the washroom drips all night.', fix: 'Replaced the seal and tightened the tap.', trade: 'plumbing', followUp: true },
  { title: 'Fix the leaking shower mixer', description: 'The shower mixer leaks behind the wall plate.', fix: 'Replaced the mixer seal and tested for leaks.', trade: 'plumbing', followUp: true },
  // The finished seal repair that is still waiting for sign off (#66).
  { title: 'Fix the dripping kitchen tap', description: 'The kitchen tap drips after it is turned off.', fix: 'Fitted a new seal in the kitchen tap and tested it.', trade: 'plumbing', followUp: true },
  { title: 'Fix flickering office lights', description: 'Three ceiling lights in the open office flicker all day.', fix: 'Replaced the faulty drivers and tested each light.', trade: 'electrical' },
  { title: 'Unblock kitchen sink', description: 'The kitchen sink drains very slowly.', fix: 'Cleared the trap and flushed the waste pipe.', trade: 'plumbing' },
  { title: 'Replace broken window blind', description: 'The meeting room blind is stuck halfway down.', fix: 'Fitted a new blind and checked it runs smoothly.', trade: 'general' },
  { title: 'Service split AC unit', description: 'The split AC in reception drips water on the floor.', fix: 'Cleaned the filters and cleared the drain line.', trade: 'ac' },
  { title: 'Repair warehouse roller shutter', description: 'The roller shutter stops halfway when it opens.', fix: 'Greased the guides and reset the motor limits.', trade: 'general' },
  { title: 'Replace faulty power socket', description: 'A wall socket in the office sparks when a plug goes in.', fix: 'Fitted a new socket and tested the circuit.', trade: 'electrical' },
  { title: 'Fix running toilet cistern', description: 'The toilet keeps running after every flush.', fix: 'Replaced the fill valve and set the water level.', trade: 'plumbing' },
  { title: 'Repaint damaged corridor wall', description: 'The corridor wall is scuffed and marked by trolleys.', fix: 'Filled the marks and painted two coats.', trade: 'painting' },
  { title: 'Repair loose floor tiles', description: 'Floor tiles near the entrance are loose and rock underfoot.', fix: 'Lifted the loose tiles and set them again.', trade: 'general' },
  { title: 'Check fire alarm panel', description: 'The fire alarm panel shows a fault light.', fix: 'Found a loose wire on one detector and fixed it.', trade: 'electrical' },
  { title: 'Service hot water heater', description: 'The washroom water heater takes too long to heat up.', fix: 'Cleaned the scale out and replaced the heating element.', trade: 'plumbing' },
  { title: 'Fix sticking office door', description: 'The office door sticks and is hard to close.', fix: 'Planed the door edge and adjusted the hinges.', trade: 'carpentry' },
  { title: 'Replace loading dock light', description: 'The light over the loading dock does not turn on.', fix: 'Fitted a new dock light and checked the timer.', trade: 'electrical' },
  { title: 'Repair car park barrier', description: 'The car park barrier does not lift for some cards.', fix: 'Cleaned the sensor and reset the barrier arm.', trade: 'general' },
  { title: 'Service washroom exhaust fan', description: 'The washroom exhaust fan is loud and pulls very little air.', fix: 'Cleaned the fan and replaced the worn bearing.', trade: 'ac' },
  { title: 'Fix leaking AC pipe', description: 'Water drips from the AC pipe above a desk.', fix: 'Sealed the pipe joint and wrapped new insulation.', trade: 'ac' },
  { title: 'Replace cracked wash basin', description: 'The wash basin is cracked and leaks underneath.', fix: 'Fitted a new basin and sealed it to the wall.', trade: 'plumbing' },
  { title: 'Repair racking guard', description: 'A guard on the racking in aisle 3 is bent.', fix: 'Fitted a new guard and fixed it to the floor.', trade: 'general' },
  { title: 'Fix pantry fridge power', description: 'The pantry fridge loses power at night.', fix: 'Replaced the plug and the fuse.', trade: 'electrical' },
  { title: 'Clear blocked roof gutter', description: 'Rain water spills over the roof gutter.', fix: 'Cleared the gutter and checked the downpipe.', trade: 'plumbing' },
  { title: 'Replace reception door handle', description: 'The reception door handle is loose.', fix: 'Fitted a new handle and tightened the lock.', trade: 'carpentry' },
  { title: 'Inspect water tank float', description: 'The water tank alarm keeps sounding.', fix: 'Cleaned the float switch and checked the water level.', trade: 'plumbing' },
  { title: 'Fix the kitchen sink leak', description: 'Water leaks under the kitchen sink.', fix: 'Tightened the waste pipe and replaced the washer.', trade: 'plumbing', home: true },
  { title: 'Repair villa gate motor', description: 'The villa gate opens slowly and stops halfway.', fix: 'Cleaned the gate track and reset the motor.', trade: 'general', home: true },
  { title: 'Service bedroom AC', description: 'The bedroom AC does not cool at night.', fix: 'Cleaned the filters and topped up the gas.', trade: 'ac', home: true },
];
for (const job of DEMO_EXTRA_JOBS) DEMO_JOB_DESCRIPTIONS[job.title] = job.description;
/** A technician's note on a job waiting for a part, when the sample has no part of its own. */
export const DEMO_NEEDS_PART = 'Checked it. A new part is needed.';
/** Follow ups the technician suggested for the two jobs waiting for a seal: title and what he wrote. */
export const DEMO_FOLLOW_UPS = [
  { title: 'Follow up: Fix the dripping basin tap', problem: 'Fit the new seal when it arrives and test the tap.' },
  { title: 'Follow up: Fix the leaking shower mixer', problem: 'Fit the new seal when it arrives and test the mixer.' },
] as const;
/** What the technician did on the first sample titles, one line each, so no two finished jobs read the same. */
export const DEMO_JOB_FIXES: Record<string, string> = {
  'Replace lobby light fixture': 'Fitted a new LED fixture and checked the switch.',
  'Service rooftop ventilation': 'Cleaned the fan blades and greased the motor bearings.',
  'Repair entry door closer': 'Adjusted the closer arm and tightened the hinges.',
  'Inspect emergency lighting': 'Replaced two exit sign batteries and tested them on battery power.',
  'Seal loading bay threshold': 'Fitted a new rubber seal along the threshold.',
  'Replace washroom tap': 'Fitted a new tap and checked for leaks.',
  'Adjust meeting room cooling': 'Reset the thermostat and balanced the air vents.',
  'Repair stairwell handrail': 'Fixed the handrail brackets with new anchors.',
  'Clear courtyard drainage': 'Cleared the blocked drain and flushed the line.',
  'Test access control reader': 'Cleaned the reader and set the door timer again.',
  'Replace corridor ceiling tile': 'Replaced the stained tile and checked above it for leaks.',
  'Service water pump': 'Replaced the pressure switch and tested the pump.',
  'Fix the leaking pantry tap': 'Replaced the seal and tested the tap.',
  ...Object.fromEntries(DEMO_EXTRA_JOBS.map(job => [job.title, job.fix])),
};
/** Every sample title, for the exact copy that may be translated. */
export const DEMO_ALL_TITLES: readonly string[] = [...DEMO_JOB_TITLES, 'Fix the leaking pantry tap', ...DEMO_EXTRA_JOBS.map(job => job.title)];
export const demoJobDescription = (number: number) => DEMO_JOB_DESCRIPTIONS[DEMO_JOB_TITLES[(((number - 1) % DEMO_JOB_TITLES.length) + DEMO_JOB_TITLES.length) % DEMO_JOB_TITLES.length]];
/** The numbered text older sandboxes still hold, exactly as it was seeded. */
const oldDescription = (number: number) => DEMO_JOB_DESCRIPTION_TEMPLATE.replace('{number}', String(number));
/** Static files contain the template, never numbered job data. Expand only exact seeded instances. */
export function demoJobTranslations(words: Record<string, string>): Record<string, string> {
 const template=words[DEMO_JOB_DESCRIPTION_TEMPLATE];
 return {...demoRoundTwoTranslations(words), ...(template?Object.fromEntries(Array.from({length:66},(_,index)=>[oldDescription(index+1),template.replace('{number}',String(index+1))])):{})};
}
export const DEMO_JOB_COMMENTS = {
  client: 'We have received your request and confirmed access with the site manager.',
  internal: 'Check stock and technician availability before the next visit.',
} as const;
