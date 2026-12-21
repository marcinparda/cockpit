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
  },
};
