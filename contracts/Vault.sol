// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/extensions/ERC4626.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "./interface/IStrategy.sol";

contract Vault is ERC4626, AccessControl, Pausable {
    bytes32 public constant MANAGER_ROLE = keccak256("MANAGER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    uint256 public constant MAX_ALLOCATION = 10000; // 100% in basis points // 50% in basis points
    uint256 public constant BASIS_POINTS = 10000;

    uint256 private constant ONE_USDC = 1e18;

    struct StrategyInfo {
        IStrategy strategy;
        uint256 allocation; // in basis points
        bool active;
    }

    struct PendingWithdrawal {
        uint256 shares;
        uint256 strategyIndex;
        uint256 requestIndex;
        bool claimed;
    }

    StrategyInfo[] public strategies;
    mapping(address => PendingWithdrawal[]) public pendingWithdrawals;

    event StrategyAdded(address indexed strategy, uint256 allocation);
    event Rebalanced(uint256[] allocations);
    event WithdrawalQueued(
        address indexed user,
        uint256 shares,
        uint256 strategyIndex
    );
    event WithdrawalClaimed(address indexed user, uint256 assets);

    event SharePriceUpdated(
        uint256 totalAssets,
        uint256 totalSupply,
        uint256 sharePrice,
        uint256 timestamp
    );

    constructor(
        IERC20 _usdc,
        string memory _name,
        string memory _symbol
    ) ERC4626(_usdc) ERC20(_name, _symbol) {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(MANAGER_ROLE, msg.sender);
        _grantRole(PAUSER_ROLE, msg.sender);
    }

    function addStrategy(
        address _strategy,
        uint256 _allocation
    ) external onlyRole(MANAGER_ROLE) {
        require(_allocation <= MAX_ALLOCATION, "Exceeds max allocation");
        require(IStrategy(_strategy).asset() == asset(), "Wrong asset");

        strategies.push(
            StrategyInfo({
                strategy: IStrategy(_strategy),
                allocation: _allocation,
                active: true
            })
        );

        emit StrategyAdded(_strategy, _allocation);
    }

    function rebalance(
        uint256[] calldata newAllocations
    ) external onlyRole(MANAGER_ROLE) {
        require(newAllocations.length == strategies.length, "Length mismatch");

        uint256 total = 0;
        for (uint256 i = 0; i < newAllocations.length; i++) {
            require(
                newAllocations[i] <= MAX_ALLOCATION,
                "Exceeds max allocation"
            );
            total += newAllocations[i];
        }
        require(total == BASIS_POINTS, "Allocations must sum to 100%");

        for (uint256 i = 0; i < strategies.length; i++) {
            strategies[i].allocation = newAllocations[i];
        }

        emit Rebalanced(newAllocations);
    }

    function totalAssets() public view override returns (uint256) {
        uint256 total = 0;
        for (uint256 i = 0; i < strategies.length; i++) {
            if (strategies[i].active) {
                total += strategies[i].strategy.totalAssets();
            }
        }
        return total;
    }

    function _deposit(
        address caller,
        address receiver,
        uint256 assets,
        uint256 shares
    ) internal override whenNotPaused {
        super._deposit(caller, receiver, assets, shares);
        _routeToStrategies(assets);
        reportSharePrice();
    }

    function _routeToStrategies(uint256 totalAmount) internal {
        for (uint256 i = 0; i < strategies.length; i++) {
            if (!strategies[i].active) continue;

            uint256 amount = (totalAmount * strategies[i].allocation) /
                BASIS_POINTS;
            if (amount == 0) continue;

            IERC20(asset()).approve(address(strategies[i].strategy), amount);
            strategies[i].strategy.deposit(amount);
        }
    }

    function _withdraw(
        address caller,
        address receiver,
        address owner,
        uint256 assets,
        uint256 shares
    ) internal override whenNotPaused {
        uint256 instantAssets = 0;

        for (uint256 i = 0; i < strategies.length; i++) {
            if (!strategies[i].active) continue;

            uint256 amount = (assets * strategies[i].allocation) / BASIS_POINTS;
            if (amount == 0) continue;

            if (!strategies[i].strategy.hasLockup()) {
                strategies[i].strategy.withdraw(amount);
                instantAssets += amount;
            } else {
                strategies[i].strategy.withdraw(amount);

                uint256 requestIndex = strategies[i]
                    .strategy
                    .getWithdrawalRequests(address(this)) - 1;

                pendingWithdrawals[receiver].push(
                    PendingWithdrawal({
                        shares: shares,
                        strategyIndex: i,
                        requestIndex: requestIndex,
                        claimed: false
                    })
                );

                emit WithdrawalQueued(receiver, shares, i);
            }
        }

        // Burn shares and transfer only the instant portion to receiver
        _burn(owner, shares);
        if (instantAssets > 0) {
            IERC20(asset()).transfer(receiver, instantAssets);
        }

        // Notify caller of any approval changes
        if (caller != owner) {
            _spendAllowance(owner, caller, shares);
        }

        reportSharePrice();
    }

function claimWithdrawal(uint256 pendingIndex) external {
    PendingWithdrawal storage pending = pendingWithdrawals[msg.sender][pendingIndex];
    require(!pending.claimed, "Already claimed");

    pending.claimed = true;

    StrategyInfo storage strategyInfo = strategies[pending.strategyIndex];

    // Get balance before claim to calculate how much came back
    uint256 balanceBefore = IERC20(asset()).balanceOf(address(this));

    (bool success, ) = address(strategyInfo.strategy).call(
        abi.encodeWithSignature("claim(uint256)", pending.requestIndex)
    );
    require(success, "Claim failed");

    // Calculate how much the strategy sent back to the vault
    uint256 balanceAfter = IERC20(asset()).balanceOf(address(this));
    uint256 amountReceived = balanceAfter - balanceBefore;

    // Forward the received amount to the user
    require(amountReceived > 0, "Nothing received from strategy");
    IERC20(asset()).transfer(msg.sender, amountReceived);

    emit WithdrawalClaimed(msg.sender, amountReceived);
}

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    function reportSharePrice() public {
        uint256 supply = totalSupply();
        uint256 assets = totalAssets();

        // Share price in 18 decimal precision
        // If supply is 0 we default to 1:1
        uint256 sharePrice = supply == 0 ? ONE_USDC : (assets * 1e18) / supply;

        emit SharePriceUpdated(assets, supply, sharePrice, block.timestamp);
    }

    function reportYield() external onlyRole(MANAGER_ROLE) {
        uint256 totalYield = 0;

        for (uint256 i = 0; i < strategies.length; i++) {
            if (strategies[i].active) {
                totalYield += strategies[i].strategy.totalAssets();
            }
        }

        emit SharePriceUpdated(
            totalAssets(),
            totalSupply(),
            totalSupply() == 0 ? 1e18 : (totalAssets() * 1e18) / totalSupply(),
            block.timestamp
        );
    }
}
