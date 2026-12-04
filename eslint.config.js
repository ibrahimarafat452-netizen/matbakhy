import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['dist', 'dist-ssr', 'dist-ui-*', 'test-results', 'node_modules', '.wrangler'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  { files: ['**/*.mjs', '**/*.js'], languageOptions: { globals: globals.node } },
  // Audit harnesses (tests/audit) stub providers, KV and requests with deliberate `any` casts; the production code
  // they exercise is still linted strictly.
  { files: ['tests/audit/**/*.ts'], rules: { '@typescript-eslint/no-explicit-any': 'off', 'no-unexpected-multiline': 'off' } },
);
