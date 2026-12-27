declare const _default: (import("eslint").Linter.Config<import("node_modules/@eslint/core/dist/cjs/types.cjs").RulesConfig> | {
    files: string[];
    languageOptions: {
        parser: typeof tsParser;
        parserOptions: {
            project: string;
            sourceType: string;
        };
    };
    plugins: {
        '@typescript-eslint': {
            configs: Record<string, import("@typescript-eslint/utils/ts-eslint").ClassicConfig.Config>;
            meta: import("@typescript-eslint/utils/ts-eslint").FlatConfig.PluginMeta;
            rules: typeof import("@typescript-eslint/eslint-plugin/use-at-your-own-risk/rules");
        };
    };
    rules: {
        '@typescript-eslint/interface-name-prefix': string;
        '@typescript-eslint/explicit-function-return-type': string;
        '@typescript-eslint/explicit-module-boundary-types': string;
        '@typescript-eslint/no-explicit-any': string;
    };
})[];
export default _default;
import tsParser from '@typescript-eslint/parser';
