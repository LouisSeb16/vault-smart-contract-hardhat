import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";

describe("Vault", async function () {

    async function deployVaultFixture() {
        const { viem, networkHelpers } = await network.connect();

        const [owner, , user] = await viem.getWalletClients();

        const mockUSDC = await viem.deployContract("MockUSDC");
        const strategyA = await viem.deployContract("MockStrategyA", [
            mockUSDC.address,
        ]);
        const strategyB = await viem.deployContract("MockStrategyB", [
            mockUSDC.address,
        ]);
        const vault = await viem.deployContract("Vault", [
            mockUSDC.address,
            "USDC Vault",
            "vUSDC",
        ]);

        await vault.write.addStrategy([strategyA.address, 6000n]);
        await vault.write.addStrategy([strategyB.address, 4000n]);

        return {
            viem,
            networkHelpers,
            vault,
            mockUSDC,
            strategyA,
            strategyB,
            owner,
            user,
        };
    }

    // ============================================
    // Deployment
    // ============================================
    describe("Deployment", async function () {
        it("Should deploy with correct name and symbol", async function () {
            const { vault } = await deployVaultFixture();

            const name = await vault.read.name();
            const symbol = await vault.read.symbol();

            assert.equal(name, "USDC Vault");
            assert.equal(symbol, "vUSDC");
        });

        it("Should set deployer as manager", async function () {
            const { vault, owner } = await deployVaultFixture();

            const MANAGER_ROLE = await vault.read.MANAGER_ROLE();
            const hasRole = await vault.read.hasRole([
                MANAGER_ROLE,
                owner.account.address,
            ]);

            assert.equal(hasRole, true);
        });
    });

    // ============================================
    // Deposits
    // ============================================
    describe("Deposits", async function () {
        it("Should accept deposits and mint shares", async function () {
            const { vault, mockUSDC, user } = await deployVaultFixture();

            const depositAmount = 1000n * 10n ** 18n;

            await mockUSDC.write.mint([user.account.address, depositAmount]);
            await mockUSDC.write.approve([vault.address, depositAmount], {
                account: user.account,
            });
            await vault.write.deposit([depositAmount, user.account.address], {
                account: user.account,
            });

            const shares = await vault.read.balanceOf([user.account.address]);
            const totalAssets = await vault.read.totalAssets();

            assert.ok(shares > 0n, "User should have shares");
            assert.equal(totalAssets, depositAmount);
        });

        it("Should route 60/40 to strategies", async function () {
            const { vault, mockUSDC, strategyA, strategyB, user } =
                await deployVaultFixture();

            const depositAmount = 1000n * 10n ** 18n;

            await mockUSDC.write.mint([user.account.address, depositAmount]);
            await mockUSDC.write.approve([vault.address, depositAmount], {
                account: user.account,
            });
            await vault.write.deposit([depositAmount, user.account.address], {
                account: user.account,
            });

            const stratAAssets = await strategyA.read.totalAssets();
            const stratBAssets = await strategyB.read.totalAssets();

            assert.equal(stratAAssets, 600n * 10n ** 18n);
            assert.equal(stratBAssets, 400n * 10n ** 18n);
        });
    });

    // ============================================
    // Yield accrual
    // ============================================
    describe("Yield accrual", async function () {
        it("Should reflect yield in share price", async function () {
            const { vault, mockUSDC, strategyA, user } = await deployVaultFixture();

            const depositAmount = 1000n * 10n ** 18n;

            await mockUSDC.write.mint([user.account.address, depositAmount]);
            await mockUSDC.write.approve([vault.address, depositAmount], {
                account: user.account,
            });
            await vault.write.deposit([depositAmount, user.account.address], {
                account: user.account,
            });

            const yield_ = 60n * 10n ** 18n;
            await mockUSDC.write.mint([strategyA.address, yield_]);
            await strategyA.write.simulateYield([yield_]);

            const totalAssets = await vault.read.totalAssets();
            assert.equal(totalAssets, 1060n * 10n ** 18n);

            const userShares = await vault.read.balanceOf([user.account.address]);
            const redeemable = await vault.read.convertToAssets([userShares]);

            assert.ok(redeemable >= 1059n * 10n ** 18n, "Should be at least 1059");
            assert.ok(redeemable <= 1061n * 10n ** 18n, "Should be at most 1061");
        });
    });

    // ============================================
    // Withdrawals
    // ============================================
    describe("Withdrawals", async function () {
        it("Should process instant withdrawal", async function () {
            const { vault, mockUSDC, user } = await deployVaultFixture();

            const depositAmount = 1000n * 10n ** 18n;

            await mockUSDC.write.mint([user.account.address, depositAmount]);
            await mockUSDC.write.approve([vault.address, depositAmount], {
                account: user.account,
            });
            await vault.write.deposit([depositAmount, user.account.address], {
                account: user.account,
            });

            const usdcBefore = await mockUSDC.read.balanceOf([user.account.address]);
            const userShares = await vault.read.balanceOf([user.account.address]);

            await vault.write.redeem(
                [userShares / 2n, user.account.address, user.account.address],
                { account: user.account }
            );

            const usdcAfter = await mockUSDC.read.balanceOf([user.account.address]);
            assert.ok(usdcAfter > usdcBefore, "Should receive USDC after withdrawal");
        });

        it("Should queue withdrawal from locked strategy", async function () {
            const { vault, mockUSDC, user } = await deployVaultFixture();

            const depositAmount = 1000n * 10n ** 18n;

            await mockUSDC.write.mint([user.account.address, depositAmount]);
            await mockUSDC.write.approve([vault.address, depositAmount], {
                account: user.account,
            });
            await vault.write.deposit([depositAmount, user.account.address], {
                account: user.account,
            });

            const userShares = await vault.read.balanceOf([user.account.address]);
            const usdcBefore = await mockUSDC.read.balanceOf([user.account.address]);

            await vault.write.redeem(
                [userShares, user.account.address, user.account.address],
                { account: user.account }
            );

            const usdcAfter = await mockUSDC.read.balanceOf([user.account.address]);
            assert.ok(usdcAfter > usdcBefore, "Strategy A portion should return");

            const pending = await vault.read.pendingWithdrawals([
                user.account.address,
                0n,
            ]);
            assert.ok(pending[0] > 0n, "Shares should be recorded");
            assert.equal(pending[3], false, "Should not be claimed yet");
        });

        it("Should allow claiming after lockup expires", async function () {
            const { networkHelpers, vault, mockUSDC, user } =
                await deployVaultFixture();

            const depositAmount = 1000n * 10n ** 18n;

            await mockUSDC.write.mint([user.account.address, depositAmount]);
            await mockUSDC.write.approve([vault.address, depositAmount], {
                account: user.account,
            });
            await vault.write.deposit([depositAmount, user.account.address], {
                account: user.account,
            });

            const userShares = await vault.read.balanceOf([user.account.address]);
            await vault.write.redeem(
                [userShares, user.account.address, user.account.address],
                { account: user.account }
            );

            // Verify queued
            const pending = await vault.read.pendingWithdrawals([
                user.account.address,
                0n,
            ]);
            assert.equal(pending[3], false, "Should not be claimed yet");

            // Fast forward 3 days
            const threeDays = 3 * 24 * 60 * 60;
            await networkHelpers.time.increase(threeDays);

            // Try claiming and catch any revert reason
            try {
                const usdcBefore = await mockUSDC.read.balanceOf([user.account.address]);
                await vault.write.claimWithdrawal([0n], { account: user.account });
                const usdcAfter = await mockUSDC.read.balanceOf([user.account.address]);
                assert.ok(usdcAfter > usdcBefore, "Should receive USDC after claiming");
            } catch (error: any) {
                // Print the actual revert reason
                assert.fail(`claimWithdrawal reverted with: ${error.message}`);
            }
        });
    });
});