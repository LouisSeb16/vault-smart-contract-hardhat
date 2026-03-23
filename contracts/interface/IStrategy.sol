// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IStrategy {
    event YieldReported(
        address indexed strategy,
        uint256 yieldAmount,
        uint256 newTotalAssets,
        uint256 timestamp
    );

    function deposit(uint256 amount) external;
    function withdraw(uint256 amount) external;
    function totalAssets() external view returns (uint256);
    function hasLockup() external view returns (bool);
    function asset() external view returns (address);
    function getWithdrawalRequests(
        address user
    ) external view returns (uint256 requestCount);
}
