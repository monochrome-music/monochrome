import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import i18next from 'eslint-plugin-i18next';
import tseslint from 'typescript-eslint';

export default tseslint.config(
    { ignores: ['dist', 'public'] },
    {
        extends: [js.configs.recommended, ...tseslint.configs.recommended],
        files: ['src/**/*.{ts,tsx}'],
        languageOptions: { ecmaVersion: 2022, globals: globals.browser },
        plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
        rules: {
            ...reactHooks.configs.recommended.rules,
            'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
            '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
            '@typescript-eslint/no-explicit-any': 'error',
        },
    },
    {
        files: ['src/**/*.tsx'],
        ignores: ['src/**/*.test.tsx', 'src/app/kitchen/**'],
        plugins: { i18next },
        rules: {
            'i18next/no-literal-string': [
                'error',
                {
                    mode: 'jsx-only',
                    'jsx-attributes': { include: ['^(label|title|placeholder|alt|aria-label|aria-description|description|tooltip|heading|subtitle|emptyText|confirmLabel|cancelLabel)$'] },
                    words: { exclude: ['^[\\s\\d\\p{P}\\p{S}]*$', '^(Monochrome|Last\\.fm|ListenBrainz|Libre\\.fm|Sonosphere|Maloja|Discord|GitHub|AutoEQ|FLAC|AAC|MP3|EQ|Hz|kHz|dB|kbps|ALAC|Opus|Ogg|ID3|URL|API|ms|x)$'] },
                },
            ],
        },
    }
);
