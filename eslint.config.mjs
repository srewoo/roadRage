import js from '@eslint/js';
import globals from 'globals';

// Correctness rules only. The source is hand-formatted and intentionally dense,
// so nothing here reformats it; the lint exists to stop undefined names, dead
// variables and silently swallowed errors from reaching a build.
const correctness = {
  ...js.configs.recommended.rules,
  'no-empty': ['error', {allowEmptyCatch: false}],
  'no-unused-vars': ['error', {args: 'none', caughtErrors: 'none'}],
  // Catches a name read before its own declaration in the same scope.
  'no-use-before-define': ['error', {functions: false, classes: true, variables: false}],
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error'
};

export default [
  {ignores: ['dist/', 'dist-extension/', 'node_modules/', 'native/', '.playwright-mcp/']},
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: {...globals.browser}
    },
    rules: correctness
  },
  {
    files: ['extension/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: {...globals.serviceworker, chrome: 'readonly'}
    },
    rules: correctness
  },
  {
    files: ['tests/**/*.cjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'commonjs',
      globals: {...globals.node}
    },
    rules: correctness
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {...globals.node}
    },
    rules: correctness
  }
];
