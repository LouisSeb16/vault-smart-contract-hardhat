import { network } from "hardhat";

const ADDRESSES = {
    mockUSDC: "0xfabf7b654a542a23269efbdd65522130bc65c908",
    vault: "0x59df47663a82d4a2fd39ad4e801078ce9ff3b4fe",
    strategyA: "0x9f559903bb4ac11932868a2eea516b5087cfe19b",
    strategyB: "0xc304abfabe9913eaed54038a03d83c3e50722e8f",
} as const;

async function main() {
    const { viem } = await network.connect();
    const [deployer] = await viem.getWalletClients();
    const publicClient = await viem.getPublicClient();

    console.log("Interacting as:", deployer.account.address);

    const mockUSDC = await viem.getContractAt("MockUSDC", ADDRESSES.mockUSDC);
    const vault = await viem.getContractAt("Vault", ADDRESSES.vault);
    const strategyA = await viem.getContractAt(
        "MockStrategyA",
        ADDRESSES.strategyA
    );
    const strategyB = await viem.getContractAt(
        "MockStrategyB",
        ADDRESSES.strategyB
    );

    const depositAmount = 1000n * 10n ** 18n;

    // Step 1 - Mint USDC
    console.log("\n--- Step 1: Minting USDC ---");
    const mintTx = await mockUSDC.write.mint([
        deployer.account.address,
        depositAmount,
    ]);
    await publicClient.waitForTransactionReceipt({ hash: mintTx });
    console.log("Mint confirmed:", mintTx);

    const balance = await mockUSDC.read.balanceOf([deployer.account.address]);
    console.log("USDC balance:", balance.toString());

    // Step 2 - Approve vault
    console.log("\n--- Step 2: Approving vault ---");
    const approveTx = await mockUSDC.write.approve([
        ADDRESSES.vault,
        depositAmount,
    ]);
    await publicClient.waitForTransactionReceipt({ hash: approveTx });
    console.log("Approve confirmed:", approveTx);

    // Verify allowance is set before proceeding
    const allowance = await mockUSDC.read.allowance([
        deployer.account.address,
        ADDRESSES.vault,
    ]);
    console.log("Allowance set:", allowance.toString());

    // Step 3 - Deposit
    console.log("\n--- Step 3: Depositing ---");
    const depositTx = await vault.write.deposit([
        depositAmount,
        deployer.account.address,
    ]);
    await publicClient.waitForTransactionReceipt({ hash: depositTx });
    console.log("Deposit confirmed:", depositTx);

    const shares = await vault.read.balanceOf([deployer.account.address]);
    console.log("Shares received:", shares.toString());

    // Step 4 - Check state
    console.log("\n--- Step 4: Vault state ---");
    const totalAssets = await vault.read.totalAssets();
    const stratAAssets = await strategyA.read.totalAssets();
    const stratBAssets = await strategyB.read.totalAssets();
    console.log("Vault total assets:", totalAssets.toString());
    console.log("Strategy A assets: ", stratAAssets.toString());
    console.log("Strategy B assets: ", stratBAssets.toString());

    // Step 5 - Simulate yield
    console.log("\n--- Step 5: Simulating yield ---");
    const mintYieldTx = await mockUSDC.write.mint([
        ADDRESSES.strategyA,
        60n * 10n ** 18n,
    ]);
    await publicClient.waitForTransactionReceipt({ hash: mintYieldTx });

    const yieldTx = await strategyA.write.simulateYield([60n * 10n ** 18n]);
    await publicClient.waitForTransactionReceipt({ hash: yieldTx });

    const totalAfterYield = await vault.read.totalAssets();
    console.log("Vault total after yield:", totalAfterYield.toString());

    // Step 6 - Check share value
    console.log("\n--- Step 6: Share value ---");
    const redeemable = await vault.read.convertToAssets([shares]);
    console.log("Shares redeemable for:", redeemable.toString());

    // Step 7 - Redeem half
    console.log("\n--- Step 7: Redeeming half shares ---");
    const usdcBefore = await mockUSDC.read.balanceOf([deployer.account.address]);
    const redeemTx = await vault.write.redeem([
        shares / 2n,
        deployer.account.address,
        deployer.account.address,
    ]);
    await publicClient.waitForTransactionReceipt({ hash: redeemTx });

    const usdcAfter = await mockUSDC.read.balanceOf([deployer.account.address]);
    console.log("USDC before redeem:", usdcBefore.toString());
    console.log("USDC after redeem: ", usdcAfter.toString());
    console.log("USDC received:     ", (usdcAfter - usdcBefore).toString());

    console.log("\n✅ Sepolia interaction complete");
    console.log(
        "View vault on Etherscan: https://sepolia.etherscan.io/address/" +
        ADDRESSES.vault
    );
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});