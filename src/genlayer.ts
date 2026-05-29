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
  return String(status ?? '').toUpperCase()
}

export const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS as string

const CHAIN_ID = Number(import.meta.env.VITE_CHAIN_ID ?? 61999)
const CHAIN_ID_HEX = '0x' + CHAIN_ID.toString(16).toUpperCase()
const STUDIONET_RPC = import.meta.env.VITE_STUDIONET_RPC as string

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
  // readContract requires an account on the Studionet RPC — use connected wallet or fallback
  const account = callerAddress ?? (await getConnectedAccount()) ?? undefined
  const client = getClient(account)
  try {
    const raw: any = await client.readContract({
      address: CONTRACT_ADDRESS,
      functionName: 'get_profile',
      args: [profileKey],
    })
    if (raw == null || raw === 'null' || raw === '') return null
    if (typeof raw === 'object') return raw
    return JSON.parse(raw as string)
  } catch {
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
          throw new Error(`Transaction ${status.toLowerCase()}`)
        }
        break
      }
    }
  }
  if (!tx || !terminal.has(status)) throw new Error('Transaction timed out')

  // Check if GenVM execution errored (consensus accepted but contract threw)
  const receipts =
    tx?.consensus_data?.leader_receipt ??
    tx?.tx_data_decoded?.consensus_data?.leader_receipt ??
    []
  const leaderReceipt = Array.isArray(receipts) ? receipts[0] : receipts
  const execResult = (leaderReceipt?.execution_result ?? leaderReceipt?.executionResult ?? '').toUpperCase()
  if (execResult === 'ERROR' || execResult === 'FINISHED_WITH_ERROR') {
    const errMsg = leaderReceipt?.error ?? leaderReceipt?.result ?? 'Contract execution failed'
    const detail = typeof errMsg === 'string' ? errMsg.split('\n').pop()?.trim() : JSON.stringify(errMsg)
    throw new Error(`Contract error: ${detail || 'unknown'}`)
  }

  // Read profile — poll a few times since state may lag behind tx finalization
  for (let i = 0; i < 6; i++) {
    const profile = await getProfile(profileKey, walletAddress)
    if (profile) return { ...profile as any, txHash }
    await new Promise(r => setTimeout(r, 3000))
  }

  throw new Error('Transaction finalized but profile could not be read. Check the explorer.')
}
