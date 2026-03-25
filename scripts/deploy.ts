import { network } from "hardhat";

async function main() {
    console.log("Starting deployment...");

    const { viem } = await network.connect();
    const [deployer] = await viem.getWalletClients();

    console.log("Deploying with account:", deployer.account.address);

    // 1. Deploy MockUSDC
    console.log("\nDeploying MockUSDC...");
    const mockUSDC = await viem.deployContract("MockUSDC");
    console.log("MockUSDC deployed to:", mockUSDC.address);

    // 2. Deploy Strategy A
    console.log("\nDeploying MockStrategyA...");
    const strategyA = await viem.deployContract("MockStrategyA", [
        mockUSDC.address,
    ]);
    console.log("MockStrategyA deployed to:", strategyA.address);

    // 3. Deploy Strategy B
    console.log("\nDeploying MockStrategyB...");
    const strategyB = await viem.deployContract("MockStrategyB", [
        mockUSDC.address,
    ]);
    console.log("MockStrategyB deployed to:", strategyB.address);

    // 4. Deploy MockCoreWriter
    console.log("\nDeploying MockCoreWriter...");
    const coreWriter = await viem.deployContract("MockCoreWriter");
    console.log("MockCoreWriter deployed to:", coreWriter.address);

    // 5. Deploy MockHLPStrategy
    console.log("\nDeploying MockHLPStrategy...");
    const hlpStrategy = await viem.deployContract("MockHLPStrategy", [
        mockUSDC.address,
        coreWriter.address,
    ]);
    console.log("MockHLPStrategy deployed to:", hlpStrategy.address);

    // 6. Deploy Vault
    console.log("\nDeploying Vault...");
    const vault = await viem.deployContract("Vault", [
        mockUSDC.address,
        "USDC Vault",
        "vUSDC",
    ]);
    console.log("Vault deployed to:", vault.address);

    // 7. Configure vault
    console.log("\nConfiguring vault...");
    await vault.write.addStrategy([strategyA.address, 5000n]);
    await vault.write.addStrategy([strategyB.address, 3000n]);
    await vault.write.addStrategy([hlpStrategy.address, 2000n]);
    console.log("Strategies added: 50/30/20 split");

    // 8. Summary
    console.log("\n========== DEPLOYMENT SUMMARY ==========");
    console.log("Network:          Sepolia");
    console.log("MockUSDC:        ", mockUSDC.address);
    console.log("MockStrategyA:   ", strategyA.address);
    console.log("MockStrategyB:   ", strategyB.address);
    console.log("MockCoreWriter:  ", coreWriter.address);
    console.log("MockHLPStrategy: ", hlpStrategy.address);
    console.log("Vault:           ", vault.address);
    console.log("========================================");
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});