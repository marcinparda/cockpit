import {
  RULE_NAME as classNameBansName,
  rule as classNameBans,
} from './rules/class-name-bans';
import {
  RULE_NAME as lazyHeavyLibrariesName,
  rule as lazyHeavyLibraries,
} from './rules/lazy-heavy-libraries';
import {
  RULE_NAME as lazyRoutePagesName,
  rule as lazyRoutePages,
} from './rules/lazy-route-pages';
import {
  RULE_NAME as propsTypeNameName,
  rule as propsTypeName,
} from './rules/props-type-name';
import {
  RULE_NAME as noInlineApiPathsName,
  rule as noInlineApiPaths,
} from './rules/no-inline-api-paths';
import {
  RULE_NAME as noRawFetchName,
  rule as noRawFetch,
} from './rules/no-raw-fetch';
import {
  RULE_NAME as queryKeysFromRegistryName,
  rule as queryKeysFromRegistry,
} from './rules/query-keys-from-registry';

/**
 * Workspace ESLint rules. `@nx/eslint-plugin` loads this file and exposes each
 * rule as `@nx/workspace-<name>`; they are switched on in the root
 * `eslint.config.mjs`. Add a rule with `npx nx g @nx/eslint:workspace-rule`.
 */
module.exports = {
  rules: {
    [noRawFetchName]: noRawFetch,
    [noInlineApiPathsName]: noInlineApiPaths,
    [queryKeysFromRegistryName]: queryKeysFromRegistry,
    [lazyRoutePagesName]: lazyRoutePages,
    [lazyHeavyLibrariesName]: lazyHeavyLibraries,
    [propsTypeNameName]: propsTypeName,
    [classNameBansName]: classNameBans,
  },
};
