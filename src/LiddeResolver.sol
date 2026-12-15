// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ILiddeRegistry} from "./interfaces/ILiddeRegistry.sol";
import {ILiddeResolver} from "./interfaces/ILiddeResolver.sol";

/// @notice Local EVM address resolver; records are scoped to ownership epochs.
contract LiddeResolver is ILiddeResolver {
    error Unauthorized();
    error InvalidRegistry();
    error ResolverNotSelected();

    ILiddeRegistry public immutable registry;
    mapping(bytes32 => mapping(uint256 => address)) private records;

    event AddrChanged(bytes32 indexed node, uint256 indexed epoch, address value);

    constructor(ILiddeRegistry registry_) {
        if (address(registry_).code.length == 0) revert InvalidRegistry();
        registry = registry_;
    }

    function addr(bytes32 node) external view override returns (address) {
        if (registry.resolver(node) != address(this)) return address(0);
        return records[node][registry.epoch(node)];
    }

    function setAddr(bytes32 node, address value) external override {
        if (registry.owner(node) != msg.sender) revert Unauthorized();
        if (registry.resolver(node) != address(this)) revert ResolverNotSelected();
        uint256 currentEpoch = registry.epoch(node);
        records[node][currentEpoch] = value;
        emit AddrChanged(node, currentEpoch, value);
    }
}
