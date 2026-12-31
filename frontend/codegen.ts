import type { CodegenConfig } from '@graphql-codegen/cli'

const config: CodegenConfig = {
  schema: '../backend/schema.graphql',
  documents: ['src/**/*.{ts,tsx,graphql}', '!src/graphql/generated.ts', 'src/features/authoring/operations.ts'],
  generates: {
    'src/graphql/schema-types.ts': { plugins: ['typescript'] },
    'src/graphql/generated.ts': {
      plugins: ['typescript-operations'],
      config: { importSchemaTypesFrom: './src/graphql/schema-types' },
    },
  },
  ignoreNoDocuments: true,
}
export default config
