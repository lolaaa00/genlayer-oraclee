# GenLayer Oracle - AI Agent Classification System

> An on-chain community identity tool powered by GenLayer Intelligent Contracts. AI validators reach consensus to classify GenLayer community members and mint them a unique oracle profile - stored permanently on-chain.

## 🔗 Live App

**https://genlayer-oracle-omega.vercel.app/**

---

## What It Does

Users connect their wallet, enter their X (Twitter) handle, display name, and Discord roles. The app calls a GenLayer Intelligent Contract which spins up 5 AI validators that independently generate and reach consensus on a unique oracle identity - a role, a power, a quirk, and a lore entry. The result is stored on-chain and tied to the user's wallet address forever.

---

## How GenLayer Powers the Core Mechanic

1. User connects wallet and enters their X handle, display name, and Discord roles
2. Frontend calls `classify_agent()` on the deployed Intelligent Contract
3. 5 AI validators independently run the classification prompt via `gl.nondet.exec_prompt()`
4. Validators reach consensus using `gl.eq_principle.prompt_comparative()`
5. The oracle profile (role, power, quirk, lore) is stored on-chain in a `TreeMap`
6. The profile is permanently readable via `get_profile()` - no re-classification needed
7. The real transaction hash is displayed on the card
8. User shares their oracle card on X

---

## GenLayer Integration

| | |
|---|---|
| **Contract file** | [`oracle_agent.py`](./oracle_agent.py) |
| **Contract version** | v0.2.18 |
| **Contract address** | [`0x517a0baFa22496d421CF20AB7aA06c6D3e5D5834`](https://explorer-studio.genlayer.com/address/0x517a0baFa22496d421CF20AB7aA06c6D3e5D5834) |
| **Network** | GenLayer Studionet |
| **Explorer** | https://explorer-studio.genlayer.com |
| **SDK** | genlayer-js v1.1.8 |
| **py-genlayer** | `1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6` |

---

## Error Handling and Robustness

The contract (v0.2.18) includes defensive parsing to prevent validator crashes:

- **Safe JSON parsing** - All AI model output is parsed through `_safe_parse_profile()`, which wraps `json.loads()` in try/except. If the model returns conversational text instead of JSON, the contract falls back to a deterministic placeholder profile instead of raising `JSONDecodeError` and crashing the validator node.
- **JSON extraction from noisy output** - `_extract_json_object()` strips code fences and extracts the first `{...}` block using regex, so even if the AI wraps JSON in markdown or conversational text, parsing still succeeds.
- **Consensus output safety** - The output from `gl.eq_principle.prompt_comparative()` is also parsed through the same safe parser, so malformed consensus output cannot crash the contract.
- **Correct u64 typing** - `total_classifications` is initialized with `u64(0)` and incremented with `u64(1)`, matching the declared `u64` storage type.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React + TypeScript + Vite |
| Intelligent Contract | Python (GenLayer) |
| Blockchain SDK | genlayer-js |
| Consensus mechanism | `gl.eq_principle.prompt_comparative()` |
| On-chain storage | `TreeMap[str, str]` |
| Hosting | Vercel |

---

## Run Locally

```bash
git clone https://github.com/lolaaa00/genlayer-oraclee.git
cd genlayer-oraclee
cp .env.example .env
npm install
npm run dev
```

---

## Environment Variables

| Variable | Value |
|---|---|
| `VITE_CONTRACT_ADDRESS` | `0x517a0baFa22496d421CF20AB7aA06c6D3e5D5834` |
| `VITE_STUDIONET_RPC` | `https://studio.genlayer.com/api` |
| `VITE_CHAIN_ID` | `61999` |

---

## Contract Deployment

The Intelligent Contract is deployed on GenLayer Studionet via GenLayer Studio.

To redeploy:

```bash
PRIVATE_KEY=0x<your_private_key> node deploy.mjs
```

Contract source: [`oracle_agent.py`](./oracle_agent.py)
