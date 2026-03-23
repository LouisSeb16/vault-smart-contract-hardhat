// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface ICoreWriter {
    // Action ID 2 = deposit to HLP
    // encodedData contains the deposit parameters
    function sendRawAction(bytes calldata encodedData) external payable;
}