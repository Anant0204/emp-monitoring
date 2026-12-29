// Finds real mistakes first: a name that is not defined, a hook used the wrong way.
// Style rules are left out on purpose; unused variables are only warnings.
module.exports = {
  root: true,
  env: { browser: true, es2022: true, node: true },
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
  settings: { react: { version: 'detect' } },
  plugins: ['react', 'react-hooks'],
  extends: ['eslint:recommended'],
  // src/pages/temp.jsx is a broken scratch file that nothing imports
  ignorePatterns: ['dist', 'node_modules', 'public', 'DOC', 'src/pages/temp.jsx'],
  rules: {
    'no-undef': 'error',
    'react/jsx-no-undef': 'error',
    'react/jsx-uses-vars': 'error',
    'react/jsx-uses-react': 'off',
    'react-hooks/rules-of-hooks': 'error',
    'no-unused-vars': ['warn', { args: 'none', ignoreRestSiblings: true, varsIgnorePattern: '^_' }],
    'no-useless-catch': 'warn',
    'no-empty': ['warn', { allowEmptyCatch: true }],
    'no-useless-escape': 'off',
    'no-prototype-builtins': 'off',
    'no-case-declarations': 'off',
    'no-cond-assign': 'off',
    'no-control-regex': 'off',
  },
};
