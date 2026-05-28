/**
 * Deploy oracle_agent.py to GenLayer Studionet.
 *
 * Usage:
 *   PRIVATE_KEY=0x<your_private_key> node deploy.mjs
 *
 * After it prints the new contract address, update CONTRACT_ADDRESS
 * in src/genlayer.ts and redeploy the frontend.
 */

import { createClient } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'
import { readFileSync } from 'fs'
import { privateKeyToAccount } from 'viem/accounts'

const privateKey = process.env.PRIVATE_KEY
if (!privateKey) {
  console.error('Error: set PRIVATE_KEY env var')
  console.error('  PRIVATE_KEY=0x... node deploy.mjs')
  process.exit(1)
}

const account = privateKeyToAccount(privateKey)
console.log('Deploying from:', account.address)

const client = createClient({
  chain: studionet,
  endpoint: 'https://studio.genlayer.com/api',
  account,
})

const code = readFileSync('./oracle_agent.py', 'utf8')

console.log('Submitting deploy transaction...')
const txHash = await client.deployContract({ code, args: [] })
console.log('Deploy tx hash:', txHash)

const STATUS_NAMES = [
  'UNINITIALIZED', 'PENDING', 'PROPOSING', 'COMMITTING', 'REVEALING',
  'ACCEPTED', 'UNDETERMINED', 'FINALIZED', 'CANCELED',
  'APPEAL_REVEALING', 'APPEAL_COMMITTING', 'READY_TO_FINALIZE',
  'VALIDATORS_TIMEOUT', 'LEADER_TIMEOUT',
]

function statusName(s) {
  if (typeof s === 'number') return STATUS_NAMES[s] ?? String(s)
  return String(s ?? '').toUpperCase()
}

const terminal = new Set(['ACCEPTED', 'FINALIZED', 'CANCELED', 'UNDETERMINED'])

console.log('Waiting for validators...')
let tx = null
let status = ''
for (let i = 0; i < 120; i++) {
  await new Promise(r => setTimeout(r, 3000))
  try {
    tx = await client.getTransaction({ hash: txHash })
  } catch {
    continue
  }
  status = statusName(tx?.status)
  process.stdout.write(`\r  Status: ${status}          `)
  if (terminal.has(status)) break
}
console.log()

if (!tx || !terminal.has(status)) {
  console.error('Timed out waiting for transaction.')
  process.exit(1)
}

if (status === 'CANCELED' || status === 'UNDETERMINED') {
  console.error(`Transaction ${status.toLowerCase()} — deploy failed.`)
  console.error('Full tx:', JSON.stringify(tx, null, 2))
  process.exit(1)
}

const contractAddress = tx?.txDataDecoded?.contractAddress ?? tx?.tx_data_decoded?.contract_address
if (!contractAddress) {
  console.error('Could not extract contract address from tx. Full tx:')
  console.error(JSON.stringify(tx, null, 2))
  process.exit(1)
}

console.log('\n✓ Contract deployed successfully!')
console.log('  Contract address:', contractAddress)
console.log('\nNext steps:')
console.log('  1. Open src/genlayer.ts')
console.log(`  2. Update CONTRACT_ADDRESS to: '${contractAddress}'`)
console.log('  3. Run: npm run build && vercel --prod')
