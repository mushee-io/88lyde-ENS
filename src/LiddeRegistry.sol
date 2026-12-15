// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ILiddeRegistry} from "./interfaces/ILiddeRegistry.sol";
import {Namehash} from "./libraries/Namehash.sol";

/// @notice Phase I local prototype; not a production registrar.
contract LiddeRegistry is ILiddeRegistry {
    error Unauthorized();
    error ZeroOwner();

    mapping(bytes32 => address) public override owner;
    mapping(bytes32 => address) public override resolver;
    mapping(bytes32 => uint256) public override epoch;

    event OwnerChanged(bytes32 indexed node, address indexed newOwner, uint256 epoch);
    event ResolverChanged(bytes32 indexed node, address indexed newResolver);

    constructor(address rootOwner) {
        _setOwner(bytes32(0), rootOwner);
    }

    modifier onlyOwner(bytes32 node) {
        if (owner[node] != msg.sender) revert Unauthorized();
        _;
    }

    function setOwner(bytes32 node, address newOwner) external override onlyOwner(node) {
        _setOwner(node, newOwner);
    }

    function setSubnodeOwner(bytes32 parent, bytes32 label, address newOwner)
        external
        override
        onlyOwner(parent)
        returns (bytes32 node)
    {
        node = Namehash.child(parent, label);
        _setOwner(node, newOwner);
    }

    function setResolver(bytes32 node, address newResolver) external override onlyOwner(node) {
        resolver[node] = newResolver;
        emit ResolverChanged(node, newResolver);
    }

    function _setOwner(bytes32 node, address newOwner) private {
        if (newOwner == address(0)) revert ZeroOwner();
        if (owner[node] == newOwner) return;
        owner[node] = newOwner;
        ++epoch[node];
        delete resolver[node];
        emit ResolverChanged(node, address(0));
        emit OwnerChanged(node, newOwner, epoch[node]);
    }
}
