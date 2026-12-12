import { feedResponse } from '../content.server';

export function loader() {
  return feedResponse('newsletters');
}
