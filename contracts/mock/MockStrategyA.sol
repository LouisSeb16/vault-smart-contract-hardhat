// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../interface/IStrategy.sol";

contract MockStrategyA is IStrategy {
    IERC20 public immutable usdc;
    uint256 private _totalAssets;

    constructor(address _usdc) {
        usdc = IERC20(_usdc);
    }

    function deposit(uint256 amount) external override {
        usdc.transferFrom(msg.sender, address(this), amount);
        _totalAssets += amount;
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
        return false;
    }

    function asset() external view override returns (address) {
        return address(usdc);
    }

    // Only for testing - simulates yield
    function simulateYield(uint256 amount) external {
        _totalAssets += amount;
        emit YieldReported(
            address(this),
            amount,
            _totalAssets,
            block.timestamp
        );
    }

    function getWithdrawalRequests(address) external pure returns (uint256) {
        return 0;
    }
}
