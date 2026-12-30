import type { CodegenConfig } from '@graphql-codegen/cli'

const config: CodegenConfig = {
  schema: '../backend/schema.graphql',
  documents: ['src/**/*.{ts,tsx,graphql}', '!src/graphql/generated.ts'],
  generates: { 'src/graphql/generated.ts': { plugins: ['typescript', 'typescript-operations'] } },
  ignoreNoDocuments: true,
}
export default config
