import { describe, expect, it } from 'vitest';
import {
  EVENT_FACES,
  NUM_FACES,
  restOrientation,
  sideOfValue,
  sidesOfEvent,
  topSide,
} from './orientation';

describe('the face a die stops on', () => {
  it.each([1, 2, 3, 4, 5, 6])(
    'puts the side with %i on top for every turn on the table',
    (value) => {
      for (const yaw of [0, 0.4, -0.42, 2]) {
        const q = restOrientation(sideOfValue(value), yaw);
        expect(NUM_FACES[topSide(q)]).toBe(value);
      }
    },
  );

  it('puts a side of the event die that carries the drawn face on top', () => {
    for (const face of ['ship', 'yellow', 'blue', 'green'] as const)
      for (const side of sidesOfEvent(face))
        expect(EVENT_FACES[topSide(restOrientation(side, 0.3))]).toBe(face);
  });
});
