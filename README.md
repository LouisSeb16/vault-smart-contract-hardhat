# ERC-20 Vault Mechanics

This project implements a multi-strategy ERC-4626 Vault system. The vault accepts a specific underlying asset (USDC) and routes user deposits across various yield-generating strategies based on predefined allocations. It features an integrated withdrawal queue for strategies with lockup periods and offers pause capabilities for security.

## Core Architecture

### Vault.sol

The core of the project is the `Vault` contract, which extends the standard `ERC4626` standard along with OpenZeppelin's `AccessControl` and `Pausable`.

**Key Features:**
- **Multi-Strategy Routing:** Assets deposited into the vault are dynamically routed to an array of active strategies according to basis point allocations (e.g., 50%, 30%, 20%).
- **Rebalancing:** Managers can rebalance the vault by submitting new basis point allocations that sum to 100% (10000 BP).
- **Asynchronous Withdrawals:** The vault handles withdrawals smoothly. For strategies without lockups, funds are returned instantly. For strategies with lockups (or delays), the vault queues the withdrawal and provides a `claimWithdrawal` mechanism for the user to retrieve funds once released by the strategy.
- **Access Control:** Employs Role-Based Access Control (RBAC) featuring `MANAGER_ROLE` (for adding strategies, rebalancing, reporting yield) and `PAUSER_ROLE` (for pausing/unpausing the vault).
- **Security:** Functions involving deposits and withdrawals are protected by the `whenNotPaused` modifier to safeguard assets during emergencies.

### Strategies

The vault utilizes external strategies that adhere to the `IStrategy` interface. The project includes mocks for testing the strategy architecture:
- **MockStrategyA:** Simulates a basic yield-generating strategy.
- **MockStrategyB:** Simulates an alternative strategy to test diversification logic.
- **MockHLPStrategy:** Simulates a more complex strategy interacting with external components like `MockCoreWriter`.

In deployment, these strategies are configured with an allocation split (e.g., 50% Strategy A, 30% Strategy B, 20% HLP Strategy).

## Development & Deployment

The project is built using **Hardhat** with the **Viem** plugin.

### Network Configurations
- **Localhost:** For local development and testing (`npx hardhat node`).
- **Sepolia:** For testnet deployment, configured via `.env` with a RPC URL and private key.

### Scripts
- `deploy.ts`: Deploys the Mock USDC token, the mock strategies, the Mock Core Writer, and the Vault itself. It automatically configures the vault by adding strategies with specific allocations.
- `interact.ts`: A script to simulate user interaction against deployed contracts. It mints mock USDC, approves the vault, performs deposits, simulates strategy yield, and demonstrates fractional redemption of shares.

## How to Run

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Compile contracts:**
   ```bash
   npx hardhat compile
   ```

3. **Run local node:**
   ```bash
   npx hardhat node
   ```

4. **Deploy configuration (Sepolia or localhost):**
   ```bash
   npx hardhat run scripts/deploy.ts --network localhost
   ```

5. **Simulate User Interaction:**
   ```bash
   npx hardhat run scripts/interact.ts --network localhost
   ```
