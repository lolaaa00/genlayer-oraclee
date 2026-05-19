// @ts-nocheck
import { createClient } from 'genlayer-js'
import { studionet } from 'genlayer-js/chains'

const STATUS_NAMES = [
  'UNINITIALIZED', 'PENDING', 'PROPOSING', 'COMMITTING', 'REVEALING',
  'ACCEPTED', 'UNDETERMINED', 'FINALIZED', 'CANCELED',
  'APPEAL_REVEALING', 'APPEAL_COMMITTING', 'READY_TO_FINALIZE',
  'VALIDATORS_TIMEOUT', 'LEADER_TIMEOUT',
]

function statusName(status: any): string {
  if (typeof status === 'number') return STATUS_NAMES[status] ?? String(status)
  return String(status ?? '')
}

export const CONTRACT_ADDRESS = '0x956e312Ba38A3DF05a5140C250dDD6351C60A537'

const CHAIN_ID = 61999
const CHAIN_ID_HEX = '0xF21F'
const STUDIONET_RPC = 'https://studio.genlayer.com/api'

// ── Chain switching ─────────────────────────────────────────────────────────

async function ensureStudionet(): Promise<void> {
  const chainId: string = await window.ethereum.request({ method: 'eth_chainId' })
  if (parseInt(chainId, 16) === CHAIN_ID) return

  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: CHAIN_ID_HEX }],
    })
  } catch (err: any) {
    if (err.code === 4902) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: CHAIN_ID_HEX,
          chainName: 'GenLayer Studionet',
          rpcUrls: [STUDIONET_RPC],
          nativeCurrency: { name: 'GEN', symbol: 'GEN', decimals: 18 },
          blockExplorerUrls: ['https://explorer-studio.genlayer.com'],
        }],
      })
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: CHAIN_ID_HEX }],
      })
    } else {
      throw err
    }
  }
}

// ── Client ──────────────────────────────────────────────────────────────────

function getClient(account?: string) {
  return createClient({
    chain: studionet,
    endpoint: STUDIONET_RPC,
    provider: window.ethereum,
    ...(account ? { account: account as `0x${string}` } : {}),
  })
}

// ── Wallet helpers ──────────────────────────────────────────────────────────

export async function connectWallet(): Promise<string> {
  if (!window.ethereum) throw new Error('No injected wallet found. Please install MetaMask.')
  const accounts: string[] = await window.ethereum.request({ method: 'eth_requestAccounts' })
  await ensureStudionet()
  return accounts[0].toLowerCase()
}

export async function getConnectedAccount(): Promise<string | null> {
  if (!window.ethereum) return null
  const accounts: string[] = await window.ethereum.request({ method: 'eth_accounts' })
  return accounts[0]?.toLowerCase() ?? null
}

// ── Contract reads ──────────────────────────────────────────────────────────

export async function getProfile(profileKey: string, callerAddress?: string): Promise<object | null> {
  try {
    const client = getClient(callerAddress)
    const raw: any = await client.readContract({
      address: CONTRACT_ADDRESS,
      functionName: 'get_profile',
      args: [profileKey],
    })
    if (raw == null || raw === 'null' || raw === '') return null
    if (typeof raw === 'object') return raw
    return JSON.parse(raw as string)
  } catch (err) {
    console.warn('get_profile read failed:', err)
    return null
  }
}

// ── Main classify function ──────────────────────────────────────────────────

export async function classifyAgent(
  walletAddress: string,
  handle: string,
  displayName: string,
  roles: string,
  onStatus?: (status: string) => void,
): Promise<object & { txHash: string | null }> {
  await ensureStudionet()
  const profileKey = walletAddress.toLowerCase()

  // Check on-chain cache first
  const existing = await getProfile(profileKey, walletAddress)
  if (existing) return { ...existing as any, txHash: null }

  const client = getClient(walletAddress)

  onStatus?.('SUBMITTING')
  const txHash: string = await client.writeContract({
    address: CONTRACT_ADDRESS,
    functionName: 'classify_agent',
    args: [profileKey, handle, displayName, roles],
    value: 0n,
  })

  // Poll for terminal status
  const terminal = new Set(['ACCEPTED', 'FINALIZED', 'CANCELED', 'UNDETERMINED'])
  let tx: any = null
  let status = ''
  for (let i = 0; i < 120; i++) {
    await new Promise(r => setTimeout(r, 2000))
    try {
      tx = await client.getTransaction({ hash: txHash as `0x${string}` })
    } catch {
      continue
    }
    status = statusName(tx?.status)
    if (status) {
      onStatus?.(status)
      if (terminal.has(status)) {
        if (status === 'CANCELED' || status === 'UNDETERMINED') {
          throw new Error(`Transaction ${status}`)
        }
        break
      }
    }
  }
  if (!tx || !terminal.has(status)) throw new Error('Transaction timed out')

  // Check if the GenVM execution itself errored (consensus succeeded but contract threw)
  const receipts =
    tx?.consensus_data?.leader_receipt ??
    tx?.tx_data_decoded?.consensus_data?.leader_receipt ??
    []
  const leaderReceipt = Array.isArray(receipts) ? receipts[0] : receipts
  const execResult = leaderReceipt?.execution_result ?? leaderReceipt?.executionResult
  if (execResult === 'FINISHED_WITH_ERROR') {
    const errMsg = leaderReceipt?.error ?? leaderReceipt?.result ?? 'Contract execution failed'
    const short = typeof errMsg === 'string' ? errMsg.split('\n').pop() : JSON.stringify(errMsg)
    throw new Error(`Contract reverted: ${short}`)
  }

  // Read profile from contract state
  const profile = await getProfile(profileKey, walletAddress)
  if (profile) return { ...profile as any, txHash }

  // Fallback: extract result from transaction receipt
  const result = leaderReceipt?.result ?? tx?.consensus_data?.final ?? null
  if (result) {
    try {
      const parsed = typeof result === 'string' ? JSON.parse(result) : result
      if (parsed && parsed.role) return { ...parsed, txHash }
    } catch {}
  }

  throw new Error('Classification succeeded on-chain but could not read the result. Check the explorer.')
}
