import {
  developmentEnvironments,
  productionEnvironments,
} from './environments';
import { resolveRedirectTarget } from './resolveRedirectTarget';

const prod = productionEnvironments;
const dev = developmentEnvironments;

describe('resolveRedirectTarget', () => {
  it.each([
    'https://habits.parda.me/stats?x=1#top',
    'https://parda.me/',
    'https://budget.parda.me/',
  ])('allows %s in production, unchanged', (url) => {
    expect(resolveRedirectTarget(url, prod)).toBe(url);
  });

  it.each([
    null,
    '',
    'not a url',
    '/stats',
    '//evil.com',
    'javascript:alert(1)',
    'data:text/html,<script>1</script>',
    'https://evil-parda.me/',
    'https://parda.me.evil.com/',
    'https://evil.com/?x=.parda.me',
    'https://parda.me@evil.com',
    'https://user:pw@habits.parda.me/',
    'http://habits.parda.me/',
    'http://localhost:4208/',
  ])('rejects %s in production', (raw) => {
    expect(resolveRedirectTarget(raw, prod)).toBe(prod.cockpitUrl);
  });

  it('allows localhost on any port in development', () => {
    expect(resolveRedirectTarget('http://localhost:4208/stats', dev)).toBe(
      'http://localhost:4208/stats',
    );
  });

  it.each([
    'https://habits.parda.me/',
    'https://localhost:4208/',
    'http://localhost.evil.com/',
    'http://evil.com/?x=localhost',
    null,
  ])('rejects %s in development', (raw) => {
    expect(resolveRedirectTarget(raw, dev)).toBe(dev.cockpitUrl);
  });
});
