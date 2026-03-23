// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "../interface/ICoreWriter.sol";

contract MockCoreWriter is ICoreWriter {
    // Track all actions sent to CoreWriter
    struct Action {
        bytes data;
        uint256 value;
        uint256 timestamp;
    }

    Action[] public actions;

    event ActionReceived(
        uint256 indexed actionIndex,
        bytes data,
        uint256 value,
        uint256 timestamp
    );

    function sendRawAction(
        bytes calldata encodedData
    ) external payable override {
        actions.push(
            Action({
                data: encodedData,
                value: msg.value,
                timestamp: block.timestamp
            })
        );

        emit ActionReceived(
            actions.length - 1,
            encodedData,
            msg.value,
            block.timestamp
        );
    }

    function getActionCount() external view returns (uint256) {
        return actions.length;
    }

    function getLastAction()
        external
        view
        returns (bytes memory data, uint256 value, uint256 timestamp)
    {
        require(actions.length > 0, "No actions yet");
        Action storage last = actions[actions.length - 1];
        return (last.data, last.value, last.timestamp);
    }
}
