// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'android/*', 'ios/*', '.expo/*'],
  },
  {
    // ТЗ: «TypeScript без any» — линтер запрещает явный any.
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
]);
