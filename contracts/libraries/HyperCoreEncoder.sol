// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

library HyperCoreEncoder {
    // Action ID for HLP deposit
    uint8 constant ACTION_ID_HLP_DEPOSIT = 2;

    function encodeHLPDeposit(
        address depositor,
        uint64 usdValue
    ) internal pure returns (bytes memory) {
        return abi.encode(ACTION_ID_HLP_DEPOSIT, depositor, usdValue);
    }
}
