// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../interface/IStrategy.sol";
import "../interface/ICoreWriter.sol";
import "../libraries/HyperCoreEncoder.sol";

contract MockHLPStrategy is IStrategy {
    IERC20 public immutable usdc;
    ICoreWriter public immutable coreWriter;
    uint256 private _totalAssets;

    // On HyperEVM mainnet this would be the real CoreWriter address
    // For local testing we pass it in as a mock
    constructor(address _usdc, address _coreWriter) {
        usdc = IERC20(_usdc);
        coreWriter = ICoreWriter(_coreWriter);
    }

    function deposit(uint256 amount) external override {
        usdc.transferFrom(msg.sender, address(this), amount);
        _totalAssets += amount;

        // Convert 18 decimal USDC amount to 6 decimal USD value
        // HyperCore expects uint64 with 6 decimals
        uint64 usdValue = uint64(amount / 1e12);

        bytes memory encodedAction = HyperCoreEncoder.encodeHLPDeposit(
            address(this),
            usdValue
        );

        // Call CoreWriter to deposit into HLP on HyperCore
        coreWriter.sendRawAction(encodedAction);

        emit HLPDepositInitiated(address(this), amount, usdValue);
    }

    function withdraw(uint256 amount) external override {
        require(amount <= _totalAssets, "Insufficient assets");
        _totalAssets -= amount;
        usdc.transfer(msg.sender, amount);
    }

    function totalAssets() external view override returns (uint256) {
        return _totalAssets;
    }

    function hasLockup() external pure override returns (bool) {
        // HLP has withdrawal delays in production
        // For mock purposes we return false
        return false;
    }

    function asset() external view override returns (address) {
        return address(usdc);
    }

    function getWithdrawalRequests(
        address
    ) external pure override returns (uint256) {
        return 0;
    }

    event HLPDepositInitiated(
        address indexed depositor,
        uint256 usdcAmount,
        uint64 usdValue
    );
}
