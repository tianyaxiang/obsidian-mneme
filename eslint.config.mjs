import { defineConfig } from 'eslint/config';
import obsidianmd from 'eslint-plugin-obsidianmd';

// The rules of Obsidian's community plugin review.
export default defineConfig([
  { ignores: ['main.js', 'dist/', 'node_modules/', 'tests/', 'tools/', '*.mjs'] },
  ...obsidianmd.configs.recommended,
  {
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
]);
