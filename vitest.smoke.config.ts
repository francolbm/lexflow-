import { defineConfig } from 'vitest/config'
import path from 'node:path'
import fs from 'node:fs'
import { parseEnvFile } from './scripts/stripe-smoke/config'

// Config só do smoke test do Stripe (npm run test:smoke). Lê as variáveis de
// .env.smoke.local (ou do arquivo em SMOKE_ENV_FILE); o que já estiver no ambiente vence.
const envFile = path.resolve(__dirname, process.env.SMOKE_ENV_FILE || '.env.smoke.local')
const fileEnv = fs.existsSync(envFile) ? parseEnvFile(fs.readFileSync(envFile, 'utf8')) : {}
const env = Object.fromEntries(
  Object.entries(fileEnv).filter(([key]) => process.env[key] === undefined),
)

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname) } },
  // Os arquivos do smoke moram em scripts/stripe-smoke/ e têm tsconfig próprio ali
  // (ES2022, isolado do tsconfig do app). O esbuild que o Vitest usa auto-detecta
  // o tsconfig mais próximo de cada arquivo .ts, então o novo tsconfig vale aqui
  // sem precisar apontá-lo explicitamente. Mantemos scripts/stripe-smoke fora do
  // tsconfig do app para o `next build` não validar essa pasta.
  test: {
    include: ['scripts/stripe-smoke/**/*.e2e.ts'],
    env,
    // Um fluxo só, em ordem, sem rodar em paralelo nem repetir
    fileParallelism: false,
    retry: 0,
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
})
