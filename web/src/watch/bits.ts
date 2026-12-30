// Work that can be put down and picked up again, so that something long never holds up a frame. It is written as a generator that says `yield` wherever
// it may be interrupted; what it works out does not depend on how often it was.
export type Steps<T> = Generator<void, T, void>;
/** All of it now. */
export function whole<T>(work: Steps<T>): T { for (;;) { const r = work.next(); if (r.done) return r.value; } }
/** As much of it as fits in `ms` milliseconds: the result when it is finished, and null until then. */
export function some<T>(work: Steps<T>, ms: number, now: () => number = () => performance.now()): { value: T } | null { const end = now() + ms; do { const r = work.next(); if (r.done) return { value: r.value }; } while (now() < end); return null; }
