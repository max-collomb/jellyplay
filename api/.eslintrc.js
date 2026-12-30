module.exports = {
  env: {
    node: true,
    commonjs: true,
    es2021: true,
  },
  extends: [
    'airbnb-base',
  ],
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
  },
  plugins: [
    '@typescript-eslint',
  ],
  settings: {
    'import/resolver': { typescript: {} },
  },
  rules: {
    'import/extensions': ['error', 'ignorePackages', { ts: 'never', js: 'never' }],
    'no-unused-vars': 'off',
    '@typescript-eslint/no-unused-vars': 'error',
    'no-shadow': 'off',
    '@typescript-eslint/no-shadow': 'error',
    // Native ES2020 iteration, sequential file and network operations.
    'no-restricted-syntax': ['error', 'ForInStatement', 'LabeledStatement', 'WithStatement'],
    'no-await-in-loop': 'off',
    'no-continue': 'off',
    // LokiJS documents are updated in place.
    'no-param-reassign': ['error', {
      props: true,
      ignorePropertyModificationsFor: ['media', 'movie', 'tvshow', 'episode'],
    }],
    'max-len': ['error', { code: 120, ignoreComments: true, ignoreStrings: true, ignoreTemplateLiterals: true }],
    'import/prefer-default-export': 'off',
    'no-console': 'off',
  },
};
