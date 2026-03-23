// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../interface/IStrategy.sol";

contract MockStrategyB is IStrategy {
    IERC20 public immutable usdc;
    uint256 private _totalAssets;
    uint256 public constant LOCKUP_PERIOD = 3 days;

    struct WithdrawalRequest {
        uint256 amount;
        uint256 unlockTime;
        bool claimed;
    }

    mapping(address => WithdrawalRequest[]) public withdrawalRequests;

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

        withdrawalRequests[msg.sender].push(
            WithdrawalRequest({
                amount: amount,
                unlockTime: block.timestamp + LOCKUP_PERIOD,
                claimed: false
            })
        );
    }

    function claim(uint256 requestIndex) external {
        WithdrawalRequest storage request = withdrawalRequests[msg.sender][
            requestIndex
        ];

        require(!request.claimed, "Already claimed");
        require(block.timestamp >= request.unlockTime, "Still locked");

        request.claimed = true;
        usdc.transfer(msg.sender, request.amount);
    }

    function totalAssets() external view override returns (uint256) {
        return _totalAssets;
    }

    function hasLockup() external pure override returns (bool) {
        return true;
    }

    function asset() external view override returns (address) {
        return address(usdc);
    }

    function getWithdrawalRequests(
        address user
    ) external view returns (uint256) {
        return withdrawalRequests[user].length;
    }
}
