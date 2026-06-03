# GenLayer Oracle — AI Agent Classification System

A community identity tool where GenLayer's Intelligent Contract uses AI consensus to classify GenLayer community members and assign them unique, meme-worthy oracle profiles stored on-chain.

## Live App

🔗 https://genlayer-oracle-omega.vercel.app/

---

## What it does

The Oracle takes your X handle, display name, and Discord roles and runs them through a GenLayer Intelligent Contract. 5 AI validators reach consensus and assign you a unique oracle identity — a role, a power, a quirk, and a lore entry — all stored permanently on-chain.

---

## How GenLayer powers the core mechanic

1. User connects their wallet and enters their X handle, display name and Discord roles
2. The frontend calls `classify_agent()` on the deployed Intelligent Contract
3. 5 AI validators reach consensus using `gl.eq_principle.prompt_comparative()`
4. The Oracle assigns a unique role, power, quirk and lore entry
5. The result is stored on-chain and can be read back at any time
6. The real transaction hash is shown on the card
7. User shares their oracle card on X

---

## GenLayer Integration

| | |
|---|---|
| **Contract file** | `oracle_agent.py` (v0.2.17) |
| **Contract address** | `0xC2c303737f3bf1CB7696079f17E4420170234B58` |
| **Network** | GenLayer Studionet |
| **SDK** | genlayer-js v1.1.8 |
| **py-genlayer** | `1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6` |

---

## Tech Stack

- **Frontend:** React + TypeScript + Vite
- **Intelligent Contract:** Python (GenLayer)
- **Blockchain SDK:** genlayer-js
- **Hosting:** Vercel

---

## Run locally

```bash
cp .env.example .env
npm install
npm run dev
```

---

## Environment Variables

| Variable | Description |
|---|---|
| `VITE_CONTRACT_ADDRESS` | Deployed Intelligent Contract address |
| `VITE_STUDIONET_RPC` | GenLayer Studionet RPC endpoint |
| `VITE_CHAIN_ID` | Chain ID (61999 for Studionet) |

---

## Contract deployment

The Intelligent Contract is deployed on GenLayer Studio (Studionet).
To redeploy:

```bash
PRIVATE_KEY=0x<your_private_key> node deploy.mjs
```

Source: `oracle_agent.py`
