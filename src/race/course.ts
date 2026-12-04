export interface CourseSign {
  s: number;
  label: string;
}

export interface Course {
  length: number;
  loop: boolean;
  stadiumExit: number;
  stadiumEntry: number;
  heightAt(s: number): number;
  gradeAt(s: number): number;
  signs: CourseSign[];
}

type Segment = [length: number, grade: number];

const LAP_SEGMENTS: Segment[] = [
  [200, 0],
  [300, 0.06],
  [150, 0.01],
  [250, -0.07],
  [200, 0.085],
  [150, 0],
  [250, -0.06],
  [250, 0.05],
  [150, -0.02],
  [250, -0.07],
  [350, 0.012],
];

export const LAP_LENGTH = 2500;
export const PENALTY_LOOP_LENGTH = 150;
export const STADIUM_EXIT = 200;
export const STADIUM_ENTRY = 2250;

function buildCourse(segments: Segment[], loop: boolean, signs: CourseSign[], stadium: [number, number] = [0, 0]): Course {
  const length = segments.reduce((sum, [len]) => sum + len, 0);
  const raw = new Float32Array(length + 1);
  let s = 0;
  for (const [len, grade] of segments) {
    for (let i = 0; i < len; i++) raw[s + i] = grade;
    s += len;
  }
  raw[length] = loop ? raw[0] : raw[length - 1];

  const window = 35;
  const grades = new Float32Array(length + 1);
  for (let i = 0; i <= length; i++) {
    let sum = 0;
    let count = 0;
    for (let k = -window; k <= window; k++) {
      let j = i + k;
      if (loop) j = ((j % length) + length) % length;
      else j = Math.min(length, Math.max(0, j));
      sum += raw[j];
      count++;
    }
    grades[i] = sum / count;
  }

  const heights = new Float32Array(length + 1);
  for (let i = 1; i <= length; i++) heights[i] = heights[i - 1] + (grades[i - 1] + grades[i]) / 2;
  if (loop) {
    const residual = heights[length];
    for (let i = 0; i <= length; i++) heights[i] -= (residual * i) / length;
    for (let i = 0; i < length; i++) grades[i] = heights[i + 1] - heights[i];
    grades[length] = grades[0];
  }

  const wrap = (x: number) => (loop ? ((x % length) + length) % length : Math.min(length, Math.max(0, x)));
  const sample = (arr: Float32Array, x: number) => {
    const p = wrap(x);
    const i = Math.min(length - 1, Math.floor(p));
    const f = p - i;
    return arr[i] * (1 - f) + arr[i + 1] * f;
  };

  return {
    length,
    loop,
    stadiumExit: stadium[0],
    stadiumEntry: stadium[1],
    heightAt: (x) => {
      if (loop) {
        const laps = Math.floor(x / length);
        return sample(heights, x - laps * length);
      }
      return sample(heights, x);
    },
    gradeAt: (x) => sample(grades, x),
    signs,
  };
}

export const LAP_COURSE = buildCourse(LAP_SEGMENTS, true, [
  { s: 210, label: 'Stadium exit' },
  { s: 500, label: '0.5 km' },
  { s: 900, label: 'Tomtebacken' },
  { s: 1000, label: '1.0 km' },
  { s: 1500, label: '1.5 km' },
  { s: 1550, label: 'Pepparkaksbacken' },
  { s: 2000, label: '2.0 km' },
  { s: STADIUM_ENTRY, label: 'Stadium' },
], [STADIUM_EXIT, STADIUM_ENTRY]);

export const SPRINT_COURSE = buildCourse(
  [
    [150, 0],
    [180, 0.07],
    [100, 0.02],
    [200, -0.065],
    [150, 0.05],
    [120, 0],
    [200, -0.05],
    [100, 0.03],
    [200, 0],
  ],
  true,
  [
    { s: 160, label: 'Stadium exit' },
    { s: 230, label: 'Julbacken' },
    { s: 700, label: '0.7 km' },
    { s: 1000, label: '1.0 km' },
    { s: 1200, label: 'Final straight' },
  ],
  [150, 1200],
);

export const PENALTY_COURSE = buildCourse(
  [
    [40, 0],
    [35, 0.015],
    [35, -0.015],
    [40, 0],
  ],
  true,
  [{ s: 5, label: 'Penalty loop' }],
);
